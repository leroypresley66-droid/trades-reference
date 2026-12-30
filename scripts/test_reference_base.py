import subprocess
import tempfile
import unittest
from pathlib import Path

from reference_base import resolve_base


class ReferenceBaseTest(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.temp = tempfile.TemporaryDirectory()
        cls.repo = Path(cls.temp.name)
        def git(*args):
            return subprocess.check_output(['git', *args], cwd=cls.repo, text=True).strip()
        cls.git = staticmethod(git)
        git('init', '-q')
        git('config', 'user.name', 'Test')
        git('config', 'user.email', 'test@example.invalid')
        git('commit', '--allow-empty', '-qm', 'old base')
        cls.old = git('rev-parse', 'HEAD')
        (cls.repo / 'retained-record').write_text('keep')
        git('add', '.')
        git('commit', '-qm', 'current base')
        cls.base = git('rev-parse', 'HEAD')
        tree = git('write-tree')
        cls.head = git('commit-tree', tree, '-p', cls.old, '-m', 'PR')
        cls.merge = git('commit-tree', tree, '-p', cls.base, '-p', cls.head, '-m', 'test merge')
        cls.unrelated = git('commit-tree', tree, '-m', 'unrelated root')
        git('checkout', '--detach', '-q', cls.merge)

    @classmethod
    def tearDownClass(cls):
        cls.temp.cleanup()

    def resolve(self, reported=None, **changes):
        values = dict(event_name='pull_request',
                      event={'pull_request': {'base': {'sha': reported or self.old},
                                              'head': {'sha': self.head}}},
                      ref='refs/pull/19/merge', sha=self.merge, cwd=self.repo)
        values.update(changes)
        return resolve_base(**values)

    def test_stale_event_uses_actual_parent(self):
        self.assertEqual(self.base, self.resolve())

    def test_current_event_uses_same_parent(self):
        self.assertEqual(self.base, self.resolve(self.base))

    def test_wrong_checkout_or_ref_is_rejected(self):
        for change in [dict(sha=self.head), dict(ref='refs/heads/main')]:
            with self.subTest(change=change), self.assertRaises(ValueError):
                self.resolve(**change)

    def test_wrong_head_is_rejected(self):
        with self.assertRaises(ValueError):
            self.resolve(event={'pull_request': {'base': {'sha': self.old}, 'head': {'sha': self.old}}})

    def test_divergent_base_is_rejected(self):
        with self.assertRaises(ValueError):
            self.resolve(self.unrelated)

    def test_non_merge_checkout_is_rejected(self):
        self.git('checkout', '--detach', '-q', self.head)
        try:
            with self.assertRaises(ValueError):
                self.resolve(sha=self.head)
        finally:
            self.git('checkout', '--detach', '-q', self.merge)

    def test_push_uses_previous_commit_even_when_divergent(self):
        for before in [self.old, self.unrelated]:
            self.assertEqual(before, self.resolve(event_name='push', event={'before': before}))

    def test_missing_or_zero_push_base_fails_closed(self):
        for before in [None, '', '0' * 40, 'invalid']:
            with self.subTest(before=before), self.assertRaises(ValueError):
                self.resolve(event_name='push', event={'before': before})

    def test_manual_and_unknown_events(self):
        self.assertEqual(self.merge, self.resolve(event_name='workflow_dispatch', event={}))
        with self.assertRaises(ValueError):
            self.resolve(event_name='unknown', event={})
