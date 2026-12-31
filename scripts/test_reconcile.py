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


class StagedTest(unittest.TestCase):
    def setUp(self):
        self.main, self.parent, self.head = 'b'*40, 'c'*40, 'a'*40
        self.path = 'knowledge/codes.json'
        self.old = doc(a).encode()
        self.new = doc(a, b).encode()
        self.item = dict(id='b', head=self.head, parent=self.parent, blob=rc.blob(self.new))
        self.plan = dict(main=self.main, question='Field question', domain='codes', items=[self.item])
        self.file = dict(filename=self.path, status='modified', sha=self.item['blob'])
        self.diff = dict(merge_base_commit={'sha': self.parent}, ahead_by=1, files=[self.file])
        self.commit = dict(sha=self.head, parents=[{'sha': self.parent}], files=[self.file])

    def resolve(self, diff=None, commit=None, item=None, new=None):
        answers = {
            f'compare/{self.main}...{self.head}': diff or self.diff,
            f'commits/{self.head}': commit or self.commit,
            f'{self.parent}/{self.path}': self.old, f'{self.head}/{self.path}': new or self.new,
        }
        with patch('reconcile.get', side_effect=lambda path, raw=False: answers[path]):
            return rc.candidate(self.main, self.path, item or self.item)

    def test_pinned_commit_and_independent_append_on_main(self):
        info, row = self.resolve()
        self.assertEqual(info['mergeBase'], self.parent)
        self.assertEqual(info['headBlob'], self.item['blob'])
        rc.check_staged_base('codes', doc(a, c), row[1])
        result = rc.combine('codes', doc(a, c), [row])
        self.assertEqual(json.loads(result)['records'], [a, c, b])

    def test_reject_stack_wrong_base_or_merge_commit(self):
        for diff in (dict(self.diff, ahead_by=2), dict(self.diff, merge_base_commit={'sha': 'e'*40})):
            with self.assertRaisesRegex(ValueError, 'merge base'):
                self.resolve(diff=diff)
        for commit in (dict(self.commit, parents=[]), dict(self.commit, sha='f'*40),
                       dict(self.commit, parents=[{'sha': self.main}]),
                       dict(self.commit, parents=[{'sha': self.parent}, {'sha': self.main}])):
            with self.assertRaisesRegex(ValueError, 'wrong staged'):
                self.resolve(commit=commit)

    def test_reject_different_original_delta_or_blob(self):
        for files in ([], [self.file, self.file], [dict(self.file, status='renamed')],
                      [dict(self.file, sha='d'*40)], [dict(self.file, filename='index.html')]):
            with self.assertRaises(ValueError):
                self.resolve(commit=dict(self.commit, files=files))
        with self.assertRaisesRegex(ValueError, 'staged blob'):
            self.resolve(item=dict(self.item, blob='d'*40))
        with self.assertRaisesRegex(ValueError, 'head blob'):
            self.resolve(new=doc(a, c).encode())

    def test_reject_changed_staged_context(self):
        for current in (doc(), doc(c, a), doc(dict(a, edit=True)), doc(a, backlog=['changed'])):
            with self.assertRaisesRegex(ValueError, 'reconcile manually'):
                rc.check_staged_base('codes', current, doc(a))

    @patch('reconcile.get')
    def test_bad_inputs_fail_before_network(self, get):
        for extra in (dict(head=self.head, id='c', pr=2), dict(head='2'*40, id='b', pr=2),
                      dict(self.item, head='2'*40, id='c', pr=1), dict(head='2'*40, id='c'),
                      dict(self.item, head='2'*40, id='c', blob='abc')):
            with self.assertRaises(ValueError):
                rc.prepare(dict(self.plan, items=[self.item, extra]))
        with self.assertRaisesRegex(ValueError, 'missing review'):
            rc.prepare(self.plan, Path('unused'))
        get.assert_not_called()

    @patch('reconcile.get')
    def test_mixed_intake_refresh_only_mutable_pr(self, get):
        plan = dict(self.plan, items=[self.item, dict(pr=2, head='f'*40, id='c')])
        get.side_effect = [{'commit': {'sha': self.main, 'commit': {'tree': {'sha': '1'*40}}}},
                           dict(state='open', draft=False, base={'ref': 'main'},
                                head={'sha': 'f'*40}, changed_files=1)]
        with patch('reconcile.subprocess.check_output', return_value='1'*40):
            self.assertEqual(rc.check_refs(plan), {2: 1})
        self.assertEqual([call.args[0] for call in get.call_args_list], ['branches/main', 'pulls/2'])

    @patch('reconcile.candidate')
    @patch('reconcile.check_refs', return_value={})
    def test_full_staged_preflight_does_not_clear_release(self, refs, candidate):
        source = Path(self.path).read_text()
        proposed = json.loads(source)
        new = dict(proposed['records'][0], id='b', section='synthetic addition')
        proposed['records'].append(new)
        after = json.dumps(proposed)
        candidate.return_value = (dict(self.item, commitsAhead=1), ('b', source, after))
        result = rc.prepare(self.plan)
        self.assertEqual(result['items'][0]['intake'], 'staged')
        self.assertIs(result['releaseCleared'], False)
        self.assertIs(result['exported'], False)
        self.assertEqual(refs.call_count, 2)
        self.assertEqual(Path(self.path).read_text(), source)
