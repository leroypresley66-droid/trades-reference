from contextlib import redirect_stdout
from datetime import date, timedelta
import io
import json
import unittest

from trades_plan import dispatch, main, plan


class PlanTest(unittest.TestCase):
    def check_counts(self, day, mode, research, implementation):
        day_plan = plan(day, mode)
        self.assertEqual(set(day_plan['slots']), set(range(1, 24)))
        self.assertEqual(day_plan['counts'], dict(research=research,
                         implementation=implementation, analysis=1, regression=2))
        return day_plan

    def test_fourteen_pilot_days_fixed_across_modes(self):
        for n in range(14):
            day = date(2026, 12, 30) + timedelta(days=n)
            for mode in ('NORMAL', 'WARNING', 'RECOVERY'):
                daily = self.check_counts(day, mode, 10, 10)
                self.assertTrue(daily['pilot'])
                self.assertEqual(daily['slots'][16]['stream'], 'procedures' if n % 2 else 'codes')

    def test_adaptive_boundary_and_only_authorized_changes(self):
        day = date(2027, 1, 13)
        base = self.check_counts(day, 'WARNING', 10, 10)
        self.assertFalse(base['pilot'])
        self.assertEqual(base['slots'][16]['stream'], 'codes')
        for mode, r, i, changed in (('NORMAL', 12, 8, {11, 19}),
                                     ('RECOVERY', 8, 12, {16, 17})):
            slots = self.check_counts(day, mode, r, i)['slots']
            self.assertEqual({h for h in slots if slots[h] != base['slots'][h]}, changed)
        self.assertEqual(plan(day)['mode'], 'RECOVERY')
        self.assertEqual(plan(day)['slots'][16]['stream'], 'codes')
        self.assertEqual(plan(day + timedelta(days=1))['slots'][16]['stream'], 'procedures')
        self.assertEqual(plan(day, 'NORMAL')['slots'][11]['stream'], 'consumables')
        self.assertEqual(plan(day, 'NORMAL')['slots'][19]['stream'], 'fabrication')

    def test_rotation_follows_elapsed_dates_through_leap_day(self):
        days = [date(2028, 2, 28) + timedelta(days=n) for n in range(3)]
        self.assertEqual([plan(d)['slots'][16]['stream'] for d in days],
                         ['procedures', 'codes', 'procedures'])

    def test_preserves_protected_hours(self):
        for mode in ('NORMAL', 'WARNING', 'RECOVERY'):
            slots = plan(date(2027, 1, 20), mode)['slots']
            self.assertEqual([h for h in slots if slots[h]['category'] == 'regression'], [1, 13])
            self.assertEqual(slots[14]['category'], 'analysis')
            self.assertEqual(slots[20]['stream'], 'b31')
            self.assertIn('Codes', slots[21]['task'])
            for h in (3, 22):
                self.assertEqual(slots[h]['stream'], 'consumables')
                self.assertEqual(slots[h]['category'], 'implementation')
            self.assertEqual(slots[18]['stream'], 'procedures')
            self.assertEqual(slots[23]['stream'], 'fabrication')

    def test_explicit_timestamp_wins_even_across_date_boundary(self):
        output = io.StringIO()
        with redirect_stdout(output):
            main(['2027-01-13', '--scheduled-for', '2027-01-13T01:00:00Z', '--mode', 'NORMAL'])
        result = json.loads(output.getvalue())
        self.assertEqual((result['date'], result['hour']), ('2027-01-12', 19))
        self.assertEqual(result['assignment']['category'], 'implementation')
        self.assertTrue(result['pilot'])

    def test_offsets_and_daylight_saving(self):
        local = dispatch('2027-01-13T16:00:00-06:00')
        self.assertEqual(local, dispatch('2027-01-13T22:00:00Z'))
        self.assertEqual(dispatch('2027-07-01T21:00:00Z')['hour'], 16)
        self.assertEqual(dispatch('2027-11-07T06:00:00Z'), dispatch('2027-11-07T07:00:00Z'))

    def test_reject_naive_unscheduled_and_historical(self):
        for stamp in ('2026-12-30T14:00:00', '2026-12-30T06:00:00Z',
                      '2026-12-30T05:00:00Z', '2026-12-30T08:01:00Z',
                      '2027-01-14T17:00:00.123Z'):
            with self.subTest(stamp=stamp), self.assertRaises(ValueError):
                dispatch(stamp)
        with self.assertRaises(ValueError):
            plan(date(2026, 12, 29))
        with self.assertRaises(ValueError):
            plan(date(2027, 1, 30), 'INVALID')
