"""Read a reviewed snapshot. Never merge, edit GitHub, or grant release approval."""
import argparse
from collections import Counter
from datetime import datetime, timedelta, timezone
import json
from pathlib import Path
from urllib.parse import urlsplit
import re

from backlog import admission, metrics, select_mode, MODES
from reconcile import unique

ROOT = Path(__file__).resolve().parents[1] / 'knowledge'
STATES = ('staged', 'review', 'ready', 'blocked', 'ci', 'merged', 'live', 'obsolete')
STREAMS = ('b31', 'codes', 'consumables', 'controls', 'fabrication', 'procedures', 'settings')
START = '<!-- P8-002b current begin -->'
END = '<!-- P8-002b current end -->'
FOR_WEEK = timedelta(days=7)


def check(ok, message):
    if not ok:
        raise ValueError(message)


def instant(value):
    when = datetime.fromisoformat(value.replace('Z', '+00:00'))
    check(when.tzinfo is not None, 'timestamp needs an explicit offset')
    return when.astimezone(timezone.utc)


def sha(value):
    return isinstance(value, str) and re.fullmatch('[a-f0-9]{40}', value)


def proof(value):
    if not isinstance(value, str) or any(ch.isspace() for ch in value):
        return False
    parsed = urlsplit(value)
    return parsed.scheme == 'https' and bool(parsed.hostname) and parsed.username is None


def numbers(values):
    check(isinstance(values, list) and all(type(n) is int and n > 0 for n in values)
          and len(set(values)) == len(values), 'invalid or duplicate PR numbers')
    return set(values)


def validate(doc):
    now = instant(doc['asOf'])
    check(sha(doc['main']) and type(doc['inventoryComplete']) is bool, 'bad inventory')
    check(doc['previousMode'] in (*MODES, None), 'invalid previous mode')
    opened = numbers(doc['openPRs'])
    ids, linked, keys = set(), set(), set()
    for item in doc['handoffs']:
        key = item['id']
        check(re.fullmatch(r'[A-Za-z0-9._-]+', key) and key not in ids, 'bad or duplicate ID')
        ids.add(key)
        check(type(item.get('discoveredExisting', False)) is bool, f'{key}: invalid discovery flag')
        check(item['stream'] in STREAMS and item['state'] in STATES, f'{key}: bad scope/state')
        check(all(isinstance(item.get(k), str) and item[k].strip()
                  for k in ('roadmap', 'title', 'owner', 'next', 'source')), f'{key}: missing context')
        check(proof(item['source']) and item['source'].startswith('https://github.com/leroypresley66-droid/trades-reference/'),
              f'{key}: need a repository evidence link')
        for field in ('head', 'parent', 'blob'):
            check(item.get(field) is None or sha(item[field]), f'{key}: invalid {field}')
        if item.get('recordId'):
            identity = (item['path'], item['recordId'], item.get('changeKey'))
            check(identity not in keys, f'{key}: duplicate record and change')
            keys.add(identity)
        prs = numbers(item['prs'])
        state = item['state']
        # Preserve historical PR links without letting a retired row hide open work.
        if state not in ('live', 'obsolete'):
            linked.update(prs)
        if state == 'staged':
            check(all(sha(item.get(k)) for k in ('head', 'parent', 'blob')) and item.get('path'),
                  f'{key}: staged evidence needs commit, parent, file and blob')
        if state == 'blocked':
            check(isinstance(item.get('blocker'), str) and item['blocker'].strip(),
                  f'{key}: missing blocker')
        for field in ('arrivedAt', 'readyAt', 'releasedAt', 'appReadyAt', 'fieldAt'):
            if item.get(field) is not None:
                check(instant(item[field]) <= now, f'{key}: future timestamp')
        if state == 'ready':
            check(item.get('readyAt') and not item.get('blocker'), f'{key}: unsupported readiness')
        n = item.get('eligibleWindows')
        check(n is None or (type(n) is int and n >= 0 and item.get('readyAt')),
              f'{key}: invalid window age')
        if item.get('releasedAt'):
            check(state == 'live', f'{key}: unverified release')
        if state == 'live':
            # Evidence pointers are audited by integration. Mere status strings cannot discharge work.
            check(sha(item.get('merge')) and item.get('releasedAt') and
                  all(proof(item.get(k))
                      for k in ('reviewProof', 'pushProof', 'deploymentProof')),
                  f'{key}: missing release proof')
            check(type(item.get('appChange')) is bool, f'{key}: identify release type')
            if item['appChange']:
                check(item.get('fieldAt') and proof(item.get('offlineProof')) and
                      isinstance(item.get('appLocation'), str) and item['appLocation'].strip(),
                      f'{key}: missing field verification')
        if item.get('fieldAt'):
            check(state == 'live' and item['appChange'], f'{key}: unsupported field claim')
        if state == 'obsolete':
            check(proof(item.get('ownerApproval')) and proof(item.get('preservationProof')),
                  f'{key}: unresolved obsolescence')
        times = [instant(item[k]) for k in ('arrivedAt', 'readyAt', 'releasedAt') if item.get(k)]
        check(times == sorted(times), f'{key}: release dates out of order')
        if item.get('appReadyAt'):
            check(not item.get('arrivedAt') or instant(item['appReadyAt']) >= instant(item['arrivedAt']),
                  f'{key}: readiness predates arrival')
        if item.get('fieldAt'):
            check(instant(item['fieldAt']) >= instant(item['releasedAt']) and
                  (not item.get('appReadyAt') or instant(item['fieldAt']) >= instant(item['appReadyAt'])),
                  f'{key}: field proof predates release or readiness')
    check(opened <= linked, 'unaccounted open PR')
    audit = doc.get('inventoryAudit')
    if audit:
        pending = {r['id'] for r in doc['handoffs'] if r['state'] not in ('live', 'obsolete')}
        check(not doc['inventoryComplete'] or audit['historicalLedgerReviewComplete'] is True,
              'historical ledger gap cannot be certified complete')
        policy = audit.get('measuredRecovery', {})
        if 'stretchTarget' in policy:
            target, stretch = policy.get('dailyTarget'), policy['stretchTarget']
            check(type(target) is int and type(stretch) is int and 0 < target <= stretch and
                  proof(policy.get('targetProof')), 'invalid reviewed recovery target')
        retained = audit.get('ownerRetentionPolicy')
        if retained:
            ids_to_keep = retained['ids']
            check(isinstance(ids_to_keep, list) and len(ids_to_keep) == len(set(ids_to_keep)) and
                  ids_to_keep and all(any(r['id'] == key and r['state'] != 'obsolete' for r in doc['handoffs'])
                                       for key in ids_to_keep) and proof(retained.get('proof')) and retained.get('scope'),
                  'owner-retained scope missing or retired')
        if audit['repositoryBackedInventoryComplete']:
            check(numbers(audit['openPullRequests']) == opened, 'audit PR mismatch')
            branch_rows = audit['branchOnly']
            check(len({b['branch'] for b in branch_rows}) == len(branch_rows), 'duplicate branch')
            active = [b['id'] for b in branch_rows if b['disposition'] == 'pending']
            check(len(active) == len(set(active)), 'duplicate active branch handoff')
            pr_ids = {r['id'] for r in doc['handoffs'] if opened & set(r['prs'])}
            branch_ids = set(active)
            by_id = {r['id']: r for r in doc['handoffs']}
            merged_rows = audit.get('mergedUnresolved', [])
            merged_ids = {r['id'] for r in merged_rows}
            check(len(merged_ids) == len(merged_rows), 'duplicate unresolved merged handoff')
            for r in merged_rows:
                item = by_id.get(r['id'], {})
                check(type(r['pr']) is int and r['pr'] > 0 and r['pr'] not in opened and
                      r['pr'] in item.get('prs', []) and sha(r['merge']) and
                      proof(r['publicationProof']) and item.get('state') in ('review', 'blocked', 'merged'),
                      'unaccounted unresolved merged handoff')
            repo_ids = branch_ids | pr_ids | merged_ids
            check(audit['repositoryBackedPending'] == len(repo_ids) and
                  len(repo_ids) == len(branch_ids) + len(pr_ids) + len(merged_ids),
                  'repo-backed total mismatch or overlap')
            register_rows = audit.get('mainRegisterBacklog', [])
            register_ids = [r['id'] for r in register_rows if r['countedAsHandoff']]
            check(len({r['id'] for r in register_rows}) == len(register_rows), 'duplicate register backlog ID')
            check(audit.get('mainRegisterHoldsPending', 0) == len(register_ids), 'main-register hold count mismatch')
            for r in register_rows:
                check(type(r['countedAsHandoff']) is bool and sha(r['blob']) and proof(r['source']) and r['path'],
                      'unverified main register locator')
                if r['countedAsHandoff']:
                    item = by_id.get(r['id'], {})
                    check(item.get('path') == r['path'] and item.get('blob') == r['blob'] and
                          item.get('state') in ('blocked', 'review'), 'unaccounted register hold')
            ledger_rows = audit.get('ledgerOnly', [])
            ledger_ids = [r['id'] for r in ledger_rows]
            check(len(set(ledger_ids)) == len(ledger_ids) and audit.get('ledgerOnlyPending', 0) == len(ledger_ids),
                  'duplicate or missing ledger-only handoff')
            for r in ledger_rows:
                item = by_id.get(r['id'], {})
                check(type(r['comment']) is int and r['comment'] > 0 and proof(r['source']) and
                      item.get('source') == r['source'], 'unaccounted ledger-only evidence')
            flag_ids = set()
            if 'registerStateFlagPending' in audit:
                flag_rows = audit['registerStateFlagReview']
                check(len({r['id'] for r in flag_rows}) == len(flag_rows), 'duplicate flagged record')
                for r in flag_rows:
                    check(type(r['countedAsHandoff']) is bool and sha(r['blob']) and
                          proof(r['source']) and r['path'] and r['reason'], 'invalid flagged record proof')
                    if r['countedAsHandoff']:
                        item = by_id.get(r['id'], {})
                        check(item.get('path') == r['path'] and item.get('blob') == r['blob'] and
                              item.get('state') in ('review', 'blocked'), 'unaccounted flagged record')
                        flag_ids.add(r['id'])
                check(audit['registerStateFlagPending'] == len(flag_ids), 'flagged record count mismatch')
                unknown = set(audit.get('registerStateFlagUnknown', []))
                check(unknown <= {r['id'] for r in flag_rows if not r['countedAsHandoff']} and
                      (not unknown or not doc['inventoryComplete']), 'unresolved flagged record coverage')
            consumer_rows = audit.get('historicalConsumerReview', [])
            consumer_ids = {r['id'] for r in consumer_rows}
            check(len(consumer_ids) == len(consumer_rows) == audit.get('historicalConsumerPending', 0),
                  'historical consumer count mismatch')
            companion_ids = set()
            for r in consumer_rows:
                item = by_id.get(r['id'], {})
                check(item.get('path') == r['path'] and item.get('blob') == r['blob'] and
                      sha(r['blob']) and item.get('state') in ('review', 'blocked') and
                      item.get('discoveredExisting') and proof(r['source']) and
                      type(r['comment']) is int and r['comment'] > 0 and
                      r['pr'] in item.get('prs', []) and r['reason'],
                      'unaccounted historical consumer')
                companions = set(r['companionRecordIds'])
                check(len(companions) == len(r['companionRecordIds']) and
                      not companions & (companion_ids | pending), 'duplicate companion consumer scope')
                companion_ids.update(companions)
            check(not doc['inventoryComplete'] or audit.get('historicalConsumerCoverageComplete', True),
                  'historical consumer coverage incomplete')
            partitions = [repo_ids, set(register_ids), set(ledger_ids), flag_ids, consumer_ids]
            check(sum(map(len, partitions)) == len(set().union(*partitions)) and set().union(*partitions) == pending,
                  'unaccounted or overlapping pending handoff')
            check(len(numbers([r['pr'] for r in audit['closedUnmerged']])) ==
                  audit['closedUnmergedPullRequests'], 'closed PR accounting mismatch')
        index = audit.get('historicalProofIndex')
        if index:
            comments = index['commentCandidates']
            comment_ids = numbers([row[0] for row in comments])
            check(len(comment_ids) == audit['commentsFetched'] and max(comment_ids) == audit['lastLedgerComment'],
                  'historical comment-index coverage mismatch')
            unmatched = {row[0] for row in comments if not row[1]}
            reviewed = numbers([row['comment'] for row in index['noAutomaticPRCandidateReviewed']])
            check(unmatched == reviewed, 'unmatched comment review gap')
            structured = index.get('structuredLedgerEvents', {})
            if 'eventCount' in structured:
                events = structured['events']
                invalid = numbers(structured['invalidEventComments'])
                seen_ids = set()
                for event in events:
                    keys, states = event['ids'], event['states']
                    encoding = event['stateEncoding']
                    check(event['comment'] in comment_ids and isinstance(keys, list) and
                          len(keys) == len(set(keys)) == len(states) and set(keys) <= ids and
                          all(v is None or isinstance(v, str) and v for v in states) and
                          encoding in ('single','items','keyed','group-tags','policy'),
                          'invalid structured event identity')
                    if encoding == 'group-tags':
                        tags = event.get('reportedGroupStates')
                        check(all(v is None for v in states) and isinstance(tags, list) and
                              all(isinstance(v, str) and v for v in tags),
                              'unaligned group tags cannot be individual states')
                    elif encoding == 'keyed':
                        check(bool(keys) and all(isinstance(v, str) and v for v in states),
                              'keyed state map incomplete')
                    elif encoding == 'policy':
                        check(not keys, 'policy cannot invent stable IDs')
                    seen_ids.update(keys)
                check(len(events) == structured['eventCount'] and
                      len({e['comment'] for e in events}) == structured['commentCount'] and
                      sorted(seen_ids) == structured['canonicalIds'] and invalid <= comment_ids and
                      (not doc['inventoryComplete'] or not invalid),
                      'structured event coverage mismatch')
            merged = index['mergedPRs']
            check(len(numbers([r['pr'] for r in merged])) == audit['mergedPullRequests'], 'merged PR coverage mismatch')
            check(all(sha(r['merge']) and r['inMain'] is True and set(r['exactLedgerComments']) <= comment_ids for r in merged),
                  'invalid merged PR locator')
            missing = {r['pr'] for r in merged if not (r['exactLedgerComments'] or r['exactControlFiles'])}
            check(missing == numbers(index['missingExactMergeLocator']), 'missing merge locator count mismatch')
            if 'recoveredPushGroups' in index:
                merge_by_pr = {r['pr']: r['merge'] for r in merged}
                covered, groups, runs_seen, jobs_seen = set(), set(), set(), set()
                for group in index['recoveredPushGroups']:
                    commit = group['merge']
                    prs = numbers(group['prs'])
                    check(sha(commit) and commit not in groups and prs and not covered & prs and
                          all(merge_by_pr.get(pr) == commit for pr in prs),
                          'invalid historical push group or duplicate PR scope')
                    groups.add(commit)
                    covered.update(prs)
                    runs = group['runs']
                    check(len(runs) == 2 and {r['name'] for r in runs} ==
                          {'Reference validation', 'Field app tests'}, 'missing paired historical push proof')
                    for run in runs:
                        run_id = run['run']
                        check(type(run_id) is int and run_id > 0 and run_id not in runs_seen and
                              run['conclusion'] == 'success' and run['jobs'],
                              'invalid historical push run')
                        runs_seen.add(run_id)
                        for job in run['jobs']:
                            job_id = job['job']
                            check(type(job_id) is int and job_id > 0 and job_id not in jobs_seen and
                                  job['conclusion'] == 'success' and job['checkoutSha'] == commit and
                                  any(commit in line for line in job['checkout']) and
                                  isinstance(job['counts'], list) and bool(job['counts']) and
                                  type(job['bytes']) is int and job['bytes'] > 0,
                                  'invalid historical push job proof')
                            jobs_seen.add(job_id)
                check(missing - covered == numbers(index['unrecoveredPushLocatorPRs']),
                      'unrecovered historical push locator count mismatch')
                if 'historicalPRScope' in index:
                    scopes = index['historicalPRScope']
                    check(numbers([r['pr'] for r in scopes]) == covered and
                          all(r['merge'] == merge_by_pr[r['pr']] and sha(r['head']) and sha(r['base']) and
                              isinstance(r['paths'], list) and bool(r['paths']) and
                              len(r['paths']) == len(set(r['paths'])) for r in scopes),
                          'historical PR scope mismatch')
            if 'registerLineage' in index:
                lineage = index['registerLineage']
                latest = {r['path']: r for r in lineage['latest']}
                check(len(latest) == len(lineage['latest']) == 4 and
                      all(sha(r['commit']) and sha(r['blob']) for r in latest.values()),
                      'invalid latest register lineage')
                comparisons = {(r['path'], r['commit']): r for r in lineage['comparisons']}
                gap_rows = {(r['path'], r['commit']): r for r in lineage['gaps']}
                gaps = set(gap_rows)
                check(len(comparisons) == len(lineage['comparisons']) == lineage['completeComparisons'] and
                      len(gaps) == len(lineage['gaps']) and not gaps & comparisons.keys() and
                      len(comparisons) + len(gaps) == lineage['pathCommitCount'],
                      'register lineage comparison coverage mismatch')
                identities = {(r['path'], r['id']): r for r in lineage['records']}
                check(len(identities) == len(lineage['records']) == lineage['distinctRecordCount'],
                      'register lineage duplicate record')
                current = Counter(r['path'] for r in identities.values() if r['currentDigest'] is not None)
                check(sum(current.values()) == lineage['currentCount'] and
                      len(identities) - sum(current.values()) == lineage['absentCount'] and
                      all(current[p] == r['count'] for p, r in latest.items()),
                      'register lineage record count mismatch')
                for (path, record), r in identities.items():
                    check(path in latest and r['origin'] in r['adds'] and
                          set(r['literalLedgerComments']) <= comment_ids,
                          'register lineage missing origin or comment locator')
                    for field, kind in (('adds', 'added'), ('mods', 'modified'), ('removes', 'removed')):
                        refs = r[field]
                        check(len(set(refs)) == len(refs) and all((path, c) in comparisons and
                              record in {v['id'] for v in comparisons[path, c][kind]} for c in refs),
                              'register lineage invalid change locator')
                    if r['currentDigest'] is not None:
                        check(re.fullmatch('[a-f0-9]{64}', r['currentDigest']) and
                              r['currentBlob'] == latest[path]['blob'], 'register lineage current blob mismatch')
                    else:
                        retirement = r.get('retirementProof', {})
                        check(retirement.get('removalCommit') in r['removes'] and
                              retirement.get('comment') in comment_ids and
                              retirement.get('pr') in {v['pr'] for v in merged},
                              'register lineage missing retirement locator')
                for r in audit.get('historicalConsumerReview', []):
                    check(r['comment'] in comment_ids and (r['path'], r['id']) in identities and
                          r['blob'] == latest[r['path']]['blob'] and
                          all((r['path'], x) in identities for x in r['companionRecordIds']),
                          'historical consumer lineage mismatch')
                check(not doc['inventoryComplete'] or (not gaps and lineage['semanticCoverageComplete']),
                      'incomplete register lineage cannot certify inventory')
                bridge_keys = set()
                for bridge in lineage.get('malformedBridgeProofs', []):
                    path = bridge['path']
                    broken = bridge['malformedCommit']
                    restored = bridge['validRestored']
                    key = (path, broken)
                    end = (path, restored)
                    check(key not in bridge_keys and key in gaps and end in gaps and
                          all(sha(bridge[k]) for k in ('tree', 'malformedBlob', 'validBefore',
                              'beforeBlob', 'restoredBlob')) and
                          type(bridge['size']) is int and bridge['size'] > 0 and
                          type(bridge['omittedBytesMarker']) is int and bridge['omittedBytesMarker'] > 0 and
                          bridge['parseError'] and proof(bridge['proof']) and
                          bridge['unchangedBacklog'] is True and
                          gap_rows[key]['parent'] == bridge['validBefore'] and gap_rows[end]['parent'] == broken and
                          len(set(bridge['addedIds'])) == len(bridge['addedIds']) and
                          all((path, v) in identities for v in bridge['addedIds']) and
                          not bridge['modifiedIds'] and not bridge['removedIds'],
                          'invalid malformed register bridge proof')
                    bridge_keys.add(key)
            review = index.get('allPRDispositionReview')
            if review:
                check('registerLineage' in index, 'missing historical register lineage')
                pr_rows = review['prs']
                pr_nums = numbers([r['pr'] for r in pr_rows])
                merge_map = {r['pr']: r['merge'] for r in merged}
                closed_nums = {r['pr'] for r in audit['closedUnmerged']}
                group_rows = review['mergeGroups']
                check(len(pr_nums) == review['prFileCoverage'] == audit['pullRequestsFetched'] and
                      pr_nums == set(merge_map) | closed_nums | opened,
                      'all-PR scope coverage mismatch')
                row_ids = {r['id']: set(r['prs']) for r in doc['handoffs']}
                by_pr = {r['pr']: r for r in pr_rows}
                retirement_review = review.get('historicalRetirementReview')
                retired_scopes, closed_verified = set(), set()
                if retirement_review:
                    retired = retirement_review['retirement']
                    path = 'knowledge/fabrication.json'
                    retirement_pr = retired['pr']
                    retirement_head = retired['head']
                    lineage_row = comparisons.get((path, retirement_head), {})
                    removed = set(retired['removedIds'])
                    removed_digests = {r['id']: r['digest'] for r in lineage_row.get('removed', [])}
                    approval = retired['ownerApproval']
                    approval_id = int(approval.rsplit('-', 1)[-1]) if proof(approval) else None
                    check(sha(retirement_review['reviewedMain']) and retirement_review['scope'] and
                          retirement_pr in merge_map and by_pr[retirement_pr]['head'] == retirement_head and
                          retired['merge'] == merge_map[retirement_pr] and retired['base'] == lineage_row.get('parent') and
                          retired['preBlob'] == lineage_row.get('parentBlob') and retired['postBlob'] == lineage_row.get('blob') and
                          len(removed) == len(retired['removedIds']) and removed == set(removed_digests) and
                          removed and not lineage_row.get('modified') and not lineage_row.get('added') and
                          approval_id in comment_ids and retired['backlogEqual'] is True and retired['currentAppRetired'] is True and
                          type(retired['survivingCount']) is int and retired['survivingCount'] > 0 and
                          len(numbers(retired['prCI'])) == len(numbers(retired['pushCI'])) == 2 and
                          len(numbers(retired['ciJobs'])) == 8 and retired['packageMatches'] > 0 and
                          all(identities[(path, id)]['retirementProof']['pr'] == retirement_pr and
                              identities[(path, id)]['retirementProof']['comment'] == approval_id for id in removed),
                          'invalid historical owner retirement archive proof')
                    retired_rows = retirement_review['rows']
                    by_retired = {r['pr']: r for r in retired_rows}
                    check(len(by_retired) == len(retired_rows), 'duplicate historical retirement scope')
                    for n, r in by_retired.items():
                        original = by_pr[n]
                        check(r['head'] == original['head'] and r['base'] == original['base'] and
                              r['merge'] == original['merge'] and sha(r['mergeBase']) and
                              set(r['paths']) == set(original['paths']) and len(r['paths']) == len(original['paths']) and
                              r['retiredIn'] == retirement_pr and r['retirementHead'] == retirement_head and
                              r['approvalComment'] == approval_id and not original['explicitHandoffIds'],
                              'invalid historical retirement scope locator')
                        if 'recordId' in r:
                            id = r['recordId']
                            check(id in removed and r['recordDigest'] == removed_digests[id] and
                                  all(sha(r[k]) for k in ('baseBlob','headBlob')) and
                                  r['preRetirementBlob'] == retired['preBlob'] and r['postRetirementBlob'] == retired['postBlob'] and
                                  r['added'] == [id] and not r['modified'] and not r['removed'] and
                                  r['archivedRecordEqual'] is True and r['backlogEqual'] is True,
                                  'invalid historical retired record preservation')
                            other = set(r['paths']) - {path}
                            scopes = r.get('controlScopes', [])
                            check({q['path'] for q in scopes} == other and len(scopes) == len(other) and
                                  (not other or r.get('controlDisposition')) and
                                  all(sha(q['headBlob']) and sha(q['currentBlob']) and
                                      q['presentNow'] >= 0 and q['addedNonblank'] == q['presentNow'] + len(q['historicalOnlyLines']) and
                                      numbers(q['referencedPRs']) <= pr_nums for q in scopes),
                                  'invalid mixed retirement control preservation')
                        else:
                            check(r.get('appScope') and r.get('retiredControls') and
                                  'index.html' in r['paths'] and path not in r['paths'],
                                  'invalid historical retired app scope')
                        if n in merge_map:
                            retired_scopes.add(n)
                        else:
                            replacement = by_retired.get(r.get('replacementPR'), {})
                            check(n in closed_nums and replacement.get('pr') in merge_map and
                                  r.get('recordId') == replacement.get('recordId') and
                                  r.get('headBlob') == replacement.get('headBlob') and
                                  by_pr[n].get('priorDisposition') == 'superseded',
                                  'invalid historical retired replacement proof')
                            closed_verified.add(n)
                    prior_closed = {r['pr']: r for r in audit['closedUnmerged']}
                    for r in retirement_review['closedOwnerRetired']:
                        n = r['pr']; id = r['recordId']
                        check(n in closed_nums and n not in closed_verified and n not in by_retired and
                              prior_closed[n]['disposition'] == r['priorDisposition'] == 'owner-retired' and
                              r['head'] == by_pr[n]['head'] == r['branchHead'] and r['branch'] and
                              all(sha(r[k]) for k in ('mergeBase','baseBlob','headBlob','currentMain')) and
                              r['currentMain'] == retirement_review['reviewedMain'] and
                              re.fullmatch('[a-f0-9]{64}',r['recordDigest']) and r['approvalComment'] == approval_id and
                              r['uniquePaths'] == [path] and r['added'] == [id] and not r['removed'] and not r['modified'] and
                              r['backlogEqual'] is True and id not in removed and id not in row_ids,
                              'invalid historical closed retirement preservation')
                        closed_verified.add(n)
                    check(len(retired_scopes) == review['historicalRetiredPRs'] and
                          len(closed_verified) == review['historicalClosedPreservationVerified'],
                          'historical retirement count mismatch')
                for r in pr_rows:
                    n = r['pr']
                    expected_status = 'merged' if n in merge_map else 'closed-unmerged' if n in closed_nums else 'open'
                    expected_ids = {k for k, linked_prs in row_ids.items() if n in linked_prs}
                    check(sha(r['head']) and sha(r['base']) and r['title'] and r['status'] == expected_status and
                          r['merge'] == merge_map.get(n) and r['paths'] and
                          len(set(r['paths'])) == len(r['paths']) and all(isinstance(x, str) and x for x in r['paths']) and
                          set(r['explicitHandoffIds']) == expected_ids and
                          len(r['explicitHandoffIds']) == len(expected_ids), 'invalid all-PR scope or handoff link')
                    if expected_status == 'closed-unmerged':
                        check(r.get('priorDisposition') and proof(r.get('priorProof')), 'missing closed-PR preservation locator')
                    expected_disposition = ('mapped-existing-scope' if expected_ids else
                        'historical-owner-retirement-verified' if n in retired_scopes else
                        'historical-closed-preservation-verified' if n in closed_verified else
                        'historical-semantic-review-required' if expected_status == 'merged' else
                        'prior-closed-preservation-review' if expected_status == 'closed-unmerged' else 'open-unmapped')
                    check(r['disposition'] == expected_disposition, 'unsupported historical PR disposition')
                seen_merges, seen_prs = set(), set()
                scope_counts = Counter()
                register_paths = 0
                for g in group_rows:
                    merge, g_prs = g['merge'], numbers(g['prs'])
                    mapped_ids = set().union(*(set(by_pr[n]['explicitHandoffIds']) for n in g_prs if n in by_pr))
                    check(sha(merge) and sha(g['firstParent']) and merge not in seen_merges and
                          g_prs and not seen_prs & g_prs and all(merge_map.get(n) == merge for n in g_prs) and
                          type(g['ahead']) is int and g['ahead'] > 0 and g['paths'] and
                          len(set(g['paths'])) == len(g['paths']) and
                          set(g['explicitHandoffIds']) == mapped_ids and len(g['explicitHandoffIds']) == len(mapped_ids),
                          'invalid unique merge scope or map')
                    check(numbers(g.get('ownerRetiredPRScopes', [])) == g_prs & retired_scopes,
                          'historical retirement merge group scope mismatch')
                    seen_merges.add(merge); seen_prs.update(g_prs)
                    scope_counts[g['scope']] += 1
                    links = g['recordLineage']
                    check(len({r['path'] for r in links}) == len(links) and
                          {r['path'] for r in links} == (set(g['paths']) & set(latest)), 'merge register-path coverage mismatch')
                    for r in links:
                        path = r['path']; changes = r['ancestryChanges']
                        check(changes and len({c['commit'] for c in changes}) == len(changes), 'missing or duplicate lineage change')
                        for c in changes:
                            key = (path, c['commit'])
                            if c['status'] == 'malformed-gap':
                                check(key in gaps, 'unmapped malformed ancestry change')
                            else:
                                check(c['status'] == 'comparison' and key in comparisons and
                                      all(c[k] == [v['id'] for v in comparisons[key][k]] for k in ('added','modified','removed')),
                                      'merge register lineage locator mismatch')
                    register_paths += len(links)
                    gate_comments = [r['comment'] for r in g['ledgerGateCandidates']]
                    exact_comments = set().union(*(set(r['exactLedgerComments']) for r in merged if r['pr'] in g_prs))
                    check(len(set(gate_comments)) == len(gate_comments) and set(gate_comments) <= exact_comments,
                          'invalid historical gate candidate locator')
                check(seen_prs == set(merge_map) and len(seen_merges) == review['mergeGroupCoverage'] and
                      len(seen_prs) == review['mergePRCoverage'] and register_paths == review['registerPathCoverage'] and
                      dict(scope_counts) == review['scopeCounts'] and
                      sum(bool(r['explicitHandoffIds']) for r in pr_rows) == review['mappedPRs'] and
                      sum(r['disposition'] == 'historical-semantic-review-required' for r in pr_rows) == review['unmappedHistoricalPRs'],
                      'historical scope count mismatch')
                screen = review.get('latestSemanticScreen')
                if screen:
                    screened = numbers(screen['prs'])
                    mapped_screen = numbers(screen['mappedPRs'])
                    unresolved_screen = numbers(screen['stillUnresolvedPRs'])
                    retired_screen = numbers(screen.get('retiredPRs', []))
                    check(screened <= set(merge_map) and mapped_screen | unresolved_screen | retired_screen == screened and
                          not mapped_screen & unresolved_screen and not mapped_screen & retired_screen and
                          not unresolved_screen & retired_screen and retired_screen <= retired_scopes and screen['scope'] and
                          all(by_pr[n]['explicitHandoffIds'] and by_pr[n]['disposition'] == 'mapped-existing-scope'
                              for n in mapped_screen) and
                          all(not by_pr[n]['explicitHandoffIds'] and
                              by_pr[n]['disposition'] == 'historical-semantic-review-required'
                              for n in unresolved_screen),
                          'invalid historical semantic-screen partition')
                check(not doc['inventoryComplete'] or (review['semanticDispositionComplete'] is True and
                      review['unmappedHistoricalPRs'] == 0), 'historical PR semantic disposition incomplete')
            check(audit['mergedCommitsInMainHistory'] == len(merged) and audit['mainHistoryHead'] == doc['main'],
                  'historical ancestry snapshot mismatch')
    check(type(doc.get('recoveryOnly', False)) is bool, 'invalid recovery lock')
    return now


def summarize(doc, now, scope):
    rows = [item for item in doc['handoffs'] if scope == 'all' or item['stream'] == scope]
    opened = set(doc['openPRs']) & {p for row in rows for p in row['prs']}
    pending = [row for row in rows if row['state'] not in ('live', 'obsolete')]
    counts = Counter(row['state'] for row in rows)
    review = doc.get('reviews', {}).get(scope, {})
    complete = doc['inventoryComplete']
    # Never treat a partial historical baseline as an empty week.
    measured = complete and review.get('weekComplete') is True and all(r.get('arrivedAt') for r in rows)
    def week(k):
        return sum(now - FOR_WEEK < instant(row[k]) <= now for row in rows if row.get(k)) if measured else None
    m = metrics(len(opened), len(pending), week('arrivedAt'), week('releasedAt'),
                review.get('opportunities'), complete)
    ages = [row.get('eligibleWindows') for row in pending if row.get('readyAt')]
    oldest_known = max((n for n in ages if n is not None), default=None)
    age_complete = complete and review.get('agesComplete') is True and None not in ages
    oldest = max(ages, default=0) if age_complete else oldest_known
    # A scope's prior state cannot override the global recovery lock. A
    # recorded blocker invalidates clearance credit until it is resolved.
    previous = doc['previousMode'] if scope == 'all' else review.get('previous', doc['previousMode'])
    blocked = any(row.get('blocker') for row in pending)
    mode = select_mode(m['q'], m['h'], previous=previous,
                       oldest_windows=oldest, net=m['net'], forecast_deficit=m['shortfall_per_day'],
                       positive_reviews=review.get('positiveReviews', 0),
                       clear_days=review.get('clearDays', 0),
                       complete=age_complete and measured and not blocked)
    # Only dated app-ready handoffs with a full seven days of follow-up enter the cohort.
    cohort = [r for r in rows if r.get('appReadyAt') and
              now - 2 * FOR_WEEK < instant(r['appReadyAt']) <= now - FOR_WEEK]
    on_time = sum(bool(r.get('fieldAt')) and
                  instant(r['appReadyAt']) <= instant(r['fieldAt']) <= instant(r['appReadyAt']) + FOR_WEEK
                  for r in cohort)
    known = complete and review.get('cohortComplete') is True
    return dict(m, states={k: counts[k] for k in STATES}, oldestKnownWindows=oldest,
                ageComplete=age_complete, mode=mode, matureCount=len(cohort) if known else None,
                onTime=on_time if known else None,
                onTimePercent=100 * on_time / len(cohort) if known and cohort else None)


def report(doc):
    now = validate(doc)
    scopes = {s: summarize(doc, now, s) for s in ('all', *STREAMS)}
    mode = max((row['mode'] for row in scopes.values()), key=MODES.index)
    locked = doc.get('recoveryOnly', False)
    if locked:
        mode = 'RECOVERY'
    return dict(asOf=doc['asOf'], main=doc['main'], mode=mode, scopes=scopes,
                newResearch='HOLD' if locked else admission(mode, scopes['all']['q']),
                recoveryOnly=locked, inventoryAudit=doc.get('inventoryAudit'), releaseCleared=False)


def movement(prior, current):
    """Compare reviewed snapshots. No silent removal, reuse or reopening of retired IDs."""
    check(validate(prior) <= validate(current), 'snapshots out of order')
    before = {r['id']: r for r in prior['handoffs']}
    after = {r['id']: r for r in current['handoffs']}
    check(before.keys() <= after.keys(), 'retain all prior handoffs')
    def pending(rows):
        return {key for key, row in rows.items() if row['state'] not in ('live', 'obsolete')}
    old, new = pending(before), pending(after)
    for key, row in before.items():
        check(all(row.get(k) == after[key].get(k) for k in ('stream', 'recordId', 'changeKey'))
              and (not row.get('recordId') or row.get('path') == after[key].get('path')),
              f'{key}: changed identity')
        if key not in old:
            check(after[key]['state'] == row['state'], f'{key}: changed discharge')
    prev_prs, next_prs = set(prior['openPRs']), set(current['openPRs'])
    added = after.keys() - before.keys()
    # A pre-existing ledger or register hold discovered during reconciliation
    # is an inventory correction, not work admitted this period. Historical
    # live rows rediscovered are not new discharges either.
    discovered = {key for key in added if after[key].get('discoveredExisting')}
    arrivals = added - discovered
    return dict(qBefore=len(prev_prs), opened=sorted(next_prs-prev_prs), closed=sorted(prev_prs-next_prs),
                qAfter=len(next_prs), hBefore=len(old), new=sorted(arrivals),
                discovered=sorted(discovered), discoveredPending=sorted(discovered & new),
                discharged=sorted((old | arrivals) - new), hAfter=len(new),
                complete=prior['inventoryComplete'] and current['inventoryComplete'])


def cell(text):
    return ' '.join(text.split()).replace('|', r'\|')


def panels(doc):
    data = report(doc)
    m = data['scopes']['all']
    bound = '' if m['complete'] else '≥'
    title = f"## P8-002b · Reviewed snapshot {doc['asOf']} · {data['mode']}"
    totals = (f"Open PRs {m['q']} · unresolved {bound}{m['h']} · PR deficit {m['queue_deficit']} · "
              f"handoff deficit {bound}{m['handoff_deficit']} · target 0–4 each.")
    common = [title, '', totals, '',
              'Recheck [issue #20](https://github.com/leroypresley66-droid/trades-reference/issues/20) '
              'and GitHub before acting. [Reviewed inventory](handoffs.json) · [rules](operations.md).']
    audit = doc.get('inventoryAudit')
    if audit:
        common += ['', f"Branch/PR-backed pending: {audit['repositoryBackedPending']} at this snapshot. "
                   f"Existing main-register holds: {audit.get('mainRegisterHoldsPending', 0)}; flagged-record reviews/holds: {audit.get('registerStateFlagPending', 0)}; ledger-only: {audit.get('ledgerOnlyPending', 0)}; historical consumer reviews/holds: {audit.get('historicalConsumerPending', 0)}. "
                   f"Indexed {audit['commentsFetched']} ledger comments, {audit['branchesFetched']} branches "
                   f"and {audit['pullRequestsFetched']} PRs. {audit['coverageGap']}"]
    if doc.get('recoveryOnly'):
        measured = (audit or {}).get('measuredRecovery', {})
        target, stretch = measured.get('dailyTarget'), measured.get('stretchTarget')
        goal = ''
        if type(target) is int and target > 0:
            goal = f'{target} verified net discharges/day is the target'
            goal += f', stretch {stretch}/day' if type(stretch) is int and stretch >= target else ''
            goal += '; neither is guaranteed. '
        common += ['', '**Recovery only.** No new intake until verified zero backlog and owner confirmation. '
                   + goal + 'An exact completion forecast requires complete inventory and measured net discharges.']
    stats = ['| Stream | Open PRs | Unresolved | Ready | Blocked | CI | Merged pending proof |',
             '|---|---:|---:|---:|---:|---:|---:|']
    for scope, row in data['scopes'].items():
        st = row['states']
        stats.append(f"| {scope} | {row['q']} | {bound}{row['h']} | {st['ready']} | {st['blocked']} | "
                     f"{st['ci']} | {st['merged']} |")
    stats += ['', 'State counts describe recorded evidence only. Missing readiness dates remain unknown. '
              'A reference release and a verified app capability are tracked separately. '
              '[Review next actions](release-queue.md).']
    queue = ['| Work item | Stage | Owner | Next action |', '|---|---|---|---|']
    for r in sorted(doc['handoffs'], key=lambda r: r['id'] != 'p8-002b-trades-pilot-20261229'):
        if r['state'] in ('live', 'obsolete'):
            continue
        queue.append(f"| [{cell(r['title'])}]({r['source']}) | {r['state']} | {cell(r['owner'])} | {cell(r['next'])} |")
    return {name: '\n'.join([START, *common, '', *content, END])
            for name, content in [('release-queue.md', queue), ('punchlist.md', stats)]}


def render(path, panel):
    old = path.read_text()
    if START not in old and END not in old:
        title, body = old.split('\n', 1)
        return title + '\n\n' + panel + '\n' + body
    check(old.count(START) == old.count(END) == 1 and old.index(START) < old.index(END),
          'bad tracker markers')
    return old.split(START)[0] + panel + old.split(END)[1]


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    flags = cli.add_mutually_exclusive_group()
    flags.add_argument('--render', action='store_true', help='write current panels locally')
    flags.add_argument('--check', action='store_true', help='fail on stale generated panels')
    flags.add_argument('--previous', type=Path, help='compare with an earlier reviewed snapshot')
    args = cli.parse_args()
    try:
        doc = json.loads((ROOT / 'handoffs.json').read_text(), object_pairs_hook=unique)
        if args.check or args.render:
            prepared = {ROOT / name: render(ROOT / name, panel) for name, panel in panels(doc).items()}
            for path, new in prepared.items():
                if args.check:
                    check(path.read_text() == new, f'{path.name} needs --render')
                else:
                    path.write_text(new)
        else:
            data = report(doc)
            if args.previous:
                prior = json.loads(args.previous.read_text(), object_pairs_hook=unique)
                data['movement'] = movement(prior, doc)
            print(json.dumps(data, indent=2))
    except (KeyError, AttributeError, ValueError, TypeError, OSError) as exc:
        cli.error(str(exc))
