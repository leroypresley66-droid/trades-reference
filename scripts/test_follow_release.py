import unittest
from contextlib import redirect_stdout
from io import StringIO

from follow_release import inspect_runs, WORKFLOWS, PAGES


def run(path, **changes):
    return dict(dict(path=path, event='pull_request', head_sha='a', head_branch='main',
                     id=1, html_url='example', run_attempt=1, status='completed',
                     conclusion='success'), **changes)


class FollowTest(unittest.TestCase):
    def test_requires_both_exact_runs(self):
        first, second = WORKFLOWS
        with redirect_stdout(StringIO()):
            self.assertEqual(0, inspect_runs([run(first), run(second)], 'a', 'pull_request'))
            for changes in [dict(head_sha='b'), dict(event='push'), dict(status='in_progress')]:
                self.assertEqual(1, inspect_runs([run(first), run(second, **changes)], 'a', 'pull_request'))
            for outcome in ['failure', 'cancelled', 'skipped', 'timed_out']:
                self.assertEqual(2, inspect_runs([run(second, conclusion=outcome)], 'a', 'pull_request'))
            self.assertEqual(2, inspect_runs([run(first), run(first)], 'a', 'pull_request'))

    def test_push_requires_main_and_separate_pages_run(self):
        runs = [run(p, event='push') for p in WORKFLOWS]
        with redirect_stdout(StringIO()):
            self.assertEqual(1, inspect_runs(runs, 'a', 'push'))
            runs.append(run(PAGES, event='dynamic'))
            self.assertEqual(0, inspect_runs(runs, 'a', 'push'))
            runs[0]['head_branch'] = 'other'
            self.assertEqual(1, inspect_runs(runs, 'a', 'push'))
