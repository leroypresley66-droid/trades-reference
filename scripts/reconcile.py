"""Prepare an append-only register proposal from PRs or pinned research commits.

Use {id, head, pr} or {id, head, parent, blob} per item. Staged commits
require a single parent on main. This read-only tool grants no release clearance.
"""
import argparse
from concurrent.futures import ThreadPoolExecutor
from decimal import Decimal
import hashlib
import json
import os
from pathlib import Path
import re
import subprocess
import sys
import tempfile
from urllib.error import HTTPError, URLError
from urllib.request import urlopen

REPO = 'leroypresley66-droid/trades-reference'
API = f'https://api.github.com/repos/{REPO}/'
RAW = f'https://raw.githubusercontent.com/{REPO}/'
DOMAINS = ('codes', 'fabrication', 'procedures', 'settings')
SPACE = re.compile(r'\s*')


def require(ok, message):
    if not ok:
        raise ValueError(message)


def unique(pairs):
    obj = dict(pairs)
    require(len(obj) == len(pairs), 'duplicate JSON key')
    return obj


def invalid(value):
    raise ValueError(f'invalid JSON constant {value}')


# Compare numbers exactly across decimal/exponent spelling and distinguish true from 1.
decoder = json.JSONDecoder(object_pairs_hook=unique, parse_constant=invalid,
                           parse_float=lambda s: (Decimal(s),), parse_int=lambda s: (Decimal(s),))


def register(text, domain):
    doc = decoder.decode(text)
    require(doc['domain'] == domain and doc['schemaVersion'] == (1,), 'wrong register')
    records = doc.pop('records')
    require(isinstance(records, list) and isinstance(doc['backlog'], list), 'bad register')
    ids = [r['id'] for r in records]
    require(len(set(ids)) == len(ids), 'duplicate stable ID')
    # Locate the top-level array without re-encoding any source data.
    matches = list(re.finditer(r'"records"\s*:\s*\[', text))
    require(len(matches) == 1, 'ambiguous records array')
    start = matches[0].end() - 1
    array, end = decoder.raw_decode(text, start)
    require(array == records, 'records array mismatch')
    return doc, records, start + 1, end - 1


def combine(domain, current, incoming):
    require(incoming, 'empty batch')
    _, records, _, end = register(current, domain)
    seen = {r['id'] for r in records}
    snippets = []
    for expected, before, after in incoming:
        old, prior, _, _ = register(before, domain)
        new, rows, left, right = register(after, domain)
        require(old == new and len(rows) == len(prior) + 1 and rows[:-1] == prior,
                f'{expected} requires manual review of edits, deletions or stacked changes')
        require(rows[-1]['id'] == expected and expected not in seen,
                f'{expected} unexpected or already present')
        seen.add(expected)
        # Decode to the last record boundary. Slice the original number and string literals.
        pos = left
        for _ in prior:
            _, stop = decoder.raw_decode(after, SPACE.match(after, pos).end())
            pos = after.index(',', stop, right) + 1
        snippets.append(after[pos:right].strip())
    prefix = current[:end].rstrip()
    return prefix + (',' if records else '') + '\n    ' + ',\n    '.join(snippets) + current[len(prefix):]


def sha(value):
    require(isinstance(value, str) and re.fullmatch('[0-9a-f]{40}', value), 'need full SHA')
    return value


def blob(data):
    return hashlib.sha1(f'blob {len(data)}\0'.encode() + data).hexdigest()


def get(path, raw=False):
    url = (RAW if raw else API) + path
    for attempt in (1, 2):
        try:
            with urlopen(url, timeout=30) as response:
                data = response.read()
            return data if raw else json.loads(data)
        except (URLError, TimeoutError) as error:
            print(url, attempt, error, file=sys.stderr)
            if attempt == 2 or isinstance(error, HTTPError) and error.code < 500:
                raise


def check_refs(plan):
    main = get('branches/main')['commit']
    require(main['sha'] == sha(plan['main']), 'main moved')
    tree = subprocess.check_output(['git', 'rev-parse', 'HEAD^{tree}'], text=True).strip()
    require(tree == main['commit']['tree']['sha'], 'local HEAD tree differs from main')
    counts = {}
    for item in plan['items']:
        if 'pr' not in item:
            # Staged commits are immutable. Their ancestry and content are
            # verified below. The checkout and main still need a final refresh.
            continue
        n = item['pr']
        require(type(n) is int and n > 0, 'invalid PR')
        pr = get(f'pulls/{n}')
        require(pr['state'] == 'open' and not pr['draft'] and pr['base']['ref'] == 'main'
                and pr['head']['sha'] == sha(item['head']),
                f'#{n} changed, closed or draft')
        counts[n] = pr['changed_files']
    return counts


def only_change(files, path):
    require(len(files) == 1 and files[0]['filename'] == path and files[0]['status'] == 'modified',
            'unexpected diff')
    return sha(files[0]['sha'])


def candidate(main, path, item):
    head = sha(item['head'])
    diff = get(f'compare/{main}...{head}')
    base = sha(diff['merge_base_commit']['sha'])
    actual = only_change(diff['files'], path)
    if 'pr' not in item:
        parent = sha(item['parent'])
        require(base == parent and diff['ahead_by'] == 1,
                'staged parent is not the merge base or work is stacked')
        commit = get(f'commits/{head}')
        require(commit['sha'] == head and [p['sha'] for p in commit['parents']] == [parent],
                'wrong staged commit or parent')
        # For a single-parent commit this is the original parent-to-head delta.
        require(only_change(commit['files'], path) == actual == sha(item['blob']),
                'staged blob mismatch')
    old, new = (get(f'{ref}/{path}', raw=True) for ref in (base, head))
    require(blob(new) == actual, 'head blob mismatch')
    info = dict(item, mergeBase=base, baseBlob=blob(old), headBlob=blob(new),
                commitsAhead=diff['ahead_by'])
    return info, (item['id'], old.decode(), new.decode())


def check_staged_base(domain, current, before):
    # Other new records on main are fine. Edits to the source context,
    # removals and backlog changes need an explicit dependency review.
    metadata, rows, _, _ = register(current, domain)
    prior, old, _, _ = register(before, domain)
    require(metadata == prior and rows[:len(old)] == old,
            'staged register context changed on main; reconcile manually')


def prepare(plan, export=None):
    domain, items = plan['domain'], plan['items']
    require(domain in DOMAINS and items and plan['question'].strip(), 'name one field question')
    prs = [i['pr'] for i in items if 'pr' in i]
    require(len(set(prs)) == len(prs), 'duplicate PR')
    require(len({sha(i['head']) for i in items}) == len(items), 'duplicate head')
    require(len({i['id'] for i in items}) == len(items), 'duplicate stable ID')
    for item in items:
        require(isinstance(item['id'], str) and item['id'].strip(), 'invalid stable ID')
        if 'pr' not in item:
            sha(item.get('parent'))
            sha(item.get('blob'))
        else:
            require('parent' not in item and 'blob' not in item, 'ambiguous PR and staged input')
    if export:
        for item in items:
            review = item.get('review', {})
            require(review.get('question') == plan['question'] and review.get('approved') is True
                    and all(review.get(k, '').strip() for k in
                            ('source', 'applicability', 'check', 'dependencies')),
                    f"{item['id']} missing review or different objective")
    path = f'knowledge/{domain}.json'
    counts = check_refs(plan)
    with ThreadPoolExecutor(max_workers=4) as pool:
        results = list(pool.map(lambda i: candidate(plan['main'], path, i), items))
    for info, _ in results:
        if 'pr' not in info:
            info['intake'] = 'staged'
            continue
        # Older PRs can list files already merged into main. Never copy their whole trees.
        info['prFileCount'] = counts[info['pr']]
        if info['prFileCount'] != 1 or info['commitsAhead'] != 1:
            print(f"#{info['pr']} inspect ancestry and reconcile inherited work", file=sys.stderr)
    with tempfile.TemporaryDirectory() as tmp:
        root = Path(tmp) / 'candidate'
        subprocess.run(['git', 'clone', '--quiet', '--no-hardlinks', '.', str(root)], check=True)
        require(subprocess.check_output(['git', 'rev-parse', 'HEAD'], cwd=root)
                == subprocess.check_output(['git', 'rev-parse', 'HEAD']), 'checkout moved')
        source = (root / path).read_bytes()
        for info, (_, before, _) in results:
            if 'pr' not in info:
                check_staged_base(domain, source.decode(), before)
        merged = combine(domain, source.decode(), [pair for _, pair in results]).encode()
        (root / path).write_bytes(merged)
        subprocess.run(['node', 'scripts/validate-reference.cjs'], cwd=root, check=True,
                       env=dict(os.environ, REFERENCE_BASE='HEAD'), stdout=sys.stderr)
    report = dict(plan, items=[info for info, _ in results], path=path,
                  mainBlob=blob(source), proposedBlob=blob(merged), exported=bool(export),
                  releaseCleared=False)
    require(check_refs(plan) == counts, 'PR metadata changed during validation')
    if export:
        export.mkdir(exist_ok=False)
        (export / Path(path).name).write_bytes(merged)
        (export / 'review.json').write_text(json.dumps(report, indent=2) + '\n')
    return report


if __name__ == '__main__':
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument('plan', type=Path)
    cli.add_argument('--export', type=Path, help='new directory for a reviewed proposal')
    args = cli.parse_args()
    try:
        request = json.loads(args.plan.read_text(), object_pairs_hook=unique, parse_constant=invalid)
        print(json.dumps(prepare(request, args.export), indent=2))
    except (ValueError, KeyError, TypeError, AttributeError, OSError, subprocess.CalledProcessError) as exc:
        sys.exit(f'HOLD: {exc}')
