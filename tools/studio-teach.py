#!/usr/bin/env python3
"""Teach a client's memory one standing rule (POST /brand/teach, kind rule). A preview unless --confirm is given.

A rule taught here is a learned correction: it is put into the planner's context and into every image prompt the Studio
sends for that client (task tiles or any), and into the copy prompts (task copy or any). It outranks taste and any
generic guideline. With --campaign it binds that campaign only.

  python3 tools/studio-teach.py --ns mca --task any --key $AXIOM_KEY \\
      --rule "Imagery: never show or suggest wind turbines or wind farms in any image, photograph, illustration, background or visual direction. Writing about wind energy in copy is not affected."
  ... --confirm --reason "Heshan, 14 Dec 2026"        # write it
  python3 tools/studio-teach.py --ns mca --list --key $AXIOM_KEY     # the rules in force (read-only)

Task: tiles (pictures and tiles), copy (words), any (both). Needs a full key to write.
"""
import argparse, json, sys, urllib.request, urllib.error

DEFAULT_WORKER = 'https://newsaus.heshan-998.workers.dev'


def call(base, key, method, path, body=None):
    req = urllib.request.Request(base + path, data=json.dumps(body).encode() if body is not None else None, method=method, headers={'X-Axiom-Key': key, 'Content-Type': 'application/json', 'User-Agent': 'axiom-studio-teach/1.0'})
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


def main():
    ap = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    ap.add_argument('--ns', required=True); ap.add_argument('--rule', default=''); ap.add_argument('--task', default='tiles', choices=['tiles', 'copy', 'any']); ap.add_argument('--campaign', default='')
    ap.add_argument('--reason', default=''); ap.add_argument('--confirm', action='store_true'); ap.add_argument('--list', action='store_true'); ap.add_argument('--key', required=True); ap.add_argument('--worker', default=DEFAULT_WORKER)
    a = ap.parse_args(); base = a.worker.rstrip('/')
    held = [f for f in (call(base, a.key, 'GET', '/engine/fixes?ns=' + a.ns).get('fixes') or []) if f.get('ns') == a.ns and f.get('active')]
    if a.list:
        print('%s: %d rule%s in force' % (a.ns, len(held), '' if len(held) == 1 else 's'))
        for f in held:
            print('  - %s [%s%s] %s' % (f.get('id'), f.get('task'), ', ' + f['source'].rsplit(':campaign:', 1)[1] if ':campaign:' in (f.get('source') or '') else '', f.get('rule')))
        return
    rule = a.rule.strip()
    if not rule:
        raise SystemExit('Give the rule with --rule, in the words the models should follow (or --list to read the rules in force).')
    if any((f.get('rule') or '').strip().lower() == rule.lower() for f in held):
        print('Already held for %s: nothing was changed.\n  - %s' % (a.ns, rule)); return
    if a.confirm and not a.reason.strip():
        raise SystemExit('--confirm needs --reason (who confirmed it), so the rule carries its provenance.')
    body = {'ns': a.ns, 'kind': 'rule', 'proposal': {'rule': rule, 'task': a.task}, 'confirm': bool(a.confirm), 'reason': a.reason}
    if a.campaign:
        body['campaign'] = a.campaign
    d = call(base, a.key, 'POST', '/brand/teach', body)
    if d.get('error'):
        raise SystemExit('%s %s' % (d.get('error'), d.get('detail', '')))
    if not d.get('written'):
        fx = (d.get('preview') or {}).get('fix') or {}
        print('PREVIEW - nothing was written.\n  rule:  %s\n  task:  %s\n  scope: %s\nTo write it: the same command with --confirm --reason "..."' % (fx.get('rule'), fx.get('task'), fx.get('scope'))); return
    fx = d.get('fix') or {}
    print('Taught %s (%s, task %s%s):\n  - %s' % (a.ns, fx.get('id'), fx.get('task'), ', campaign ' + fx['campaign'] if fx.get('campaign') else ', the whole client', fx.get('rule')))


if __name__ == '__main__':
    main()
