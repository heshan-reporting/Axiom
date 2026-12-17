/* More designs (build p86): the template library grown from eight layouts to twenty, each in four colourways and two alignments,
 * and twelve visual approaches for Full AI where five were fixed. Providers MOCKED.
 *   DV1 twenty templates, each laid out for square, portrait, story and wide with the piece's own words and its mark
 *   DV2 every template in every colourway and alignment keeps its words readable on the ground under them (4.5:1, large type 3:1)
 *   DV3 applying one keeps the colourway and the alignment; an unknown one is refused, never quietly drawn as another
 *   DV4 a template invents nothing: no progress bar without a figure, no "Second point" standing in for words nobody wrote
 *   DV5 the library can be narrowed to a purpose, and says which templates are led by a photograph
 *   DV6 Full AI variations: chosen approaches are painted as chosen, and the next press brings approaches not seen yet
 * Run: node --experimental-sqlite tests/studio-designs-worker.mjs */
import { workerEnv, suite, eq, ok } from './worker-env.mjs';
import { pngB64 } from './png.mjs';
const T = suite('studio-designs-worker (more templates, colourways and approaches)');
const w = await workerEnv({ env: { STUDIO_INSPECT: '0', GEMINI_KEY: 'g', STUDIO_PERSON_DAILY_IMAGES: '0', STUDIO_PERSON_DAILY_CALLS: '0' } }); let shade = 1;
w.answer(/generativelanguage/, async u => /\/models\?/.test(u) ? new Response(JSON.stringify({ models: [{ name: 'models/gemini-3-pro-image' }] }), { status: 200 }) : new Response(JSON.stringify({ candidates: [{ finishReason: 'STOP', content: { role: 'model', parts: [{ inlineData: { mimeType: 'image/png', data: pngB64(16, 16, { fill: (shade++) % 250 }) } }] } }] }), { status: 200 }));
const F = (m, p, b) => w.call(m, p, b, 'full-key'); const db = w.env.MIND_DB.db; const M = w.mod.__test;
const LOGO = pngB64(64, 32, { fill: 0x22 });
await F('POST', '/brand/kit', { ns: 'mca', name: 'Minerals Council of Australia', palette: { primary: '#0E6A6E', secondary: '#F2A541', bg: '#F7F4EE', text: '#13232F' }, campaigns: [{ id: 'national', name: 'Australian mining', logoPolicy: 'logo' }], logoB64: LOGO, logoMime: 'image/png' });
const P = (await F('POST', '/studio/project', { ns: 'mca', campaign: 'national', title: 'T', brief: { objective: 'o' } })).body.id;
const COPY = { headline: 'Critical minerals start in regional Australia', support: 'The work begins in the Pilbara. It supports local suppliers. It trains the next generation.', cta: 'See where it starts' };
const BASE = { v: 4, stage: { w: 1080, h: 1080 }, bg: '#0E6A6E', layers: [{ id: 'headline', type: 'text', role: 'headline', x: 6, y: 10, w: 80, h: 20, size: 6, weight: 700, color: '#FFFFFF' }, { id: 'support', type: 'text', role: 'support', x: 6, y: 40, w: 80, h: 12, size: 3, color: '#FFFFFF' }] };
const piece = async (format, copy) => (await F('POST', '/studio/asset', { project: P, family: 'F', channel: 'instagram', format, title: 'Tile ' + format + Math.random(), mode: 'composition', copy: copy || COPY, layout: BASE })).body.asset;
const lib = async (a, q) => { const r = await F('GET', '/studio/templates?asset=' + a.id + (q || '')); eq(r.status, 200, JSON.stringify(r.body).slice(0, 300)); return r.body; };
const FORMATS = ['1:1', '4:5', '9:16', '16:9']; const SCHEMES = ['brand', 'light', 'accent', 'dark'];

await T.t('DV1 twenty templates laid out for every shape, with the piece\'s own words and its mark', async () => {
  for (const f of FORMATS) {
    const a = await piece(f); const d = await lib(a); eq(d.templates.length, 20, f); eq(new Set(d.templates.map(t => t.id)).size, 20);
    for (const t of d.templates) {
      const L = t.layout; const hl = L.layers.find(l => l.role === 'headline'); ok(hl, f + ' ' + t.id + ' has its headline'); eq(L.layers.filter(l => l.role === 'logo').length, 1, f + ' ' + t.id + ' carries the logo once');
      L.layers.filter(l => l.type === 'text').forEach(l => { ok(l.x >= 0 && l.y >= 0 && l.x + l.w <= 100.5 && l.y + (l.h || 0) <= 100.5, f + ' ' + t.id + ' ' + l.id + ' is inside the tile: ' + [l.x, l.y, l.w, l.h]); });
      const shapes = JSON.stringify(L.layers.map(l => [l.role, Math.round(l.x), Math.round(l.y), Math.round(l.w), Math.round(l.h || 0)])); t.sig = shapes;
    }
    eq(new Set(d.templates.map(t => t.sig)).size, 20, f + ': twenty different arrangements, not one drawn twice');
  }
});

await T.t('DV2 every colourway and alignment keeps its words readable', async () => {
  const bad = []; const a = await piece('4:5');
  for (const s of SCHEMES) for (const al of ['left', 'centre']) {
    const d = await lib(a, '&scheme=' + s + '&align=' + al);
    for (const t of d.templates) { const L = t.layout; const shapes = L.layers.filter(l => l.type === 'shape');
      for (const l of L.layers.filter(x => x.type === 'text' && x.text !== ' ')) { if (/^(qm|mark)$/.test(l.id)) continue; /* ornament, not words */ const disc = /^nl\d$/.test(l.id) ? shapes.find(x => x.id === 'n' + l.id.slice(2)) : t.id === 'picture_led' || ((t.id === 'quote' || t.id === 'carousel_opener') && shapes.some(x => x.id === 'shade')) ? shapes.find(x => x.id === 'shade') : null; const one = disc ? M.stRelLum(M.stHexRgb(disc.fill)) : 0; const g = disc ? { lo: one, hi: one } : M.stGroundAt(L.bg, shapes, l, null); if (!g) continue; const lum = M.stRelLum(M.stHexRgb(l.color)); const c = Math.min(M.stContrast(lum, g.lo), M.stContrast(lum, g.hi)); if (c < (l.size >= 4.5 ? 3 : 4.5)) bad.push([s, al, t.id, l.id, l.color, c.toFixed(2)].join(' ')); } }
  }
  eq(bad, [], 'unreadable');
});

await T.t('DV3 applying one keeps the colourway and the alignment; an unknown one is refused', async () => {
  const a = await piece('1:1'); const want = (await lib(a, '&scheme=light&align=centre')).templates.find(t => t.id === 'question').layout;
  const r = await F('POST', '/studio/template/apply', { asset: a.id, template: 'question', scheme: 'light', align: 'centre', base: a.current }); eq(r.status, 200, JSON.stringify(r.body).slice(0, 300));
  const a2 = r.body.assets.find(x => x.id === a.id); const v = a2.versions.find(x => x.id === a2.current); eq(v.layout.bg, want.bg, 'what was previewed is what landed'); eq(v.layout.layers.map(l => [l.id, l.color, l.align]), want.layers.map(l => [l.id, l.color, l.align])); ok(/Big question, light/i.test(v.note), v.note);
  eq((await F('POST', '/studio/template/apply', { asset: a.id, template: 'question', scheme: 'neon' })).body.error, 'unknown_scheme'); eq((await F('GET', '/studio/templates?asset=' + a.id + '&scheme=neon')).body.error, 'unknown_scheme');
});

await T.t('DV4 a template invents nothing', async () => {
  const one = await piece('1:1', { headline: 'Add your name', support: 'One sentence only.', cta: 'Sign' }); const d = await lib(one); const pet = d.templates.find(t => t.id === 'petition').layout;
  ok(!pet.layers.some(l => l.id === 'fill' || l.id === 'track'), 'no progress bar: nobody gave a count');
  for (const id of ['quote', 'carousel_opener']) ok(!d.templates.find(t => t.id === id).layout.layers.some(l => l.id === 'shade'), id + ': no veil over plain colour when there is no photograph');
  for (const t of d.templates) { const words = t.layout.layers.filter(l => l.type === 'text').map(l => l.text).join(' | '); ok(!/Second point|Third point|\bPoint\b/.test(words), t.id + ' fills in no words: ' + words); }
});

await T.t('DV5 the library narrows to a purpose and says which templates are led by a photograph', async () => {
  const a = await piece('1:1'); const d = await lib(a); const groups = Array.from(new Set(d.templates.map(t => t.group))); ok(groups.length >= 4 && groups.every(Boolean), 'purposes: ' + groups); eq(d.schemes.map(s => s.id), SCHEMES); eq(d.aligns.map(s => s.id), ['left', 'centre']);
  ok(d.templates.filter(t => t.photo).length >= 6, 'photograph-led'); const p = d.templates.find(t => t.id === 'split'); ok(p.photo && (p.layout.regions || []).some(r => r.role === 'background' && r.prompt), 'with no photograph on file it plans one to be made'); ok(/regional Australia/.test((p.layout.regions || [])[0].prompt), 'from the piece\'s own message');
  eq((await lib(a, '&q=news')).templates.map(t => t.id).indexOf('news_response') >= 0, true);
});

await T.t('DV6 Full AI variations: chosen approaches as chosen; the next press brings approaches not seen yet', async () => {
  const L = (await F('GET', '/studio/approaches')).body; ok(L.ok && L.approaches.length >= 12, 'twelve approaches'); ok(L.approaches.every(x => x.id && x.name && x.about), 'each named and described');
  const a = await piece('1:1'); const vid = 'vfin1'; const row = db.prepare('SELECT * FROM studio_versions WHERE id=?').get(a.current); const key = 'studio/x.png'; await w.env.MIND_DOCS.put(key, Buffer.from(pngB64(16, 16, { fill: 9 }), 'base64'), { httpMetadata: { contentType: 'image/png' } });
  db.prepare('INSERT INTO studio_versions(id,asset,project,parent,kind,note,copy,layout,image,mode,checks,context,restored_from,who,created) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').run(vid, a.id, P, row.id, 'render', 'painted', row.copy, JSON.stringify({ v: 5, format: '1:1', stage: { w: 1080, h: 1080 }, approach: 'artwork', finished: true, layers: [], baked: ['headline', 'logo'], regions: [{ id: 'bg', role: 'background', x: 0, y: 0, w: 100, h: 100, prompt: 'A road' }] }), JSON.stringify({ key, url: '/studio/file?key=' + key, size: '1K' }), 'finished', '[]', '{}', '', 'studio', Date.now()); db.prepare('UPDATE studio_assets SET current=? WHERE id=?').run(vid, a.id);
  const prompts = jobs => jobs.map(id => JSON.parse(db.prepare('SELECT input FROM studio_jobs WHERE id=?').get(id).input)); const idOf = i => i.variation.approach;
  const pick = [L.approaches[9].id, L.approaches[2].id]; const r1 = (await F('POST', '/studio/finished/regenerate', { asset: a.id, approaches: pick })).body; ok(r1.ok, JSON.stringify(r1)); eq(r1.jobs.length, 2, 'two chosen, two painted'); eq(prompts(r1.jobs).map(idOf), pick);
  eq((await F('POST', '/studio/finished/regenerate', { asset: a.id, approaches: ['nope'] })).body.error, 'unknown_approach');
  for (const id of r1.jobs) for (let i = 0; i < 4; i++) { const s = await F('POST', '/studio/job/step', { id }); if (/done|failed/.test(s.body.job.state)) break; }
  const r2 = (await F('POST', '/studio/finished/regenerate', { asset: a.id, variations: 5 })).body; const got = prompts(r2.jobs).map(idOf); eq(new Set(got).size, 5, 'five different'); ok(!got.some(x => pick.indexOf(x) >= 0), 'none of the two already painted: ' + got);
  const v = db.prepare("SELECT note, context FROM studio_versions WHERE asset=? AND note LIKE 'variation%' LIMIT 1").get(a.id); ok(v.note.indexOf(L.approaches.find(x => x.id === pick[0] || x.id === pick[1]).name) >= 0 || /, /.test(v.note), 'the version says which approach it is: ' + v.note); ok(JSON.parse(v.context).approach, v.context.slice(0, 300));
});
w.restore(); const done = T.done(); process.exit(done.fail ? 1 : 0);
