#!/usr/bin/env python3
"""Make a campaign a client of its own (POST /brand/split). A dry run unless --confirm is given.

Hands Off Our Fuel was a campaign inside the MCA client. This moves it out: a new client with its own kit (the campaign's
wordmark becomes the client's logo), the campaign's projects with every mark address in them, and its memory (brand items,
taught rules, recipes, content sets, artworks). The first client's name, logo, voice, people and other campaigns stay behind;
a client-wide taught rule crosses only when it names the campaign or you name it. The first client then no longer lists the campaign.
Run it again later and it only sweeps across what was filed on the old campaign since.

  python3 tools/studio-split.py --from mca --campaign hoof --to hoof --key $AXIOM_KEY                 # what would move
  python3 tools/studio-split.py --from mca --campaign hoof --to hoof --key $AXIOM_KEY --confirm \\
      --reason "Heshan, 14 Dec 2026: Hands Off Our Fuel is its own client"                            # do it
  ... --project <id> [--project <id>]     also take these projects of the first client (ones filed without the campaign)
  ... --name "Hands Off Our Fuel"         the new client's name (default: the campaign's name without its bracket)
  ... --carry <rule id>                   copy this client-wide taught rule to the new client too (both hold it)
  ... --take <rule id>                    move this client-wide taught rule to the new client (the first client loses it)
  ... --keep <rule id>                    leave this rule with the first client even though it names the campaign
  ... --match "fuel tax credit"           a phrase that marks a client-wide rule as the campaign's (it then moves)

Taught rules: a campaign rule moves. A client-wide rule moves when it names the campaign and not the first client. Every
other client-wide rule stays with the first client unless you name it (tools/studio-teach.py --ns <from> --list shows the ids).

Needs a full key and worker build studio-p82 or later. The Den's desks and the Newsroom are not touched.
"""
import argparse, json, sys, urllib.request, urllib.error

DEFAULT_WORKER = 'https://newsaus.heshan-998.workers.dev'


def post(base, key, path, body):
    req = urllib.request.Request(base + path, data=json.dumps(body).encode(), method='POST', headers={'X-Axiom-Key': key, 'Content-Type': 'application/json', 'User-Agent': 'axiom-studio-split/1.0'})
    try:
        with urllib.request.urlopen(req, timeout=120) as r:
            return json.loads(r.read().decode() or '{}')
    except urllib.error.HTTPError as e:
        raw = e.read().decode(errors='replace')
        try:
            d = json.loads(raw or '{}')
        except Exception:
            d = {}
        raise SystemExit('POST %s -> HTTP %s %s' % (path, e.code, (d.get('error', '') + ' ' + d.get('detail', '')).strip() or raw[:160] or '(empty answer)'))


def lines(title, rows):
    if rows:
        print('\n' + title)
        for r in rows:
            print('  - ' + r)


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--from', dest='src', required=True); ap.add_argument('--campaign', required=True); ap.add_argument('--to', required=True)
    ap.add_argument('--name', default=''); ap.add_argument('--project', action='append', default=[]); ap.add_argument('--reason', default='')
    ap.add_argument('--carry', action='append', default=[]); ap.add_argument('--take', action='append', default=[]); ap.add_argument('--keep', action='append', default=[]); ap.add_argument('--match', action='append', default=[])
    ap.add_argument('--confirm', action='store_true'); ap.add_argument('--key', required=True); ap.add_argument('--worker', default=DEFAULT_WORKER); ap.add_argument('--json', action='store_true')
    a = ap.parse_args()
    if a.confirm and not a.reason.strip():
        raise SystemExit('--confirm needs --reason (who decided it), so the move carries its provenance.')
    body = {'from': a.src, 'campaign': a.campaign, 'to': a.to, 'confirm': bool(a.confirm), 'reason': a.reason}
    if a.name:
        body['name'] = a.name
    if a.project:
        body['projects'] = a.project
    for k in ('carry', 'take', 'keep', 'match'):
        if getattr(a, k):
            body[k] = getattr(a, k)
    d = post(a.worker.rstrip('/'), a.key, '/brand/split', body)
    if a.json:
        print(json.dumps(d, indent=2)); return
    if not d.get('written'):
        p = d.get('plan') or {}
        print('DRY RUN - nothing was changed.%s' % (' The client already exists: this would only sweep across what was filed since.' if d.get('already') else ''))
        print('%s (%s) would become its own client: %s (%s)' % (a.campaign, (p.get('from') or {}).get('name', a.src), (p.get('client') or {}).get('name'), (p.get('client') or {}).get('ns')))
        lines('Projects that move (%d):' % len(p.get('projects') or []), ['%s  %s%s' % (x['id'], x['title'], '  [named with --project]' if x.get('named') else '') for x in p.get('projects') or []])
        lines('Projects of %s whose title names it but are NOT on the campaign (add --project <id> to take one):' % (p.get('from') or {}).get('name', a.src), ['%s  %s' % (x['id'], x['title']) for x in p.get('maybe') or []])
        r = p.get('rules') or {}
        mk = p.get('marks') or {}
        if d.get('already'):   # the client exists: its mark is read from its own kit, not from the campaign the first client no longer holds
            print('\nMark files: copied only if one is missing; %s' % ('the client keeps its own logo' if mk.get('hasLogo') else 'the client has NO logo on file - add one in its brand kit'))
        else:
            print('\nMark files copied: %d%s' % (mk.get('files', 0), '; the wordmark becomes the client logo' if mk.get('becomesLogo') else '; NO wordmark on file - the new client would have no logo'))
        print('Memory that moves: %d facts, %d brand items, %d campaign rules, %d recipes, %d content sets, %d artworks' % (p.get('facts', 0), p.get('items', 0), r.get('moved', 0), p.get('recipes', 0), p.get('sets', 0), p.get('artworks', 0)))
        lines('Taught rules that MOVE to the new client (%d):' % r.get('moved', 0), ['%s [%s] %s  (%s)' % (x['id'], x['task'], x['rule'], x['why']) for x in r.get('moving') or []])
        lines('Client-wide rules CARRIED (both clients hold them) (%d):' % r.get('carried', 0), ['%s [%s] %s' % (x['id'], x['task'], x['rule']) for x in r.get('carrying') or []])
        lines('Client-wide rules that STAY with the first client (--carry <id> to copy one, --take <id> to move one):', ['%s [%s] %s' % (x['id'], x['task'], x['rule']) for x in r.get('staying') or []])
        lines('Carried into the new kit:', p.get('carried') or [])
        lines('Not carried:', p.get('notCarried') or [])
        lines('Words in the new kit that still name the first client (edit them in the brand kit afterwards):', p.get('review') or [])
        print('\nTo do it: the same command with --confirm --reason "..."')
        return
    m = d.get('moved') or {}
    print('%s is %s its own client (%s).' % ((d.get('client') or {}).get('name'), 'already' if d.get('already') else 'now', (d.get('client') or {}).get('ns')))
    print('Moved: %d projects (%d versions had a mark address moved, %d approvals kept, %d drafts), %d mark files copied' % (m.get('projects', 0), m.get('versions', 0), m.get('approvalsKept', 0), m.get('drafts', 0), m.get('files', 0)))
    print('Memory: %d brand items, %d campaign rules, %d client-wide rules carried, %d recipes, %d content sets, %d artworks' % (m.get('items', 0), m.get('rules', 0), m.get('carried', 0), m.get('recipes', 0), m.get('sets', 0), m.get('artworks', 0)))
    if m.get('logosReplaced'):
        print('NOTE: %d version(s) carried the first client\'s logo. It is now the new client\'s own mark, and their design approval has lapsed: look at them again.' % m['logosReplaced'])
    lines('Not carried:', d.get('notCarried') or [])
    lines('Words in the new kit that still name the first client (edit them in the brand kit):', d.get('review') or [])
    lines('Projects whose title names it but were not on the campaign (run again with --project <id> to take one):', ['%s  %s' % (x['id'], x['title']) for x in d.get('maybe') or []])


if __name__ == '__main__':
    main()
