"""Resolve the preservation baseline for the tree actually checked out by Actions."""
import json
import os
from pathlib import Path
import re
import subprocess
import sys


def git(cwd, *args):
    return subprocess.check_output(['git', *args], cwd=cwd, text=True).strip()


def commit(cwd, value):
    if not isinstance(value, str) or not re.fullmatch('[0-9a-f]{40}', value) or value == '0' * 40:
        raise ValueError('Missing or invalid comparison commit')
    if git(cwd, 'rev-parse', value + '^{commit}') != value:
        raise ValueError('Comparison object must be a commit')
    return value


def resolve_base(event_name, event, ref, sha, cwd):
    checked = git(cwd, 'rev-parse', 'HEAD')
    if commit(cwd, sha) != checked:
        raise ValueError('Checkout does not match the workflow SHA')
    if event_name == 'pull_request':
        if not re.fullmatch(r'refs/pull/[0-9]+/merge', ref):
            raise ValueError('PR validation requires the GitHub merge ref')
        parents = git(cwd, 'show', '-s', '--format=%P', 'HEAD').split()
        pr = event.get('pull_request', {})
        head = commit(cwd, pr.get('head', {}).get('sha'))
        reported = commit(cwd, pr.get('base', {}).get('sha'))
        if len(parents) != 2 or parents[1] != head:
            raise ValueError('Merge parents do not identify the exact PR head')
        actual = commit(cwd, parents[0])
        # An older event base is acceptable only when the tested base contains it.
        # A force-rewritten/divergent base requires a fresh review instead.
        if subprocess.run(['git', 'merge-base', '--is-ancestor', reported, actual], cwd=cwd).returncode:
            raise ValueError('Event base is not an ancestor of the tested merge base')
        if actual != reported:
            print(f'Event base {reported}; tested merge base {actual}', file=sys.stderr)
        return actual
    if event_name == 'push':
        # Compare against the previous push even when it is not an ancestor.
        # Never use the new merge's first parent instead: that can hide deletions.
        return commit(cwd, event.get('before'))
    if event_name == 'workflow_dispatch':
        # An explicit manual validation has no previous-change baseline.
        return checked
    raise ValueError('Unsupported validation event')


if __name__ == '__main__':
    try:
        event = json.loads(Path(os.environ['GITHUB_EVENT_PATH']).read_text())
        print(resolve_base(os.environ['GITHUB_EVENT_NAME'], event,
                           os.environ['GITHUB_REF'], os.environ['GITHUB_SHA'], Path.cwd()))
    except (KeyError, ValueError, OSError, subprocess.CalledProcessError) as error:
        sys.exit(f'Reference baseline unavailable: {error}')
