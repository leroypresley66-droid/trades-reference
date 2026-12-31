"""Pure, read-only P8-002b planning rules. No result authorizes a merge."""

from math import isfinite

TARGET = 4
DAYS = 7
MODES = ('NORMAL', 'WARNING', 'RECOVERY')


def _count(value, *, optional=True, signed=False):
    if value is None and optional:
        return
    if type(value) is not int or (value < 0 and not signed):
        raise ValueError('invalid count: ' + repr(value))


def _flags(*values):
    if any(type(v) is not bool for v in values):
        raise ValueError('expected true/false flags')


def metrics(q, h, a7=None, r7=None, opportunities=None, complete=False):
    """Pass distinct handoffs and verified seven-day totals for the same scope.

    q is the open PR count. When inventory is incomplete, h, its deficit,
    recovery increment, required rate and shortfall are *lower bounds*.
    Supply None for unknown inputs, including incomplete seven-day counts.
    Capacity = verified live handoffs per applicable integration opportunity.
    """
    _flags(complete)
    for count in (q, h, a7, r7, opportunities):
        _count(count)
    if complete and (q is None or h is None):
        raise ValueError('complete inventory requires both queue counts')

    dq = None if q is None else max(0, q - TARGET)
    dh = None if h is None else max(0, h - TARGET)
    recovery = None if dh is None else (dh + DAYS - 1) // DAYS
    net = None if a7 is None or r7 is None else a7 - r7
    # Keep numerators integral until the final division, including at equality.
    required = None if recovery is None or a7 is None else a7 + DAYS * recovery
    gap = None if required is None or r7 is None else required - r7
    clearance = None
    if complete and net is not None and net < 0:
        # Whole days to the handoff target at unchanged observed net throughput.
        clearance = (dh * DAYS + (-net) - 1) // (-net)

    return {
        'q': q, 'h': h, 'complete': complete,
        'queue_deficit': dq, 'handoff_deficit': dh,
        'a7': a7, 'r7': r7, 'net': net,
        'inflow_per_day': None if a7 is None else a7 / DAYS,
        'releases_per_day': None if r7 is None else r7 / DAYS,
        'opportunities': opportunities,
        'capacity': None if r7 is None or not opportunities else r7 / opportunities,
        'recovery_per_day': recovery,
        'required_per_day': None if required is None else required / DAYS,
        'shortfall_per_day': None if gap is None else max(0, gap) / DAYS,
        'surplus_per_day': None if gap is None or not complete else max(0, -gap) / DAYS,
        'clearance_days': clearance,
    }


def select_mode(q, h, *, previous='RECOVERY', oldest_windows=None, net=None,
                positive_reviews=0, clear_days=0, complete=False,
                forecast_deficit=None):
    """Use the highest observed trigger, retaining prior risk on unknowns.

    oldest_windows is elapsed eligible windows (0 when none). net = A7 - R7.
    forecast_deficit is daily shortfall or a Boolean indicator. Count consecutive
    integration reviews for growth/shortfall, and distinct consecutive daily
    integration reviews for clearance. Never credit unknown or blocked days.
    """
    _flags(complete)
    for count in (q, h, oldest_windows):
        _count(count)
    for count in (positive_reviews, clear_days):
        _count(count, optional=False)
    _count(net, signed=True)
    if previous is not None and previous not in MODES:
        raise ValueError('invalid previous mode')
    if forecast_deficit is not None and (
            type(forecast_deficit) not in (bool, int, float)
            or not isfinite(forecast_deficit) or forecast_deficit < 0):
        raise ValueError('invalid forecast shortfall')

    high = max(q or 0, h or 0)
    age = oldest_windows or 0
    growth = (net or 0) > 0
    if high >= 10 or age > 2 or positive_reviews >= 2:
        return 'RECOVERY'
    known = complete and None not in (q, h, oldest_windows, net, forecast_deficit)
    if previous == 'RECOVERY' and (
            not known or high > TARGET or growth or clear_days < 2):
        return 'RECOVERY'
    if high > TARGET or age >= 1 or growth or forecast_deficit:
        return 'WARNING'
    if not known:
        return previous or 'WARNING'
    return 'NORMAL'


def admission(mode, q, *, compatible=False, locked=False, essential=False):
    """Plan research intake. Essential exceptions need a recorded reason.

    REUSE requires the same field objective on an unlocked isolated branch.
    STAGE means retain immutable evidence in the ledger and handoff inventory.
    """
    if mode not in MODES:
        raise ValueError('invalid mode')
    _count(q)
    _flags(compatible, locked, essential)
    if compatible and not locked:
        return 'REUSE'
    if essential:
        return 'ESSENTIAL_REVIEW'
    if mode != 'NORMAL' or q is None or q >= TARGET or (compatible and locked):
        return 'STAGE'
    return 'OPEN_PR'
