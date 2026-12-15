#!/usr/bin/env python3
"""Flag artwork already in a client's memory as its house references (POST /engine/artwork/house). A preview unless
--confirm is given.

A house reference is a picture of the client's own published work. The Studio attaches up to two of them to any project
whose own references leave a picture slot free: the project's campaign's first, then the ones filed without a campaign,
never another campaign's, newest first. A project's own references always come first, and a brief that asks for a
"new AI concept" (or has look: new) gets none.

  python3 tools/studio-house.py --ns mca --list --key $AXIOM_KEY                       # the house references now (read-only)
  python3 tools/studio-house.py --ns mca --match "Live Meta ad" --key $AXIOM_KEY       # preview: what would be flagged
  ... --confirm                                                                         # flag them
  python3 tools/studio-house.py --ns mca --id amxabc123 --off --confirm --key $AXIOM_KEY   # take one flag off

--match selects by words in the title (case ignored); --campaign narrows to one campaign; --id names artworks one by one.
New images can be filed already flagged: tools/engine-ingest.py <folder> --ns <ns> --kinds artwork --house.
Needs a full key to write.
"""
import argparse, json, sys, urllib.request, urllib.error

DEFAULT_WORKER = 'https://newsaus.heshan-998.workers.dev'


def call(base, key, method, path, body=None):
    req = urllib.request.Request(base + path, data=json.dumps(body).encode() if body is not None else None, method=method, headers={'X-Axiom-Key': key, 'Content-Type': 'application/json', 'User-Agent': 'axiom-studio-house/1.0'})
    try:
        with urllib.request.urlopen(req, timeout=90) as r:
            return json.loads(r.read().decode() or '{}')
    except urllib.error.HTTPError as e:
        raw = e.read().decode(errors='replace')
        try:
            d = json.loads(raw or '{}')
        except Exception:
            d = {}
        raise SystemExit('%s %s -> HTTP %s %s' % (method, path, e.code, (d.get('error', '') + ' ' + d.get('detail', '')).strip() or raw[:160] or '(empty answer)'))


def line(a):
    m = a.get('meta') or {}
    return '  - %s [%s]%s %s' % (a.get('id'), m.get('campaign') or 'client-wide', '' if not str(a.get('description') or '').startswith('[not yet described]') else ' (NOT DESCRIBED: not attached until it is)', a.get('title'))


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--ns', required=True); ap.add_argument('--match', default='', help='words in the title'); ap.add_argument('--campaign', default=None, help="only this campaign's artwork ('' for client-wide)")
    ap.add_argument('--id', action='append', default=[], help='an artwork id (repeatable)'); ap.add_argument('--off', action='store_true', help='take the flag off instead of setting it')
    ap.add_argument('--confirm', action='store_true'); ap.add_argument('--list', action='store_true'); ap.add_argument('--key', required=True); ap.add_argument('--worker', default=DEFAULT_WORKER)
    a = ap.parse_args(argv); base = a.worker.rstrip('/')
    arts = call(base, a.key, 'GET', '/engine/artworks?ns=%s&limit=200' % a.ns).get('artworks') or []
    held = [x for x in arts if (x.get('meta') or {}).get('house') is True]
    if a.list:
        print('%s: %d house reference%s (of %d artworks listed, newest first)' % (a.ns, len(held), '' if len(held) == 1 else 's', len(arts)))
        for x in held:
            print(line(x))
        return 0
    if not a.match.strip() and not a.id and a.campaign is None:
        raise SystemExit('Say which artwork: --match "words in the title", --campaign <id>, or --id <artwork id> (or --list to read the house references now).')
    want = set(a.id); words = a.match.strip().lower()
    pick = [x for x in arts if (not want or x.get('id') in want) and (not words or words in str(x.get('title') or '').lower()) and (a.campaign is None or ((x.get('meta') or {}).get('campaign') or '') == a.campaign)]
    missing = sorted(want - set(x.get('id') for x in pick))
    if missing:
        raise SystemExit('Not among the %d artworks listed for %s (newest first): %s. Nothing was changed.' % (len(arts), a.ns, ', '.join(missing)))
    todo = [x for x in pick if ((x.get('meta') or {}).get('house') is True) == a.off]
    verb = 'take the house flag off' if a.off else 'flag as a house reference'
    if not pick:
        print('No artwork of %s matches; nothing was changed.' % a.ns); return 0
    if not todo:
        print('All %d matching artwork%s of %s %s already; nothing was changed.' % (len(pick), '' if len(pick) == 1 else 's', a.ns, 'are unflagged' if a.off else 'are house references')); return 0
    if not a.confirm:
        print('PREVIEW - nothing was written. Would %s (%d of %d matching):' % (verb, len(todo), len(pick)))
        for x in todo:
            print(line(x))
        print('To write it: the same command with --confirm'); return 0
    changed = 0
    for i in range(0, len(todo), 60):
        d = call(base, a.key, 'POST', '/engine/artwork/house', {'ns': a.ns, 'ids': [x.get('id') for x in todo[i:i + 60]], 'house': not a.off})
        if d.get('error'):
            raise SystemExit('%s %s' % (d.get('error'), d.get('detail', '')))
        changed += d.get('changed', 0)
        if d.get('warning'):
            print('  note: ' + d['warning'])
    print('%s: %d artwork%s %s.' % (a.ns, changed, '' if changed == 1 else 's', 'no longer house references' if a.off else 'flagged as house references'))
    for x in todo:
        print(line(x))
    return 0


if __name__ == '__main__':
    sys.exit(main())
