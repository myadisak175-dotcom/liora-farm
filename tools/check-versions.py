#!/usr/bin/env python3
"""check-versions.py — are the `?v=` numbers in every page's import map right? (since 3 Dec 2026)

    python3 tools/check-versions.py                  check this branch against origin/main
    python3 tools/check-versions.py --base REF       ... against another commit or branch
    python3 tools/check-versions.py --bump a.js b.js raise a.js and b.js in EVERY page that maps them, to one new version
    python3 tools/check-versions.py --bump a.js --to sky3   ... to that version
    python3 tools/check-versions.py --strict         a module a page loads but does not map is an error, not a warning

Why: every page loads the game's modules through its import map with `?v=N`, and a phone keeps a module it has seen
under the same `?v`. So when a module changes, its `?v` must change in every page that maps it, or her phone runs the old
one there. This is the rule in AGENTS.md (*How the game is put together*); this file checks it, and --bump does it.

What it checks (exit 1 if any ERROR):
  ERROR  a .js file changed on this branch (against the base, uncommitted changes too) whose `?v` was not changed in a
         page that maps it. Fix: --bump that file.
  ERROR  one file mapped with different `?v` in different pages: a page with the older one may run an old copy. Fix:
         --bump that file (every page gets the same new one).
  ERROR  an import map that is not valid JSON.
  WARN   a module a page loads (from its own module scripts, and from what they import, all the way down) that is not
         in its import map: it is fetched with no `?v` at all. Fix: add it to that page's map (`"./x.js": "./x.js?v=1"`).
         Many trial pages have these; the game's own page (index.html) and the caves' page (cave-room.html) have none.

Only `./name.js` imports written out in full are followed (`from './x.js'`, `import('./x.js')`, `import './x.js'`);
an import built from a string at run time is not seen.
"""
import argparse
import datetime
import glob
import json
import os
import re
import subprocess
import sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MAP_RE = re.compile(r'(<script type="importmap">\s*)(\{.*?\})(\s*</script>)', re.S)
IMP_RE = re.compile(r'''(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)['"](\./[^'"]+?\.js)['"]''')
MOD_SCRIPT_RE = re.compile(r'<script[^>]*type="module"[^>]*>(.*?)</script>', re.S)
MOD_SRC_RE = re.compile(r'<script[^>]*type="module"[^>]*src="(\./[^"?]+)')


def git(*a):
    return subprocess.run(['git', *a], cwd=ROOT, capture_output=True, text=True)


def read(path):
    with open(os.path.join(ROOT, path), encoding='utf-8') as f:
        return f.read()


def import_map(text):
    """{'./x.js': 'version', ...} of a page's text (None if it has no map); raises ValueError if its JSON is bad."""
    m = MAP_RE.search(text)
    if not m:
        return None
    imports = json.loads(m.group(2)).get('imports', {})
    out = {}
    for key, url in imports.items():
        if key.startswith('./') and key.endswith('.js'):
            out[key] = url.split('?v=', 1)[1] if '?v=' in url else ''
    return out


def pages():
    return sorted(os.path.basename(p) for p in glob.glob(os.path.join(ROOT, '*.html')))


def reached(page_text):
    """every local module a page loads, from its module scripts down through what they import"""
    body = MAP_RE.sub('', page_text)
    todo = set()
    for s in MOD_SCRIPT_RE.findall(body):
        todo |= set(IMP_RE.findall(s))
    todo |= set(MOD_SRC_RE.findall(body))
    seen = set()
    while todo:
        f = todo.pop()
        if f in seen:
            continue
        seen.add(f)
        p = os.path.join(ROOT, f[2:])
        if os.path.exists(p):
            with open(p, encoding='utf-8') as fh:
                todo |= set(IMP_RE.findall(fh.read()))
    return {f for f in seen if os.path.exists(os.path.join(ROOT, f[2:]))}


def changed_files(base):
    mb = git('merge-base', base, 'HEAD')
    if mb.returncode != 0:
        return None, None
    mb = mb.stdout.strip()
    names = set(git('diff', '--name-only', mb, 'HEAD').stdout.split())
    names |= set(git('diff', '--name-only', 'HEAD').stdout.split())          # uncommitted
    names |= set(git('ls-files', '--others', '--exclude-standard').stdout.split())
    return mb, sorted(n for n in names if n.endswith('.js') and '/' not in n)


def check(base, strict):
    errors, warns = [], []
    maps = {}
    for p in pages():
        try:
            m = import_map(read(p))
        except ValueError as e:
            errors.append(f'{p}: its import map is not valid JSON ({e})')
            continue
        if m is not None:
            maps[p] = m

    # 1. changed but not raised
    mb, changed = changed_files(base)
    if mb is None:
        warns.append(f'could not compare with {base} (fetch it: git fetch origin main); skipped the changed-files check')
    else:
        for f in changed:
            key = './' + f
            for p, m in maps.items():
                if key not in m:
                    continue
                old = git('show', f'{mb}:{p}')
                if old.returncode != 0:
                    continue                                    # a new page
                try:
                    om = import_map(old.stdout) or {}
                except ValueError:
                    continue
                if key in om and om[key] == m[key]:
                    errors.append(f'{f} changed, but {p} still maps it as ?v={m[key]}  (fix: --bump {f})')

    # 2. one file, different versions
    by_file = {}
    for p, m in maps.items():
        for key, v in m.items():
            by_file.setdefault(key, {})[p] = v
    for key, d in sorted(by_file.items()):
        if len(set(d.values())) > 1:
            parts = ', '.join(f'{p} {v}' for p, v in sorted(d.items()))
            errors.append(f'{key[2:]} has different ?v in different pages: {parts}  (fix: --bump {key[2:]})')

    # 3. loaded but not mapped
    for p, m in maps.items():
        missing = sorted(f for f in reached(read(p)) if f not in m)
        if missing:
            line = f'{p} loads {len(missing)} module(s) with no ?v: ' + ', '.join(f[2:] for f in missing)
            (errors if strict else warns).append(line)

    for w in warns:
        print('WARN ', w)
    for e in errors:
        print('ERROR', e)
    print(f'{len(maps)} pages, {len(by_file)} modules mapped' + (f', {len(changed)} .js file(s) changed since {base}' if mb else '')
          + f': {len(errors)} error(s), {len(warns)} warning(s)')
    return 1 if errors else 0


def bump(files, to):
    today = datetime.date.today().strftime('%y%m%d')
    total = 0
    for f in files:
        f = os.path.basename(f)
        key = './' + f
        holders = {}
        for p in pages():
            m = import_map(read(p)) or {}
            if key in m:
                holders[p] = m[key]
        if not holders:
            print(f'{f}: no page maps it (add it to the pages that load it: "{key}": "{key}?v=1")')
            continue
        vals = set(holders.values())
        if to:
            new = to
        elif all(v.isdigit() for v in vals):
            new = str(max(int(v) for v in vals) + 1)
        else:
            new = f'{holders.get("index.html") or max(vals, key=len)}u{today}'
            n = 2
            while new in vals:
                new = f'{new}{n}'
                n += 1
        for p, v in holders.items():
            t = read(p)
            pat = re.compile(r'("' + re.escape(key) + r'"\s*:\s*"' + re.escape(key) + r')\?v=[^"]*(")')
            t2, k = pat.subn(lambda mm: f'{mm.group(1)}?v={new}{mm.group(2)}', t, count=1)
            if k != 1:
                print(f'{p}: could not find {key} in its import map to change')
                continue
            with open(os.path.join(ROOT, p), 'w', encoding='utf-8') as fh:
                fh.write(t2)
            total += 1
        print(f'{f}: ?v={new} in {len(holders)} page(s) (was {", ".join(sorted(vals))})')
    return total


def main():
    ap = argparse.ArgumentParser(description=__doc__.split('\n')[0])
    ap.add_argument('--base', default='origin/main')
    ap.add_argument('--bump', nargs='+', metavar='FILE.js')
    ap.add_argument('--to', help='with --bump: the new version to give (else the next number, or a dated one)')
    ap.add_argument('--strict', action='store_true')
    a = ap.parse_args()
    if a.bump:
        bump(a.bump, a.to)
        return 0
    return check(a.base, a.strict)


if __name__ == '__main__':
    sys.exit(main())
