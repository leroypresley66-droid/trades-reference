"""Read-only CI follow-through for one exact PR head or main push."""
import argparse
import sys
import time

from reconcile import get, sha

WORKFLOWS = ('.github/workflows/reference-validation.yml', '.github/workflows/field-tests.yml')
PAGES = 'dynamic/pages/pages-build-deployment'


def inspect_runs(runs, commit, event):
    expected = [(path, event) for path in WORKFLOWS]
    if event == 'push':
        expected.append((PAGES, 'dynamic'))
    state = 0
    for path, trigger in expected:
        found = [r for r in runs if r['event'] == trigger and r['head_sha'] == commit
                 and r['path'] == path and (event != 'push' or r['head_branch'] == 'main')]
        if len(found) != 1:
            print(path, 'unknown or ambiguous', [r['id'] for r in found])
            state = max(state, 2 if found else 1)
            continue
        run = found[0]
        print(path, run['html_url'], 'attempt', run['run_attempt'], run['status'], run['conclusion'])
        if run['status'] != 'completed':
            state = max(state, 1)
        elif run['conclusion'] != 'success':
            state = 2
    return state


def follow(commit, event, minutes):
    deadline = time.monotonic() + 60 * minutes
    while True:
        result = get(f'actions/runs?head_sha={commit}&per_page=100')
        if result['total_count'] > len(result['workflow_runs']):
            sys.exit('Incomplete run list. Check pagination.')
        state = inspect_runs(result['workflow_runs'], commit, event)
        if state != 1 or time.monotonic() + 45 > deadline:
            break
        time.sleep(45)
    print('Read actual job logs, refresh refs and compare before merge. Verify public blobs after push.')
    for run in result['workflow_runs']:
        if run['head_sha'] == commit and run['event'] in (event, 'dynamic'):
            for job in get(f"actions/runs/{run['id']}/jobs?per_page=100")['jobs']:
                print(job['id'], job['name'], job['conclusion'] or job['status'], job['html_url'])
    return state


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('event', choices=['pull_request', 'push'])
    cli.add_argument('commit', type=sha)
    cli.add_argument('--minutes', type=int, choices=range(31), default=0, metavar='0-30')
    args = cli.parse_args()
    sys.exit(follow(args.commit, args.event, args.minutes))
