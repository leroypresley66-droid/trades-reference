import json
from pathlib import Path
import tempfile
import unittest
from unittest.mock import patch

import reconcile as rc


def doc(*records, backlog=None):
    return json.dumps(dict(domain='codes', schemaVersion=1, records=list(records),
                           backlog=backlog or []))


a, b, c = ({'id': x} for x in 'abc')


class RegisterTest(unittest.TestCase):
    def test_two_additions_keep_main_edits_and_source_precision(self):
        current = doc({'id': 'a', 'v': 0.01}, backlog=['open'])
        before = doc({'id': 'a', 'v': 0.00005})
        after = doc({'id': 'a', 'v': 0.00005}, dict(b, number=2))
        after = after.replace('5e-05', '0.00005').replace(': 2}', ': 2.0000000000000000001}')
        result = rc.combine('codes', current, [('b', before, after), ('c', doc(), doc(c))])
        self.assertEqual(json.loads(result)['records'], [dict(a, v=0.01), dict(b, number=2), c])
        self.assertIn('2.0000000000000000001', result)
        self.assertIn('"backlog": ["open"]', result)

    def test_single_addition_to_empty_array(self):
        result = rc.combine('codes', doc(), [('a', doc(), doc(a))])
        self.assertEqual(json.loads(result), json.loads(doc(a)))

    def test_reject_edits_deletions_reordering_and_extra_work(self):
        for after in (doc(b), doc(a, c, b), doc(c, a), doc(a, b, backlog=['edit']),
                      doc(dict(a, v=False), b), doc(dict(a, v=0), b)):
            with self.subTest(after=after), self.assertRaises(ValueError):
                rc.combine('codes', doc(a), [('b', doc(a), after)])
        with self.assertRaises(ValueError):
            rc.combine('codes', doc(a), [('c', doc(a, b), doc(b, a, c))])

    def test_reject_duplicate_ids_and_wrong_id(self):
        incoming = ('b', doc(a), doc(a, b))
        for rows in ([incoming, incoming], [('c', doc(a), doc(a, b))],
                     [('a', doc(), doc(a))], [('a', doc(a), doc(a, a))]):
            with self.assertRaises(ValueError):
                rc.combine('codes', doc(a), rows)

    def test_reject_duplicate_keys_boolean_substitution_and_nonfinite_numbers(self):
        before = doc(dict(a, n=1))
        for value in ('true', 'NaN', '1, "n": 1', '1.0000000000000000001'):
            after = doc(dict(a, n=1), b).replace('"n": 1', '"n": ' + value)
            with self.assertRaises(ValueError):
                rc.combine('codes', doc(a), [('b', before, after)])

    def test_reject_mixed_domain(self):
        with self.assertRaises(ValueError):
            rc.combine('codes', doc(), [('a', doc(), doc(a).replace('codes', 'settings'))])


class GuardsTest(unittest.TestCase):
    def setUp(self):
        self.item = dict(pr=1, head='a'*40, id='new')
        self.plan = dict(main='b'*40, question='Field question', domain='codes', items=[self.item])

    def test_refuse_incomplete_or_unrelated_reviews(self):
        for review in ({}, dict(approved=True, question='unrelated', source='edition',
                                applicability='scope', check='example', dependencies='none')):
            with self.assertRaisesRegex(ValueError, 'missing review'):
                rc.prepare(dict(self.plan, items=[dict(self.item, review=review)]), Path('unused'))

    def test_reject_duplicate_pr(self):
        with self.assertRaisesRegex(ValueError, 'duplicate PR'):
            rc.prepare(dict(self.plan, items=[self.item, self.item]))

    @patch('reconcile.get')
    def test_reject_stale_main_and_wrong_checkout(self, get):
        get.return_value = {'commit': {'sha': 'c'*40}}
        with self.assertRaisesRegex(ValueError, 'main moved'):
            rc.check_refs(self.plan)
        get.return_value = {'commit': {'sha': 'b'*40, 'commit': {'tree': {'sha': '0'*40}}}}
        with self.assertRaisesRegex(ValueError, 'tree differs'):
            rc.check_refs(self.plan)

    @patch('reconcile.get')
    def test_reject_wrong_path_and_blob(self, get):
        diff = dict(merge_base_commit={'sha': 'd'*40}, files=[dict(filename='index.html')])
        get.return_value = diff
        with self.assertRaisesRegex(ValueError, 'unexpected diff'):
            rc.candidate(self.plan['main'], 'knowledge/codes.json', self.item)
        diff['files'] = [dict(filename='knowledge/codes.json', status='modified', sha='e'*40)]
        get.side_effect = [diff, b'old', b'new']
        with self.assertRaisesRegex(ValueError, 'blob mismatch'):
            rc.candidate(self.plan['main'], 'knowledge/codes.json', self.item)

    @patch('reconcile.candidate')
    @patch('reconcile.check_refs')
    def test_full_validator_and_final_refresh_before_export(self, refs, candidate):
        # Reconstruct a synthetic addition from a real row, keeping the original untouched.
        source = Path('knowledge/codes.json').read_bytes()
        new = dict(json.loads(source)['records'][0], id='new', section='synthetic unit test')
        self.item['review'] = dict(approved=True, question=self.plan['question'], source='fixture',
                                   applicability='test only', check='test', dependencies='none')
        candidate.return_value = (dict(self.item, commitsAhead=1), ('new', doc(), doc(new)))
        with tempfile.TemporaryDirectory() as temp:
            out = Path(temp) / 'export'
            refs.side_effect = [{1: 1}, ValueError('head moved'), {1: 1}, {1: 1}]
            with self.assertRaisesRegex(ValueError, 'head moved'):
                rc.prepare(self.plan, out)
            self.assertFalse(out.exists())
            proof = rc.prepare(self.plan, out)
            data = (out / 'codes.json').read_bytes()
            self.assertEqual(proof['proposedBlob'], rc.blob(data))
            self.assertEqual(json.loads(data)['records'], json.loads(source)['records'] + [new])
            self.assertEqual(Path('knowledge/codes.json').read_bytes(), source)
