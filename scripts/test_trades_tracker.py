"""P8-002b evidence and queue accounting against synthetic dated snapshots."""
from pathlib import Path
from tempfile import TemporaryDirectory
import unittest
import json
import copy

import trades_tracker as tr


REPO = 'https://github.com/leroypresley66-droid/trades-reference/'
PROOF = REPO + 'issues/20#issuecomment-123'
DAY = '2027-02-15T12:00:00Z'


def item(key='one', **changes):
    row = dict(id=key, stream='settings', roadmap='P2-S-12', title='Electrode',
               owner='Integration', next='Verify source', source=PROOF,
               state='review', prs=[], arrivedAt='2027-01-01T10:00:00Z')
    return dict(row, **changes)


def released(key='one', **changes):
    row = item(key, state='live', merge='b'*40, reviewProof=PROOF, pushProof=PROOF,
               deploymentProof=PROOF, appChange=False, releasedAt='2027-02-14T10:00:00Z')
    return dict(row, **changes)


def snapshot(*rows, prs=(), complete=True):
    return dict(asOf=DAY, main='a'*40, previousMode='RECOVERY', inventoryComplete=complete,
                openPRs=list(prs), handoffs=list(rows),
                reviews={scope: dict(weekComplete=True, agesComplete=True, cohortComplete=True,
                                     clearDays=2, opportunities=7)
                         for scope in ('all', *tr.STREAMS)})


class InventoryTest(unittest.TestCase):
    def test_retired_rows_cannot_account_for_open_pr(self):
        retired = item(state='obsolete', prs=[8], ownerApproval=PROOF, preservationProof=PROOF)
        for row in (released(prs=[8]), retired):
            with self.assertRaisesRegex(ValueError, 'unaccounted open PR'):
                tr.report(snapshot(row, prs=[8]))
            # An active item can share a historical PR with a retired one.
            data = tr.report(snapshot(row, item('other', prs=[8]), prs=[8]))
            self.assertEqual(data['scopes']['all']['h'], 1)

    def test_current_blocker_prevents_recovery_clearance(self):
        for state in ('blocked', 'review'):
            doc = snapshot(item(state=state, blocker='Must resolve source conflict'))
            self.assertEqual(tr.report(doc)['mode'], 'RECOVERY')
        self.assertEqual(tr.report(snapshot(item()))['mode'], 'NORMAL')
        with self.assertRaisesRegex(ValueError, 'missing blocker'):
            tr.report(snapshot(item(state='blocked', blocker='   ')))

    def test_scope_override_cannot_clear_global_recovery(self):
        doc = snapshot(item())
        for review in doc['reviews'].values():
            review.update(previous='NORMAL', clearDays=0)
        result = tr.report(doc)
        self.assertEqual(result['scopes']['all']['mode'], 'RECOVERY')
        self.assertEqual(result['mode'], 'RECOVERY')
        self.assertEqual(result['newResearch'], 'STAGE')
        self.assertFalse(result['releaseCleared'])

    def test_owner_recovery_lock_overrides_normal_admission(self):
        doc = snapshot(item())
        doc['recoveryOnly'] = True
        result = tr.report(doc)
        self.assertEqual(result['mode'], 'RECOVERY')
        self.assertEqual(result['newResearch'], 'HOLD')
        self.assertFalse(result['releaseCleared'])

    def test_snapshot_audit_rejects_unaccounted_work(self):
        doc = snapshot(item(), complete=False)
        doc['inventoryAudit'] = dict(repositoryBackedInventoryComplete=True,
            repositoryBackedPending=1, historicalLedgerReviewComplete=False,
            openPullRequests=[], branchOnly=[dict(branch='research/test', disposition='pending', id='one')],
            closedUnmerged=[], closedUnmergedPullRequests=0)
        self.assertEqual(tr.report(doc)['scopes']['all']['h'], 1)
        doc['inventoryComplete'] = True
        with self.assertRaisesRegex(ValueError, 'historical ledger gap'):
            tr.report(doc)
        doc['inventoryComplete'] = False
        doc['inventoryAudit']['branchOnly'] = []
        with self.assertRaisesRegex(ValueError, 'repo-backed total mismatch|unaccounted'):
            tr.report(doc)

    def test_explicit_register_and_ledger_holds_partition_pending(self):
        reg = item('reg', state='blocked', blocker='Source access', path='knowledge/settings.json', blob='b'*40)
        led = item('123', source=PROOF)
        doc = snapshot(item(), reg, led, complete=False)
        audit = dict(repositoryBackedInventoryComplete=True, repositoryBackedPending=1,
            historicalLedgerReviewComplete=False, openPullRequests=[],
            branchOnly=[dict(branch='research/test', disposition='pending', id='one')],
            closedUnmerged=[], closedUnmergedPullRequests=0,
            mainRegisterBacklog=[dict(id='reg', path=reg['path'], blob=reg['blob'], source=PROOF, countedAsHandoff=True)],
            mainRegisterHoldsPending=1, ledgerOnly=[dict(id='123', comment=123, source=PROOF)], ledgerOnlyPending=1)
        doc['inventoryAudit'] = audit
        self.assertEqual(tr.report(doc)['scopes']['all']['h'], 3)
        audit['ledgerOnly'] = []
        with self.assertRaisesRegex(ValueError, 'ledger-only'):
            tr.report(doc)
        audit['ledgerOnly'] = [dict(id='one', comment=123, source=PROOF)]
        with self.assertRaisesRegex(ValueError, 'overlapping'):
            tr.report(doc)
        audit['ledgerOnly'] = [dict(id='123', comment=123, source=PROOF)]
        audit['mainRegisterBacklog'][0]['blob'] = 'c'*40
        with self.assertRaisesRegex(ValueError, 'register hold'):
            tr.report(doc)

    def test_published_tracker_still_pending_and_flagged_records(self):
        tracker = item('tracker', prs=[254])
        flag = item('flag', state='blocked', blocker='Evidence missing',
                    path='knowledge/settings.json', blob='b'*40)
        doc = snapshot(tracker, flag, complete=False)
        audit = dict(repositoryBackedInventoryComplete=True, repositoryBackedPending=1,
                     historicalLedgerReviewComplete=False, openPullRequests=[], branchOnly=[],
                     closedUnmerged=[], closedUnmergedPullRequests=0,
                     mergedUnresolved=[dict(id='tracker', pr=254, merge='c'*40, publicationProof=PROOF)],
                     registerStateFlagPending=1, registerStateFlagUnknown=[],
                     registerStateFlagReview=[dict(id='flag', path=flag['path'], blob=flag['blob'],
                         source=PROOF, reason='Not delivered', countedAsHandoff=True)])
        doc['inventoryAudit'] = audit
        self.assertEqual(tr.report(doc)['scopes']['all']['h'], 2)
        audit['registerStateFlagPending'] = 0
        with self.assertRaisesRegex(ValueError, 'flagged record count mismatch'):
            tr.report(doc)
        audit['registerStateFlagPending'] = 1
        audit['registerStateFlagReview'][0]['blob'] = 'd'*40
        with self.assertRaisesRegex(ValueError, 'unaccounted flagged record'):
            tr.report(doc)
        audit['registerStateFlagReview'][0]['blob'] = flag['blob']
        audit['branchOnly'] = [dict(branch='old', id='tracker', disposition='pending')]
        with self.assertRaisesRegex(ValueError, 'repo-backed total mismatch or overlap'):
            tr.report(doc)

    def test_historical_consumer_deduplicates_companions_and_is_not_new_arrival(self):
        row = item('residual', discoveredExisting=True, path='knowledge/settings.json',
                   blob='b'*40, prs=[7], blocker='Source condition still missing')
        prior = snapshot(item(), complete=False)
        doc = snapshot(item(), row, complete=False)
        doc['inventoryAudit'] = dict(repositoryBackedInventoryComplete=True, repositoryBackedPending=1,
            historicalLedgerReviewComplete=False, openPullRequests=[],
            branchOnly=[dict(branch='research/test', disposition='pending', id='one')],
            closedUnmerged=[], closedUnmergedPullRequests=0,
            historicalConsumerPending=1, historicalConsumerCoverageComplete=False,
            historicalConsumerReview=[dict(id='residual', path=row['path'], blob=row['blob'],
                pr=7, comment=123, source=PROOF, reason='Explicit prior consumer pending',
                companionRecordIds=['companion'])])
        move = tr.movement(prior, doc)
        self.assertEqual(move['hAfter'], 2)
        self.assertEqual(move['new'], [])
        self.assertEqual(move['discoveredPending'], ['residual'])
        self.assertEqual(move['discharged'], [])
        audit = doc['inventoryAudit']
        audit['historicalConsumerReview'][0]['companionRecordIds'] = ['one']
        with self.assertRaisesRegex(ValueError, 'duplicate companion'):
            tr.report(doc)
        audit['historicalConsumerReview'][0]['companionRecordIds'] = ['companion']
        audit['historicalLedgerReviewComplete'] = True
        doc['inventoryComplete'] = True
        with self.assertRaisesRegex(ValueError, 'historical consumer coverage incomplete'):
            tr.report(doc)

    def test_historical_companion_cannot_be_shared_between_two_consumers(self):
        one = item('residual1', discoveredExisting=True, path='knowledge/settings.json', blob='b'*40, prs=[7])
        two = item('residual2', discoveredExisting=True, path='knowledge/settings.json', blob='b'*40, prs=[8])
        doc = snapshot(item(), one, two, complete=False)
        doc['inventoryAudit'] = dict(repositoryBackedInventoryComplete=True, repositoryBackedPending=1,
            historicalLedgerReviewComplete=False, openPullRequests=[],
            branchOnly=[dict(branch='research/test', disposition='pending', id='one')],
            closedUnmerged=[], closedUnmergedPullRequests=0,
            historicalConsumerPending=2, historicalConsumerCoverageComplete=False,
            historicalConsumerReview=[dict(id=row['id'], path=row['path'], blob=row['blob'],
                pr=row['prs'][0], comment=123, source=PROOF, reason='Existing scope',
                companionRecordIds=['companion'+str(i)]) for i,row in enumerate((one,two))])
        self.assertEqual(tr.report(doc)['scopes']['all']['h'], 3)
        doc['inventoryAudit']['historicalConsumerReview'][1]['companionRecordIds'] = ['companion0']
        with self.assertRaisesRegex(ValueError, 'duplicate companion'):
            tr.report(doc)

    def test_full_pr_scope_and_historical_bridge_mutations(self):
        doc = json.loads((Path(__file__).resolve().parents[1]/'knowledge/handoffs.json').read_text())
        audit = doc['inventoryAudit']
        index = audit['historicalProofIndex']
        self.assertIn('allPRDispositionReview', index)
        self.assertIn('malformedBridgeProofs', index['registerLineage'])
        tr.validate(doc)
        def mutate(check, change):
            candidate = copy.deepcopy(doc)
            i = candidate['inventoryAudit']['historicalProofIndex']
            change(i)
            with self.assertRaisesRegex(ValueError, check):
                tr.validate(candidate)
        mutate('all-PR scope coverage', lambda i:i['allPRDispositionReview']['prs'].pop())
        mutate('historical scope count', lambda i:i['allPRDispositionReview']['mergeGroups'].pop())
        mutate('invalid all-PR scope', lambda i:i['allPRDispositionReview']['prs'][0]['paths'].clear())
        mutate('invalid unique merge scope', lambda i:i['allPRDispositionReview']['mergeGroups'][0]['prs'].append(i['allPRDispositionReview']['mergeGroups'][1]['prs'][0]))
        mutate('malformed register bridge', lambda i:i['registerLineage']['malformedBridgeProofs'][0].update(validBefore='f'*40))
        mutate('merge register-path', lambda i:next(g for g in i['allPRDispositionReview']['mergeGroups'] if g['recordLineage'])['recordLineage'].clear())

    def test_semantic_screen_does_not_convert_unmapped_scope_into_delivery(self):
        doc = json.loads((Path(__file__).resolve().parents[1]/'knowledge/handoffs.json').read_text())
        screen = doc['inventoryAudit']['historicalProofIndex']['allPRDispositionReview']['latestSemanticScreen']
        tr.validate(doc)
        # Omitting a screened unresolved PR or relabeling it mapped without a stable row is invalid.
        n = screen['stillUnresolvedPRs'].pop()
        with self.assertRaisesRegex(ValueError, 'invalid historical semantic-screen partition'):
            tr.validate(doc)
        screen['mappedPRs'].append(n)
        with self.assertRaisesRegex(ValueError, 'invalid historical semantic-screen partition'):
            tr.validate(doc)
        screen['mappedPRs'].remove(n)
        screen['stillUnresolvedPRs'].append(n)
        tr.validate(doc)

    def test_structured_event_coverage_and_owner_retention_fail_closed(self):
        doc = json.loads((Path(__file__).resolve().parents[1]/'knowledge/handoffs.json').read_text())
        tr.validate(doc)
        def mutate(pattern, change):
            candidate = copy.deepcopy(doc)
            change(candidate['inventoryAudit'])
            with self.assertRaisesRegex(ValueError, pattern):
                tr.validate(candidate)
        mutate('invalid structured event identity', lambda a:
            a['historicalProofIndex']['structuredLedgerEvents']['events'][-1]['ids'].append('made-up'))
        mutate('keyed state map incomplete', lambda a:
            next(e for e in a['historicalProofIndex']['structuredLedgerEvents']['events'] if e['stateEncoding']=='keyed').update(states=[None]))
        mutate('unaligned group tags', lambda a:next(e for e in
            a['historicalProofIndex']['structuredLedgerEvents']['events'] if e['stateEncoding']=='group-tags').update(states=['live']))
        mutate('structured event coverage mismatch', lambda a:
            a['historicalProofIndex']['structuredLedgerEvents']['events'].pop())
        mutate('invalid reviewed recovery target', lambda a:a['measuredRecovery'].update(stretchTarget=4))
        mutate('owner-retained scope missing', lambda a:a['ownerRetentionPolicy']['ids'].append('missing'))

    def test_owner_retirement_review_requires_archived_scope_and_approval(self):
        doc = json.loads((Path(__file__).resolve().parents[1]/'knowledge/handoffs.json').read_text())
        tr.validate(doc)
        def mutate(pattern, change):
            candidate = copy.deepcopy(doc)
            review = candidate['inventoryAudit']['historicalProofIndex']['allPRDispositionReview']
            change(review)
            with self.assertRaisesRegex(ValueError, pattern):
                tr.validate(candidate)
        mutate('owner retirement archive proof', lambda v:v['historicalRetirementReview']['retirement'].update(preBlob='f'*40))
        mutate('owner retirement archive proof', lambda v:v['historicalRetirementReview']['retirement'].update(ownerApproval='https://github.com/leroypresley66-droid/trades-reference/issues/20#issuecomment-1'))
        mutate('retired record preservation', lambda v:v['historicalRetirementReview']['rows'][0].update(recordDigest='f'*64))
        mutate('mixed retirement control preservation', lambda v:next(r for r in v['historicalRetirementReview']['rows'] if r['pr']==121)['controlScopes'].pop())
        mutate('retired replacement proof', lambda v:next(r for r in v['historicalRetirementReview']['rows'] if r['pr']==93).update(replacementPR=25))
        mutate('closed retirement preservation', lambda v:v['historicalRetirementReview']['closedOwnerRetired'][0].update(branchHead='f'*40))
        mutate('unsupported historical PR disposition', lambda v:next(r for r in v['prs'] if r['disposition']=='historical-semantic-review-required').update(disposition='historical-owner-retirement-verified'))
        mutate('retirement merge group scope mismatch', lambda v:next(g for g in v['mergeGroups'] if g.get('ownerRetiredPRScopes')).update(ownerRetiredPRScopes=[]))
        mutate('historical retirement count mismatch', lambda v:v.update(historicalRetiredPRs=v['historicalRetiredPRs']+1))
        mutate('invalid historical semantic-screen partition', lambda v:v['latestSemanticScreen']['retiredPRs'].pop())

    def test_unknown_flag_prevents_complete_inventory(self):
        doc = snapshot(item(), complete=True)
        doc['inventoryAudit'] = dict(repositoryBackedInventoryComplete=True,
             repositoryBackedPending=1, historicalLedgerReviewComplete=True, openPullRequests=[],
             branchOnly=[dict(branch='x', id='one', disposition='pending')],
             closedUnmerged=[], closedUnmergedPullRequests=0, registerStateFlagPending=0,
             registerStateFlagUnknown=['unknown'], registerStateFlagReview=[
                 dict(id='unknown', path='knowledge/codes.json', blob='b'*40,
                      source=PROOF, reason='Disposition missing', countedAsHandoff=False)])
        with self.assertRaisesRegex(ValueError, 'unresolved flagged record coverage'):
            tr.report(doc)
        doc['inventoryComplete'] = False
        self.assertEqual(tr.report(doc)['scopes']['all']['h'], 1)

    def test_historical_locator_index_cannot_omit_comments_or_merges(self):
        doc = snapshot(item(), complete=False)
        doc['inventoryAudit'] = dict(repositoryBackedInventoryComplete=True, repositoryBackedPending=1,
            historicalLedgerReviewComplete=False, openPullRequests=[], branchOnly=[dict(branch='x', disposition='pending', id='one')],
            closedUnmerged=[], closedUnmergedPullRequests=0, commentsFetched=2, lastLedgerComment=124,
            mergedPullRequests=1, mergedCommitsInMainHistory=1, mainHistoryHead=doc['main'],
            historicalProofIndex=dict(commentCandidates=[[123, [3]], [124, []]],
                noAutomaticPRCandidateReviewed=[dict(comment=124, disposition='manual')],
                mergedPRs=[dict(pr=3, merge='c'*40, inMain=True, exactLedgerComments=[123], exactControlFiles=[])],
                missingExactMergeLocator=[]))
        self.assertEqual(tr.report(doc)['scopes']['all']['h'], 1)
        idx = doc['inventoryAudit']['historicalProofIndex']
        idx['commentCandidates'].pop()
        with self.assertRaisesRegex(ValueError, 'coverage mismatch'):
            tr.report(doc)
        idx['commentCandidates'].append([124, []]); idx['mergedPRs'][0]['inMain'] = False
        with self.assertRaisesRegex(ValueError, 'invalid merged PR'):
            tr.report(doc)

    def test_historical_push_recovery_is_exact_and_not_release_credit(self):
        doc = snapshot(item(), complete=False)
        doc['inventoryAudit'] = dict(repositoryBackedInventoryComplete=True, repositoryBackedPending=1,
            historicalLedgerReviewComplete=False, openPullRequests=[],
            branchOnly=[dict(branch='x', disposition='pending', id='one')],
            closedUnmerged=[], closedUnmergedPullRequests=0, commentsFetched=1, lastLedgerComment=123,
            mergedPullRequests=1, mergedCommitsInMainHistory=1, mainHistoryHead=doc['main'],
            historicalProofIndex=dict(commentCandidates=[[123, [3]]], noAutomaticPRCandidateReviewed=[],
                mergedPRs=[dict(pr=3, merge='c'*40, inMain=True, exactLedgerComments=[], exactControlFiles=[])],
                missingExactMergeLocator=[3], unrecoveredPushLocatorPRs=[],
                historicalPRScope=[dict(pr=3, merge='c'*40, head='d'*40, base='e'*40, paths=['knowledge/codes.json'])],
                recoveredPushGroups=[dict(merge='c'*40, prs=[3], runs=[
                    dict(run=11+i, name=name, conclusion='success', jobs=[
                        dict(job=21+i, name=name, conclusion='success', checkoutSha='c'*40,
                             checkout=['checkout '+'c'*40], counts=['passed'], bytes=100)])
                    for i,name in enumerate(('Reference validation', 'Field app tests'))])]))
        self.assertEqual(tr.report(doc)['scopes']['all']['h'], 1)
        idx = doc['inventoryAudit']['historicalProofIndex']
        group = idx['recoveredPushGroups'][0]
        group['runs'][0]['jobs'][0]['checkoutSha'] = 'd'*40
        with self.assertRaisesRegex(ValueError, 'invalid historical push job'):
            tr.report(doc)
        group['runs'][0]['jobs'][0]['checkoutSha'] = 'c'*40
        idx['recoveredPushGroups'].append(group)
        with self.assertRaisesRegex(ValueError, 'duplicate PR scope'):
            tr.report(doc)
        idx['recoveredPushGroups'].pop()
        group['runs'][0]['conclusion'] = 'failure'
        with self.assertRaisesRegex(ValueError, 'invalid historical push run'):
            tr.report(doc)
        group['runs'][0]['conclusion'] = 'success'
        idx['recoveredPushGroups'].clear()
        with self.assertRaisesRegex(ValueError, 'unrecovered historical push locator'):
            tr.report(doc)

    def test_unknowns_and_incomplete_week(self):
        for incomplete in ('inventory', 'week', 'arrival'):
            doc = snapshot(item())
            if incomplete == 'inventory':
                doc['inventoryComplete'] = False
            elif incomplete == 'week':
                doc['reviews']['all']['weekComplete'] = False
            else:
                doc['handoffs'][0]['arrivedAt'] = None
            summary = tr.report(doc)['scopes']['all']
            self.assertEqual(summary['mode'], 'RECOVERY')
            for field in ('net', 'a7', 'r7', 'capacity', 'shortfall_per_day', 'clearance_days'):
                self.assertIsNone(summary[field])
        ready = item(state='ready', readyAt='2027-02-10T12:00:00Z')
        summary = tr.report(snapshot(ready))['scopes']['all']
        self.assertFalse(summary['ageComplete'])
        self.assertIsNone(summary['oldestKnownWindows'])
        self.assertEqual(summary['mode'], 'RECOVERY')

    def test_duplicates_and_record_lineage(self):
        record = item(recordId='rec', path='knowledge/settings.json')
        for rows in ((record, record), (record, dict(record, id='two')), (item(prs=[1, 1]),)):
            with self.assertRaisesRegex(ValueError, 'duplicate'):
                tr.report(snapshot(*rows))
        rows = [record, dict(record, id='two', changeKey='separate-diameter')]
        self.assertEqual(tr.report(snapshot(*rows))['scopes']['all']['h'], 2)

    def test_delivery_and_obsolescence_require_proof(self):
        bad = [released(pushProof='passed'), released(reviewProof='https://'),
               released(deploymentProof='https://:secret@example.com/'),
               released(appChange=True), released(fieldAt=DAY),
               item(state='obsolete', ownerApproval='yes', preservationProof=PROOF),
               item(state='obsolete', ownerApproval=PROOF, preservationProof='ok'),
               item(state='staged', head='e'*40, parent='a'*40, path='file'),
               item(state='ready'), item(releasedAt=DAY), item(source=REPO+'bad link')]
        for row in bad:
            with self.subTest(row=row), self.assertRaises(ValueError):
                tr.report(snapshot(row))

    def test_time_guards(self):
        for row in (item(readyAt='2026-12-14T12:00:00Z'),
                    item(arrivedAt='2027-02-15T12:00:01Z'),
                    item(readyAt='2027-02-10T12:00:00'),
                    item(appReadyAt='2026-12-14T12:00:00Z'),
                    released(appChange=True, fieldAt='2027-02-12T12:00:00Z',
                             offlineProof=PROOF, appLocation='Settings')):
            with self.subTest(row=row), self.assertRaises(ValueError):
                tr.report(snapshot(row))


class ReportTest(unittest.TestCase):
    def test_scoped_counts_distinct_prs_and_exact_week_boundary(self):
        doc = snapshot(item(prs=[3, 5], arrivedAt='2027-02-10T10:00:00Z'),
                       item('two', prs=[5], stream='codes', arrivedAt='2027-02-08T12:00:00Z'),
                       released('three', stream='codes'), prs=[3, 5])
        report = tr.report(doc)
        all_rows, codes, settings = [report['scopes'][s] for s in ('all', 'codes', 'settings')]
        self.assertEqual((all_rows['q'], all_rows['h'], all_rows['a7'], all_rows['r7']), (2, 2, 1, 1))
        self.assertEqual((codes['q'], codes['h'], codes['net'], codes['capacity']), (1, 1, -1, 1/7))
        self.assertEqual((settings['q'], settings['h'], settings['net']), (2, 1, 1))
        # Positive growth within one scope keeps recovery active at zero global growth.
        self.assertEqual(report['mode'], 'RECOVERY')
        doc['previousMode'] = 'NORMAL'
        self.assertEqual(tr.report(doc)['mode'], 'WARNING')

    def test_cohort_must_mature_and_field_verification_must_be_on_time(self):
        ready = '2027-02-08T12:00:00Z'
        doc = snapshot(released(appChange=True, appReadyAt=ready, fieldAt=DAY,
                                appLocation='Settings', offlineProof=PROOF),
                       item('pending', appReadyAt=ready),
                       item('too-new', appReadyAt='2027-02-08T12:00:01Z'),
                       item('too-old', appReadyAt='2027-02-01T12:00:00Z'),
                       released('reference-only'))
        summary = tr.report(doc)['scopes']['all']
        self.assertEqual((summary['matureCount'], summary['onTime'], summary['onTimePercent']),
                         (2, 1, 50))
        doc['handoffs'][0]['appReadyAt'] = '2027-02-08T11:59:59Z'
        self.assertEqual(tr.report(doc)['scopes']['all']['onTime'], 0)
        doc['reviews']['all']['cohortComplete'] = False
        self.assertIsNone(tr.report(doc)['scopes']['all']['matureCount'])

    def test_reconcile_pr_and_handoff_movements_separately(self):
        prior = snapshot(item(prs=[3]), item('two', prs=[3]), prs=[3])
        current = snapshot(released(prs=[3]), item('two', prs=[3, 4]), item('three', prs=[4]),
                           released('four'), prs=[4], complete=False)
        change = tr.movement(prior, current)
        self.assertEqual(change, dict(qBefore=1, opened=[4], closed=[3], qAfter=1,
                                     hBefore=2, new=['four', 'three'], discovered=[], discoveredPending=[], discharged=['four', 'one'],
                                     hAfter=2, complete=False))

    def test_rediscovered_history_not_new_arrivals_or_discharge(self):
        prior = snapshot(item(), complete=False)
        current = snapshot(item(), item('old-hold', discoveredExisting=True),
                           released('old-live', discoveredExisting=True), complete=False)
        result = tr.movement(prior, current)
        self.assertEqual(result['new'], [])
        self.assertEqual(result['discovered'], ['old-hold', 'old-live'])
        self.assertEqual(result['discoveredPending'], ['old-hold'])
        self.assertEqual(result['discharged'], [])
        self.assertEqual(result['hBefore'] + len(result['new']) + len(result['discoveredPending']) - len(result['discharged']), result['hAfter'])

    def test_no_removal_reopening_or_identity_drift(self):
        old = item(recordId='rec', path='knowledge/settings.json')
        for change in (dict(stream='codes'), dict(recordId='other'), dict(changeKey='new'),
                       dict(path='knowledge/codes.json')):
            with self.assertRaisesRegex(ValueError, 'identity'):
                tr.movement(snapshot(old), snapshot(dict(old, **change)))
        with self.assertRaisesRegex(ValueError, 'retain'):
            tr.movement(snapshot(old), snapshot())
        with self.assertRaisesRegex(ValueError, 'discharge'):
            tr.movement(snapshot(released()), snapshot(item()))
        with self.assertRaisesRegex(ValueError, 'out of order'):
            tr.movement(snapshot(), dict(snapshot(), asOf='2027-02-14T23:00:00Z'))

    def test_recovery_target_is_read_from_reviewed_policy_not_hard_coded(self):
        doc = snapshot(item(), complete=False)
        doc['recoveryOnly'] = True
        doc['inventoryAudit'] = dict(repositoryBackedInventoryComplete=True,
            repositoryBackedPending=1, historicalLedgerReviewComplete=False,
            openPullRequests=[], branchOnly=[dict(branch='research/test', disposition='pending', id='one')],
            closedUnmerged=[], closedUnmergedPullRequests=0,
            commentsFetched=1, branchesFetched=1, pullRequestsFetched=0,
            coverageGap='Historical completeness unknown.',
            measuredRecovery=dict(dailyTarget=6, stretchTarget=8, targetProof=PROOF))
        for panel in tr.panels(doc).values():
            self.assertIn('6 verified net discharges/day is the target, stretch 8/day', panel)
            self.assertIn('neither is guaranteed', panel)
            self.assertNotIn('Four verified', panel)
        doc['inventoryAudit']['measuredRecovery'] = {}
        self.assertNotIn('discharges/day is the target', tr.panels(doc)['release-queue.md'])

    def test_panels_are_idempotent_and_preserve_history(self):
        doc = snapshot(item(title='X | Y\nZ'), released('old', title='Retired'), complete=False)
        panels = tr.panels(doc)
        queue = panels['release-queue.md']
        self.assertIn('unresolved ≥1', queue)
        self.assertIn(r'X \| Y Z', queue)
        self.assertNotIn('Retired', queue)
        self.assertIn('| settings | 0 | ≥1 |', panels['punchlist.md'])
        with TemporaryDirectory() as tmp:
            path = Path(tmp) / 'history.md'
            path.write_text('# Queue\nOriginal history\n')
            once = tr.render(path, queue)
            self.assertTrue(once.endswith('Original history\n'))
            path.write_text(once)
            self.assertEqual(tr.render(path, queue), once)
            path.write_text(once + tr.START)
            with self.assertRaisesRegex(ValueError, 'bad tracker markers'):
                tr.render(path, queue)
