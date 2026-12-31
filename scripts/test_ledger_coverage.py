import io
import json
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch
from urllib.error import HTTPError, URLError

import ledger_coverage as ledger


def comment(cid, body='', when='2026-12-29T21:30:00Z'):
    return dict(id=cid, body=body, created_at=when, updated_at=when)


class CoverageTest(unittest.TestCase):
    def test_heading_only_and_delayed_utc(self):
        for title in ('<!-- scheduled-key: 2026-12-29T15:00-06:00 -->',
                      '### Scheduled occurrence 2026-12-29T15:00:00-06:00',
                      'occurrence-key: 2026-12-29T21:00:00Z',
                      'scheduled_for 2026-12-29 15:00-06:00',
                      '2026-12-29T15:00-06:00 — manual GTAW'):
            self.assertEqual(ledger.classify(title), ('scheduled', '2026-12-29T15'))
        self.assertEqual(ledger.classify('<!-- manual-key: 2026-12-29T15:00-06:00 -->')[0], 'manual')
        self.assertEqual(ledger.classify('Occurrence key manual-2026-12-09T10:02:00-06:00')[0], 'manual')
        self.assertEqual(ledger.classify('Occurrence manual-2026-12-09T11:04:00-06:00')[0], 'manual')
        self.assertEqual(ledger.classify('Feedback\nscheduled-key: 2026-12-29T15:00-06:00')[0], 'unknown')
        for stamp in ('00:00-06:00', '01:30-06:00', '01:00-05:00', '01:00', '25:00-06:00'):
            self.assertEqual(ledger.classify('key: 2026-12-29T' + stamp)[0], 'unknown')

    def test_gaps_distinct_comments_and_unkeyed(self):
        rows = [comment(1, 'key: 2026-12-29T01:00-06:00', '2026-12-30T18:00:00Z'),
                comment(2, 'scheduled-key: 2026-12-29T01:00-06:00'),
                comment(3, 'manual-key: Dec 29', '2026-12-29T08:01:00Z'),
                comment(4, 'feedback', '2026-12-29T08:03:00Z')]
        report = ledger.summarize(map(ledger.normalize, rows), '2026-12-29T02', '2026-12-29')
        self.assertEqual(report['duplicates'], {'2026-12-29T01': [1, 2]})
        self.assertEqual(report['recorded'], 1)
        self.assertEqual(report['missing'], ['2026-12-29T02'])
        self.assertEqual(report['manualComments'], [3])
        self.assertEqual(report['unknownComments'], [4])

    def test_local_daylight_saving_boundaries(self):
        self.assertEqual(ledger.summarize([], '2026-03-08T03', '2026-03-08')['expected'], 2)
        self.assertEqual(ledger.classify('2026-03-08T02:00-06:00')[0], 'unknown')
        for offset in ('-05:00', '-06:00'):
            self.assertEqual(ledger.classify('2026-11-01T01:00' + offset)[1], '2026-11-01T01')
        self.assertEqual(ledger.summarize([], '2026-11-01T23')['expected'], 161)

    def test_mixed_schema_preserves_ids_without_implied_state_transition(self):
        row = ledger.normalize(comment(42, 'TRADES-EVENT-v1 {"handoff_ids":["old-live","shared"],"states":["staged","not-live"],"next_action":"reconcile"}'))
        self.assertEqual(row['events'][0], {'handoff_ids':['old-live','shared'], 'states':['staged','not-live'], 'next_action':'reconcile'})
        self.assertNotIn('state', row['events'][0])

    def test_keyed_event_preserves_state_identity_and_public_fields_only(self):
        payload = {'mode':'RECOVERY', 'handoffIds':['two','one'],
                   'states':{'one':'blocked','two':'review'}, 'nextAction':'verify',
                   'publicationVerified':False, 'discharges':0, 'private':'ignored'}
        body = 'TRADES-EVENT-v1 ' + json.dumps(payload)
        row = ledger.normalize(comment(42, body))
        self.assertEqual(row['invalidEvents'], 0)
        self.assertEqual(row['events'], [{'mode':'RECOVERY',
            'handoff_ids':['two','one'], 'states_by_id':{'two':'review','one':'blocked'},
            'next_action':'verify'}])
        self.assertNotIn('private', json.dumps(row))

    def test_keyed_events_reject_ambiguous_or_incomplete_identity(self):
        base = {'handoffIds':['one','two'], 'states':{'one':'review','two':'blocked'}}
        variants = [
            {'states':{'one':'review'}},
            {'states':{'one':'review','two':'blocked','three':'live'}},
            {'states':{'one':'review','two':None}},
            {'handoffIds':['one','one']},
            {'handoff_ids':['three']},
            {'id':'three'},
            {'states':['review','blocked']},
            {'items':[{'id':'one','state':'review'}]},
            {'next_action':'one','nextAction':'two'},
        ]
        for override in variants:
            with self.subTest(override=override):
                payload = {**base, **override}
                row = ledger.normalize(comment(42, 'TRADES-EVENT-v1 ' + json.dumps(payload)))
                self.assertEqual(row['invalidEvents'], 1)
                self.assertEqual(row['events'], [])

    def test_batch_missing_or_duplicate_id_fails_closed(self):
        for items in ([{'state':'live'}], [{'id':'same'},{'id':'same','state':'review'}]):
            row = ledger.normalize(comment(42, 'TRADES-EVENT-v1 ' + json.dumps({'items':items})))
            self.assertEqual(row['invalidEvents'], 1)
            self.assertEqual(row['events'], [])

    def test_compact_events_never_change_coverage_or_log_body(self):
        body = ('private\nTRADES-EVENT-v1 {"id":"p1","state":"live","data":"private"}\n'
                '<!-- TRADES-EVENT-v1 {"mode":"RECOVERY","items":[{"id":"p2"}]} -->\n'
                'TRADES-EVENT-v1 broken private\nTRADES-EVENT-v1\n{"id":"multiline"}')
        row = ledger.normalize(comment(42, body))
        self.assertNotIn('private', json.dumps(row))
        report = ledger.summarize([row], '2026-12-29T16')
        self.assertEqual(report['recorded'], 0)
        self.assertEqual(report['invalidEventComments'], [42])
        self.assertEqual(row['invalidEvents'], 2)
        self.assertEqual(row['events'], [{'id':'p1', 'state':'live'},
                                         {'mode':'RECOVERY', 'items':[{'id':'p2'}]}])


class CacheTest(unittest.TestCase):
    def setUp(self):
        directory = tempfile.TemporaryDirectory()
        self.addCleanup(directory.cleanup)
        self.cache = Path(directory.name) / 'ledger.json'
        self.data = [comment(i, 'private') for i in range(1, 102)]
        self.pages = []

    def get(self, path, query):
        if not path:
            return dict(comments=len(self.data), updated_at='2026-12-29T12:00:00Z')
        self.pages.append(query)
        rows = [c for c in self.data if c['updated_at'] > query.get('since', '')]
        offset = (query['page'] - 1) * query['per_page']
        return rows[offset:offset + query['per_page']]

    def test_full_pagination_then_edit_then_deletion(self):
        rows, method = ledger.refresh(self.cache, get=self.get)
        self.assertEqual((len(rows), method, len(self.pages)), (101, 'full', 2))
        self.assertNotIn('private', self.cache.read_text())
        self.data[0] = comment(1, 'key: 2026-12-29T04:00-06:00', '2026-12-29T22:00:00Z')
        rows, method = ledger.refresh(self.cache, get=self.get)
        self.assertEqual(self.pages[-1]['since'], '2026-12-29T21:25:00Z')
        self.assertEqual((rows[0]['slot'], method), ('2026-12-29T04', 'incremental'))
        self.data.pop()
        rows, method = ledger.refresh(self.cache, get=self.get)
        self.assertEqual((len(rows), method), (100, 'full'))
        self.assertNotIn('since', self.pages[-1])

    def test_expired_cache_or_manual_full_refresh(self):
        ledger.refresh(self.cache, get=self.get)
        data = json.loads(self.cache.read_text())
        data['fullAt'] = '2000-01-01T00:00:00Z'
        self.cache.write_text(json.dumps(data))
        self.assertEqual(ledger.refresh(self.cache, get=self.get)[1], 'full')
        self.assertEqual(ledger.refresh(self.cache, full=True, get=self.get)[1], 'full')
        with self.assertRaises(ValueError):
            ledger.refresh(ledger.ROOT / 'cache', get=self.get)

    def test_old_cache_schema_forces_full_refresh(self):
        ledger.refresh(self.cache, get=self.get)
        data = json.loads(self.cache.read_text())
        data['version'] = ledger.VERSION - 1
        self.cache.write_text(json.dumps(data))
        self.assertEqual(ledger.refresh(self.cache, get=self.get)[1], 'full')
        self.assertNotIn('since', self.pages[-1])

    def test_fails_closed_on_repeated_overlapping_pages(self):
        self.data[-1] = self.data[0]
        with self.assertRaises(ledger.PageOverlap):
            ledger.refresh(self.cache, get=self.get)
        self.assertEqual(len(self.pages), 4)
        self.assertFalse(self.cache.exists())

    @patch('ledger_coverage.time.sleep')
    @patch('ledger_coverage.urlopen')
    @patch('sys.stderr', new_callable=io.StringIO)
    def test_retry_once_transient_only(self, log, open_url, sleep):
        open_url.side_effect = URLError('private')
        with self.assertRaises(URLError):
            ledger.read_api('', {})
        self.assertEqual(open_url.call_count, 2)
        self.assertEqual(sleep.call_count, 1)
        self.assertNotIn('private', log.getvalue())
        open_url.side_effect = HTTPError('url', 404, 'private', {}, None)
        with self.assertRaises(HTTPError):
            ledger.read_api('', {})
        self.assertEqual(open_url.call_count, 3)


if __name__ == '__main__':
    unittest.main()
