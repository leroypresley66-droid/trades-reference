"""Read-only Chicago trade assignments. No clock, network, scheduler or release writes."""

import argparse
from collections import Counter
from datetime import date, datetime
import json
from zoneinfo import ZoneInfo


CHICAGO = ZoneInfo('America/Chicago')
PILOT = date(2026, 12, 30)
ADAPTIVE = date(2027, 1, 13)
MODES = ('NORMAL', 'WARNING', 'RECOVERY')

# The other four assignments depend on the date or allocation mode.
FIXED = {
    1: ('regression', 'regression', 'Release gates, then independent formula check'),
    2: ('research', 'consumables', 'Wire, rod and SAW combinations'),
    3: ('implementation', 'consumables', 'Verify manufacturers and integrate consumables'),
    4: ('research', 'codes', 'Codes and standards depth'),
    5: ('research', 'settings', 'Welding settings depth'),
    6: ('research', 'procedures', 'Welding procedures depth'),
    7: ('research', 'fabrication', 'Pipefitting and fabrication'),
    8: ('implementation', 'consumables', 'Offline index development'),
    9: ('implementation', 'general', 'General integration and corrections'),
    10: ('research', 'consumables', 'SMAW and GTAW'),
    12: ('implementation', 'settings', 'Welding Settings implementation'),
    13: ('regression', 'regression', 'Release gates, then independent formula check'),
    14: ('analysis', 'analysis', 'Technical analysis and cross-referencing'),
    15: ('research', 'consumables', 'Manufacturer data extraction'),
    18: ('implementation', 'procedures', 'WPS/PQR library and procedure tools'),
    20: ('research', 'b31', 'Stand-alone B31 library'),
    21: ('implementation', 'general', 'General integration with stand-alone Codes priority'),
    22: ('implementation', 'consumables', 'Validate and integrate consumables'),
    23: ('implementation', 'fabrication', 'Fabrication releases and backlog recovery'),
}


def plan(day, mode='RECOVERY'):
    """Use the previous closing allocation mode locked for this Chicago day.

    The pilot fixes the allocation only. Safety, backlog and release controls
    still apply independently at dispatch and throughout the assigned work.
    """
    if type(day) is not date or day < PILOT:
        raise ValueError('Chicago date must be 2026-12-30 or later')
    if mode not in MODES:
        raise ValueError('invalid allocation mode')
    pilot = day < ADAPTIVE
    expand = not pilot and mode == 'NORMAL'
    recover = not pilot and mode == 'RECOVERY'
    scope = 'codes' if (day - PILOT).days % 2 == 0 else 'procedures'
    rotating = 'implementation' if recover else 'research'
    focus = 'implementation' if recover else 'breadth research'
    rows = dict(FIXED)
    rows[11] = (('research', 'consumables', 'Wire, rod and SAW combinations')
                if expand else ('implementation', 'settings', 'Welding calculator and consumables'))
    rows[16] = (rotating, scope, f'{scope.capitalize()} {focus}')
    rows[17] = (rotating, 'settings', f'Welding settings and equipment {focus}')
    rows[19] = (('research', 'fabrication', 'Fabrication breadth research')
                if expand else ('implementation', 'fabrication', 'Pipefitting and fabrication tools'))
    slots = {hour: dict(category=category, stream=stream, task=task)
             for hour, (category, stream, task) in sorted(rows.items())}
    return {
        'date': day.isoformat(), 'timezone': CHICAGO.key, 'mode': mode, 'pilot': pilot,
        'counts': dict(Counter(row['category'] for row in slots.values())), 'slots': slots,
    }


def dispatch(scheduled_for, mode='RECOVERY'):
    """Resolve only the provided scheduled instant, never a start or execution time."""
    stamp = datetime.fromisoformat(scheduled_for.replace('Z', '+00:00'))
    if stamp.utcoffset() is None:
        raise ValueError('scheduled-for needs Z or a numeric UTC offset')
    local = stamp.astimezone(CHICAGO)
    if local.hour == 0 or local.minute or local.second or local.microsecond:
        raise ValueError('scheduled-for must resolve to a Chicago hour from 01:00 to 23:00')
    daily = plan(local.date(), mode)
    daily['hour'] = local.hour
    daily['assignment'] = daily.pop('slots')[local.hour]
    return daily


def main(argv=None):
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('date', nargs='?', help='Chicago day YYYY-MM-DD')
    parser.add_argument('--mode', choices=MODES, default='RECOVERY',
                        help='locked allocation mode from prior close (default RECOVERY)')
    parser.add_argument('--scheduled-for', help='ISO instant with offset or Z, overrides date')
    args = parser.parse_args(argv)
    try:
        if args.scheduled_for is not None:
            result = dispatch(args.scheduled_for, args.mode)
        elif args.date:
            result = plan(date.fromisoformat(args.date), args.mode)
        else:
            parser.error('provide a date or --scheduled-for')
    except ValueError as exc:
        parser.error(str(exc))
    print(json.dumps(result, indent=2))


if __name__ == '__main__':
    main()
