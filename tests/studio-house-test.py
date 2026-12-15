#!/usr/bin/env python3
"""tools/studio-house.py: flagging artwork already on file as house references. A preview unless --confirm; --match,
--campaign and --id select; --off takes the flag off; --list only reads; an id that is not on file writes nothing."""
import importlib.util, io, os, sys, contextlib

spec = importlib.util.spec_from_file_location('studio_house', os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'tools', 'studio-house.py'))
mod = importlib.util.module_from_spec(spec); spec.loader.exec_module(mod)

ARTS = [{'id': 'a1', 'title': 'Live Meta ad - jobs', 'description': 'a tile', 'meta': {'campaign': 'national'}},
        {'id': 'a2', 'title': 'Live Meta ad - royalties', 'description': 'a tile', 'meta': {'campaign': 'national', 'house': True}},
        {'id': 'a3', 'title': 'live meta ad - local', 'description': '[not yet described] live meta ad - local', 'meta': {'campaign': 'local'}},
        {'id': 'a4', 'title': 'Annual report cover', 'description': 'a cover', 'meta': {}}]
calls = []
def fake_call(base, key, method, path, body=None):
    calls.append((method, path, body))
    if method == 'GET': return {'ok': True, 'artworks': ARTS}
    return {'ok': True, 'changed': len(body['ids']), 'house': body['house'], 'warning': '1 of these is not described yet and will not be attached until it is' if 'a3' in body['ids'] and body['house'] else None}
mod.call = fake_call

passed = failed = 0
def t(name, cond, detail=''):
    global passed, failed
    if cond: passed += 1; print('  ok   ' + name)
    else: failed += 1; print('  FAIL ' + name + (' - ' + str(detail)[:300] if detail else ''))
def run(*argv):
    calls.clear(); out = io.StringIO(); code = None
    with contextlib.redirect_stdout(out):
        try: code = mod.main(['--ns', 'mca', '--key', 'k'] + list(argv))
        except SystemExit as e: code = str(e)
    return out.getvalue(), code, [c for c in calls if c[0] == 'POST']

print('studio-house-test')
text, code, posts = run('--match', 'Live Meta ad')
t('without --confirm it is a preview: the unflagged matches are listed and nothing is written', code == 0 and not posts and 'PREVIEW - nothing was written' in text and '2 of 3 matching' in text and 'a1' in text and 'a3' in text and 'Annual' not in text, text)
t('the preview says which artwork is not described, so will not be attached yet', 'NOT DESCRIBED' in text.split('a3')[1].split('\n')[0], text)
text, code, posts = run('--match', 'Live Meta ad', '--confirm')
t('--confirm flags the matches not yet flagged, in one request, and relays the worker\'s note', len(posts) == 1 and posts[0][1] == '/engine/artwork/house' and posts[0][2] == {'ns': 'mca', 'ids': ['a1', 'a3'], 'house': True} and '2 artworks flagged as house references' in text and 'note: 1 of these is not described' in text, (posts, text))
text, code, posts = run('--match', 'Live Meta ad', '--campaign', 'national', '--confirm')
t('--campaign narrows to one campaign', len(posts) == 1 and posts[0][2]['ids'] == ['a1'], posts)
text, code, posts = run('--id', 'a2', '--off', '--confirm')
t('--off takes the flag off the artwork named', len(posts) == 1 and posts[0][2] == {'ns': 'mca', 'ids': ['a2'], 'house': False} and 'no longer house references' in text, (posts, text))
text, code, posts = run('--id', 'a2', '--confirm')
t('an artwork already flagged is not written again', not posts and 'nothing was changed' in text, text)
text, code, posts = run('--id', 'a1', '--id', 'zz9', '--confirm')
t('an id that is not on file stops the run before anything is written', not posts and isinstance(code, str) and 'zz9' in code and 'Nothing was changed' in code, code)
text, code, posts = run('--list')
t('--list reads the house references and writes nothing', not posts and 'mca: 1 house reference (of 4 artworks listed' in text and 'a2' in text and 'a1' not in text, text)
text, code, posts = run('--confirm')
t('with no selection it refuses rather than flag everything', not posts and isinstance(code, str) and 'Say which artwork' in code, code)
text, code, posts = run('--match', 'nothing like this', '--confirm')
t('no match changes nothing and says so', not posts and 'No artwork of mca matches' in text, text)
print('\n%d passed, %d failed' % (passed, failed))
sys.exit(1 if failed else 0)
