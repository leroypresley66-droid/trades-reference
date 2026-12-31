"""Read-only GitHub #20 coverage, never release approval or proof of delivery.

python3 scripts/ledger_coverage.py --through 2026-12-29T20
    Seven local days ending after the specified Chicago hour. Use --from-date
    YYYY-MM-DD to begin at midnight on a particular date. --full bypasses the
    incremental cache. --snapshot FILE accepts a complete REST comment array
    or an inventory object with "issue" and "comments" for offline review.
"""
import argparse
import json
import os
import re
import sys
import tempfile
import time
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import Request, urlopen
from zoneinfo import ZoneInfo

CHICAGO = ZoneInfo('America/Chicago')
ISSUE = 'https://api.github.com/repos/leroypresley66-droid/trades-reference/issues/20'
ROOT = Path(__file__).resolve().parents[1]
VERSION = 3
STAMP = re.compile(r'\d{4}-\d\d-\d\d[T ]\d\d:\d\d(?::\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)')
EVENT = re.compile(r'^[ \t]*(?:<!--[ \t]*)?TRADES-EVENT-v1\b[ \t]*(.*?)[ \t]*(?:-->)?[ \t]*\r?$', re.M)
FIELDS = ('mode', 'allocation', 'id', 'state', 'head', 'owner', 'next')


def timestamp(raw):
    value = datetime.fromisoformat(raw.replace('Z', '+00:00'))
    if value.tzinfo is None:
        raise ValueError('expected an offset timestamp')
    return value


def classify(body):
    # Only the heading is authoritative. Do not turn links to prior runs,
    # owner comments or the words "manual GTAW" into scheduled/manual keys.
    first = body.strip().split('\n', 1)[0].strip().strip('#* `')
    first = first.removeprefix('<!--').strip()
    if re.match(r'(?:run-key:\s*|key:\W*|occurrence (?:key )?|P8-002b )?manual\b', first, re.I):
        return 'manual', None
    if not re.match(r'(?:scheduled-key|occurrence-key|key|scheduled occurrence|'
                    r'occurrence ledger|scheduled_for)\b|\d{4}-\d\d-\d\dT', first, re.I):
        return 'unknown', None
    match = STAMP.search(first[:110])
    if not match:
        return 'unknown', None
    if re.match(r'\s+manual\b', first[match.end():], re.I):
        return 'manual', None
    try:
        raw = timestamp(match.group())
    except ValueError:
        return 'unknown', None
    local = raw.astimezone(CHICAGO)
    if raw.utcoffset() and local.utcoffset() != raw.utcoffset():
        return 'unknown', None
    if local.hour == 0 or local.minute or local.second or local.microsecond:
        return 'unknown', None
    return 'scheduled', local.strftime('%Y-%m-%dT%H')


def compact(event):
    if not isinstance(event, dict):
        raise ValueError('event object expected')
    # Emit only public operational fields. Never echo comment bodies or
    # unrestricted nested event content, including malformed JSON.
    out = {k: event[k][:256] for k in FIELDS if isinstance(event.get(k), str)}
    # Legacy lists contain evidence tags for the group, not necessarily one
    # per ID. Preserve them as reported; never infer alignment or a discharge.
    # Newer ledger entries use camelCase IDs with an explicitly keyed state map.
    def strings(vals):
        return isinstance(vals, list) and all(isinstance(v, str) and 0 < len(v) <= 256 for v in vals)

    if 'handoffIds' in event:
        if 'handoff_ids' in event or 'id' in event:
            raise ValueError('ambiguous event IDs')
        vals = event['handoffIds']
        states = event.get('states')
        if (not strings(vals) or not vals or len(vals) != len(set(vals)) or
                not isinstance(states, dict) or set(states) != set(vals) or
                not strings(list(states.values()))):
            raise ValueError('invalid keyed event states')
        out['handoff_ids'] = vals
        out['states_by_id'] = {key: states[key] for key in vals}
    else:
        for field in ('handoff_ids', 'states'):
            if field in event:
                vals = event[field]
                if not strings(vals) or (field == 'handoff_ids' and len(vals) != len(set(vals))):
                    raise ValueError('invalid event list')
                out[field] = vals
    for field in ('next_action', 'policy'):
        if isinstance(event.get(field), str):
            out[field] = event[field][:256]
    if isinstance(event.get('nextAction'), str):
        if 'next_action' in out and out['next_action'] != event['nextAction'][:256]:
            raise ValueError('ambiguous next action')
        out['next_action'] = event['nextAction'][:256]
    if not out:
        raise ValueError('event summary missing')
    return out


def normalize(comment):
    body = comment['body']
    kind, slot = classify(body)
    row = {'id': comment['id'], 'created': comment['created_at'],
           'updated': comment['updated_at'], 'kind': kind, 'slot': slot,
           'events': [], 'invalidEvents': 0}
    if type(row['id']) is not int or row['id'] <= 0:
        raise ValueError('invalid comment ID')
    timestamp(row['created'])
    timestamp(row['updated'])
    for raw in EVENT.findall(body):
        try:
            event = json.loads(raw)
            if isinstance(event, dict) and 'items' in event:
                if (not isinstance(event['items'], list) or not event['items'] or
                        any(k in event for k in ('id', 'handoff_ids', 'handoffIds', 'states'))):
                    raise ValueError('invalid batch')
                batch = [compact(item) for item in event['items']]
                ids = [item.get('id') for item in batch]
                if not all(isinstance(key, str) and key for key in ids) or len(ids) != len(set(ids)):
                    raise ValueError('invalid batch identity')
                summary = {k: event[k][:256] for k in ('mode', 'allocation')
                           if isinstance(event.get(k), str)}
                summary['items'] = batch
            else:
                summary = compact(event)
            row['events'].append(summary)
        except (ValueError, RecursionError):
            row['invalidEvents'] += 1
    return row


def summarize(rows, through, start=None):
    end = datetime.strptime(through, '%Y-%m-%dT%H') + timedelta(hours=1)
    begin = datetime.combine(date.fromisoformat(start), datetime.min.time()) if start else end - timedelta(days=7)
    if begin >= end:
        raise ValueError('start must be before the end of the requested hour')
    slots = {}
    current = begin
    while current < end:
        # Skip nonexistent spring hours. A repeated local hour has one ledger key.
        stamp = current.replace(tzinfo=CHICAGO).timestamp()
        if current.hour and datetime.fromtimestamp(stamp, CHICAGO).replace(tzinfo=None) == current:
            slots[current.strftime('%Y-%m-%dT%H')] = []
        current += timedelta(hours=1)
    manual, unknown, events, invalid = [], [], [], []
    for row in sorted(rows, key=lambda r: r['id']):
        cid = row['id']
        if row['kind'] == 'scheduled':
            if row['slot'] not in slots:
                continue
            slots[row['slot']].append(cid)
        else:
            # Creation time only filters unkeyed/manual comments for review.
            posted = timestamp(row['created']).astimezone(CHICAGO).replace(tzinfo=None)
            if not begin <= posted < end:
                continue
            (manual if row['kind'] == 'manual' else unknown).append(cid)
        if row['events']:
            events.append({'comment': cid, 'slot': row['slot'], 'events': row['events']})
        if row['invalidEvents']:
            invalid.append(cid)
    missing = [k for k, ids in slots.items() if not ids]
    return {'fromChicago': begin.isoformat(timespec='hours'), 'throughChicago': through,
            'expected': len(slots), 'recorded': len(slots)-len(missing),
            'missing': missing, 'duplicates': {k:v for k,v in slots.items() if len(v)>1},
            'commentsBySlot': {k:v for k,v in slots.items() if v},
            'manualComments': manual, 'unknownComments': unknown,
            'eventsForReview': events, 'invalidEventComments': invalid,
            'scope': 'Recorded keys only. Review evidence before counting work or releases.'}


def read_api(path, query):
    for attempt in range(2):
        try:
            url = ISSUE + path + '?' + urlencode({**query, 'fresh': time.time_ns()})
            request = Request(url, headers={'User-Agent':'trades-ledger-coverage',
                                             'Cache-Control':'no-cache'})
            with urlopen(request, timeout=30) as response:
                return json.load(response)
        except (URLError, TimeoutError, ConnectionError) as exc:
            if attempt or isinstance(exc, HTTPError) and exc.code < 500 and exc.code not in (408,429):
                raise
            print('Transient read failure', getattr(exc, 'code', type(exc).__name__),
                  'retrying once', file=sys.stderr)
            time.sleep(1)


class PageOverlap(ValueError):
    pass


def fetch(since, get):
    out = {}
    page = 1
    while True:
        query = {'page':page, 'per_page':100}
        if since:
            query['since'] = since
        comments = get('/comments', query)
        if not isinstance(comments, list):
            raise ValueError('expected REST comment page')
        for comment in comments:
            row = normalize(comment)
            if row['id'] in out:
                raise PageOverlap('overlapping REST pages, refresh required')
            out[row['id']] = row
        if len(comments) < 100:
            return out
        page += 1


def refresh(cache, full=False, get=read_api):
    cache = Path(cache).expanduser().resolve()
    if cache == ROOT or ROOT in cache.parents:
        raise ValueError('cache must be outside the repository')
    now = datetime.now(timezone.utc)
    cached, since = {}, None
    if cache.exists() and not full:
        try:
            state = json.loads(cache.read_text())
            age = now - timestamp(state['fullAt'])
            if state['version'] == VERSION and timedelta(0) <= age < timedelta(days=1):
                cached = {r['id']:r for r in state['rows']}
                watermark = max(timestamp(r['updated']) for r in cached.values()).astimezone(timezone.utc)
                since = (watermark-timedelta(minutes=5)).strftime('%Y-%m-%dT%H:%M:%SZ')
        except (ValueError, TypeError, KeyError, AttributeError):
            cached = {}
    for attempt in range(2):
        before = get('', {})
        try:
            rows = {**cached, **fetch(since, get)}
        except PageOverlap:
            if attempt:
                raise
            cached, since = {}, None
            continue
        after = get('', {})
        if (before['comments'] == after['comments'] == len(rows)
                and before['updated_at'] == after['updated_at']):
            break
        # Deletion, edit during pagination or stale/incomplete cache.
        cached, since = {}, None
    else:
        raise ValueError('issue changed during refresh or comment count mismatch')
    data = {'version':VERSION, 'rows':list(rows.values()),
            'fullAt':state['fullAt'] if since else now.isoformat()}
    cache.parent.mkdir(parents=True, exist_ok=True)
    with tempfile.NamedTemporaryFile('w', dir=cache.parent, delete=False) as temp:
        json.dump(data, temp)
    os.replace(temp.name, cache)
    return data['rows'], 'incremental' if since else 'full'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--through', required=True, help='inclusive Chicago YYYY-MM-DDTHH')
    parser.add_argument('--from-date', help='first Chicago date YYYY-MM-DD')
    parser.add_argument('--cache', default='~/.cache/trades-reference/issue-20-v1.json')
    source = parser.add_mutually_exclusive_group()
    source.add_argument('--full', action='store_true')
    source.add_argument('--snapshot', type=Path)
    args = parser.parse_args()
    if args.snapshot:
        data = json.loads(args.snapshot.read_text())
        comments = data['comments'] if isinstance(data,dict) else data
        rows = list(map(normalize,comments))
        expected = data['issue']['comments'] if isinstance(data,dict) else len(rows)
        if len(rows) != expected or len({r['id'] for r in rows}) != expected:
            raise ValueError('incomplete snapshot or duplicate comment IDs')
        method = 'snapshot'
    else:
        rows, method = refresh(args.cache,args.full)
    report = summarize(rows,args.through,args.from_date)
    print(json.dumps({'method':method,'totalComments':len(rows),**report},indent=2))


if __name__ == '__main__':
    main()
