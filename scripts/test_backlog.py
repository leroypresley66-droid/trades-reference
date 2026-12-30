import unittest

from backlog import admission, metrics, select_mode


class PlanningTest(unittest.TestCase):
    def test_current_lower_bounds_do_not_claim_clearance(self):
        m = metrics(4, 14)
        self.assertEqual((m['queue_deficit'], m['handoff_deficit']), (0, 10))
        self.assertEqual(m['recovery_per_day'], 2)
        for key in ('net', 'required_per_day', 'shortfall_per_day', 'capacity',
                    'clearance_days', 'surplus_per_day'):
            self.assertIsNone(m[key])

    def test_ceiling_applies_to_recovery_only(self):
        for h, increment in ((0, 0), (4, 0), (5, 1), (11, 1), (12, 2)):
            with self.subTest(h=h):
                m = metrics(7, h, 9, 8, 20, True)
                self.assertEqual(m['queue_deficit'], 3)
                self.assertEqual(m['recovery_per_day'], increment)
                self.assertAlmostEqual(m['required_per_day'], 9/7 + increment)
                self.assertAlmostEqual(m['shortfall_per_day'], 1/7 + increment)
                self.assertEqual(m['capacity'], 8/20)
                self.assertEqual(m['net'], 1)
                self.assertIsNone(m['clearance_days'])

    def test_clearance_is_to_target_and_requires_net_outflow(self):
        m = metrics(2, 14, 7, 16, 8, True)
        self.assertEqual(m['inflow_per_day'], 1)
        self.assertEqual(m['releases_per_day'], 16/7)
        self.assertEqual(m['required_per_day'], 3)
        self.assertEqual(m['shortfall_per_day'], 5/7)
        self.assertEqual(m['clearance_days'], 8)  # ceil(10 / (9 / 7))
        self.assertIsNone(metrics(2, 14, 7, 7, 8, True)['clearance_days'])
        m = metrics(2, 14, 7, 28, 8, True)
        self.assertEqual(m['surplus_per_day'], 1)
        self.assertEqual(m['shortfall_per_day'], 0)
        self.assertEqual(m['clearance_days'], 4)

    def test_unknown_is_distinct_from_zero(self):
        m = metrics(None, None, 0, 0, 0)
        self.assertEqual(m['net'], 0)
        for key in ('handoff_deficit', 'queue_deficit', 'capacity', 'required_per_day'):
            self.assertIsNone(m[key])
        self.assertEqual(metrics(0, 0, 0, 0, 3, True)['capacity'], 0)
        m = metrics(2, 14, 7, 28, 8, False)
        self.assertIsNone(m['clearance_days'])
        self.assertIsNone(m['surplus_per_day'])

    def test_reject_false_evidence(self):
        for bad in (-1, True, '3', 0.5, float('nan')):
            with self.subTest(bad=bad), self.assertRaises(ValueError):
                metrics(3, 5, r7=bad)
        with self.assertRaises(ValueError):
            metrics(None, 4, complete=True)


class ControllerTest(unittest.TestCase):
    def decide(self, **overrides):
        args = dict(q=4, h=4, previous='NORMAL', oldest_windows=0, net=0,
                    forecast_deficit=0, complete=True)
        return select_mode(**dict(args, **overrides))

    def test_thresholds_independent_for_pr_and_handoffs(self):
        for key in ('q', 'h'):
            for count, wanted in ((4, 'NORMAL'), (5, 'WARNING'),
                                  (9, 'WARNING'), (10, 'RECOVERY')):
                with self.subTest(key=key, count=count):
                    self.assertEqual(self.decide(**{key: count}), wanted)

    def test_growth_age_and_repeat_pressure(self):
        for age, mode in ((0, 'NORMAL'), (1, 'WARNING'), (2, 'WARNING'), (3, 'RECOVERY')):
            self.assertEqual(self.decide(oldest_windows=age), mode)
        self.assertEqual(self.decide(net=1), 'WARNING')
        self.assertEqual(self.decide(forecast_deficit=1/7), 'WARNING')
        self.assertEqual(self.decide(positive_reviews=2), 'RECOVERY')

    def test_unknowns_cannot_clear_or_hide_known_triggers(self):
        self.assertEqual(select_mode(4, None), 'RECOVERY')
        self.assertEqual(select_mode(4, None, previous=None), 'WARNING')
        self.assertEqual(self.decide(previous='WARNING', net=None), 'WARNING')
        self.assertEqual(self.decide(previous='RECOVERY', clear_days=2, complete=False), 'RECOVERY')
        self.assertEqual(select_mode(None, 10, previous=None), 'RECOVERY')
        self.assertEqual(select_mode(None, 1, previous='NORMAL', oldest_windows=3), 'RECOVERY')
        self.assertEqual(select_mode(5, None, previous='NORMAL'), 'WARNING')

    def test_clearance_requires_two_daily_reviews_and_current_evidence(self):
        clear = dict(previous='RECOVERY', clear_days=2)
        self.assertEqual(self.decide(previous='RECOVERY', clear_days=1), 'RECOVERY')
        self.assertEqual(self.decide(**clear), 'NORMAL')
        self.assertEqual(self.decide(**clear, oldest_windows=1), 'WARNING')
        for problem in (dict(q=5), dict(h=5), dict(oldest_windows=3), dict(net=1),
                        dict(net=None), dict(forecast_deficit=None)):
            with self.subTest(problem=problem):
                self.assertEqual(self.decide(**clear, **problem), 'RECOVERY')

    def test_admission_respects_review_lock_and_exceptions(self):
        self.assertEqual(admission('NORMAL', 3), 'OPEN_PR')
        self.assertEqual(admission('NORMAL', 4), 'STAGE')
        self.assertEqual(admission('NORMAL', None), 'STAGE')
        for mode in ('NORMAL', 'WARNING', 'RECOVERY'):
            self.assertEqual(admission(mode, 4, compatible=True), 'REUSE')
            self.assertEqual(admission(mode, 2, compatible=True, locked=True), 'STAGE')
            self.assertEqual(admission(mode, 6, essential=True), 'ESSENTIAL_REVIEW')
        for mode in ('WARNING', 'RECOVERY'):
            self.assertEqual(admission(mode, 2), 'STAGE')

    def test_invalid_inputs_do_not_authorize_changes(self):
        for invalid in (dict(positive_reviews=-1), dict(previous='OK'), dict(net=True),
                        dict(clear_days=None), dict(forecast_deficit=float('nan'))):
            with self.assertRaises(ValueError):
                self.decide(**invalid)
        with self.assertRaises(ValueError):
            admission('NORMAL', 1, locked='false')
