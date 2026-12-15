/* A Full AI piece is drawn as the picture that was painted (r60). Real Chromium, docs/studio-render.js, synthetic pictures;
 * no model, no network.
 *
 * The 15 December 2026 report: a Full AI, Express build piece showed its headline cut off at the top, a teal band across the
 * bottom, and no logo. The painted picture on file was whole and correct (2048 x 2048, words, footer band and logo all in
 * it). The plan it was briefed from had a photograph region over the top 84% of the tile and a white footer band below, and
 * the version kept that region as layout.image after the painting landed. The renderer fitted the whole painting into that
 * 84% box: 8% cut from the top and the bottom, and the last 16% of the tile left as the palette ground. The export, the
 * client's review page and the Creative Partner's review all read the picture itself, so only the Studio showed the fault.
 *
 *   F1 a painted piece fills the tile: its top and bottom edges are on the tile, and no ground shows beneath it
 *   F2 the plan's framing (a focus and zoom meant for a photograph) does not move or crop a painted piece
 *   F3 a painting of another shape than the tile is shown whole, never cropped
 *   F4 what is unchanged: an editable composition keeps its photograph in its region, and a Full AI plan that has not been
 *      painted yet is still drawn as the plan
 * Run: node --experimental-sqlite tests/studio-finished-draw-browser.mjs */
import fs from 'node:fs'; import path from 'node:path';
import { chromium, DOCS } from './pw.mjs';
process.on('warning', () => {});
let pass = 0, fail = 0; const ok = (v, m) => { if (v) { pass++; console.log('  ok   ' + m); } else { fail++; console.log('  FAIL ' + m); } };
const section = s => console.log('\n' + s);
const RENDERER = fs.readFileSync(path.join(DOCS, 'studio-render.js'), 'utf8');
const browser = await chromium.launch();
const ctx = await browser.newContext(); const page = await ctx.newPage();
const errors = []; page.on('pageerror', e => errors.push(e.message));
await page.route('**/*', async route => { const u = new URL(route.request().url()); if (u.host === 'studio.test' && u.pathname === '/') return route.fulfill({ contentType: 'text/html', body: '<!doctype html><html><head><meta charset="utf-8"></head><body></body></html>' }); return route.fulfill({ status: 404, body: '' }); });
await page.goto('http://studio.test/');
await page.addScriptTag({ content: RENDERER });
await page.addScriptTag({ content: `
  // a painting with a red strip along its top (the headline's place), a blue strip along its bottom (the footer and the
  // logo's place) and green between: which strips are on the tile says whether it was cropped
  const strips = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = '#00ff00'; x.fillRect(0, 0, w, h); x.fillStyle = '#ff0000'; x.fillRect(0, 0, w, h * 0.06); x.fillStyle = '#0000ff'; x.fillRect(0, h * 0.94, w, h * 0.06); return c.toDataURL('image/png'); };
  // a wide painting: red down its left edge, blue down its right
  const sides = (w, h) => { const c = document.createElement('canvas'); c.width = w; c.height = h; const x = c.getContext('2d'); x.fillStyle = '#00ff00'; x.fillRect(0, 0, w, h); x.fillStyle = '#ff0000'; x.fillRect(0, 0, w * 0.06, h); x.fillStyle = '#0000ff'; x.fillRect(w * 0.94, 0, w * 0.06, h); return c.toDataURL('image/png'); };
  window.__img = { square: strips(400, 400), wide: sides(800, 400) };
  window.__px = async (L, name, pts, W) => { const R = window.STRender; const im = name ? await R.loadImage(window.__img[name]) : null; const H = Math.round(W * L.stage.h / L.stage.w); const c = document.createElement('canvas'); c.width = W; c.height = H; R.draw(c.getContext('2d'), W, H, L, {}, im ? { bg: im } : {}); const x = c.getContext('2d'); return pts.map(p => Array.from(x.getImageData(Math.min(W - 1, Math.round(p[0] / 100 * W)), Math.min(H - 1, Math.round(p[1] / 100 * H)), 1, 1).data)); };
` });
const px = (L, name, pts) => page.evaluate(({ L, name, pts }) => window.__px(L, name, pts, 1000), { L, name, pts });
const is = (p, name) => { const [r, g, b] = p; return name === 'red' ? r > 200 && g < 60 && b < 60 : name === 'blue' ? b > 200 && r < 60 && g < 60 : name === 'green' ? g > 200 && r < 60 && b < 60 : name === 'teal' ? Math.abs(r - 0x0e) < 12 && Math.abs(g - 0x6a) < 12 && Math.abs(b - 0x6e) < 12 : false; };
const said = p => '[' + p.slice(0, 3).join(',') + ']';
// the layout of the piece in the report, as the version held it after the painting landed: the plan's photograph region over
// the top 84%, no live layers, every painted role named
const PAINTED = { v: 5, format: '1:1', stage: { w: 1080, h: 1080 }, approach: 'artwork', finished: true, layers: [], baked: ['headline', 'support', 'caption', 'logo'], image: { x: 0, y: 0, w: 100, h: 84 }, bg: null, palette: { primary: '#0E6A6E' }, regions: [{ id: 'r1', role: 'background', x: 0, y: 0, w: 100, h: 84 }] };

section('F1. a painted piece fills the tile');
{
  const [top, mid, low, foot, corner] = await px(PAINTED, 'square', [[50, 2], [50, 50], [50, 90], [50, 97], [98, 99]]);
  ok(is(top, 'red'), 'the top edge of the painting is on the tile, so a headline there is not cut off ' + said(top));
  ok(is(mid, 'green'), 'the middle is the painting ' + said(mid));
  ok(is(low, 'green') && !is(low, 'teal'), 'no band of ground lies across the bottom of the tile ' + said(low));
  ok(is(foot, 'blue'), 'the bottom edge of the painting is on the tile, so a footer and logo there are shown ' + said(foot));
  ok(is(corner, 'blue'), 'right into the corner ' + said(corner));
}

section('F2. a photograph\'s framing does not move a painted piece');
{
  const framed = Object.assign({}, PAINTED, { imageFocus: { x: 50, y: 0, zoom: 1.6 } });
  const [top, foot] = await px(framed, 'square', [[50, 2], [50, 97]]);
  ok(is(top, 'red') && is(foot, 'blue'), 'a focus and zoom left on the plan crop nothing: top ' + said(top) + ', bottom ' + said(foot));
  const boxless = Object.assign({}, PAINTED, { image: null, regions: [] });
  const [t2, f2] = await px(boxless, 'square', [[50, 2], [50, 97]]);
  ok(is(t2, 'red') && is(f2, 'blue'), 'and a painted piece with no region at all is drawn the same way');
}

section('F3. a painting of another shape than the tile is shown whole');
{
  const [left, right, above] = await px(PAINTED, 'wide', [[2, 50], [98, 50], [50, 5]]);
  ok(is(left, 'red') && is(right, 'blue'), 'both sides of a wide painting are on a square tile: nothing painted is cropped away (left ' + said(left) + ', right ' + said(right) + ')');
  ok(!is(above, 'green') && !is(above, 'red') && !is(above, 'blue'), 'the space it does not fill is plain ground, not a stretched picture ' + said(above));
}

section('F4. what is unchanged');
{
  // an editable composition: the photograph sits in its region and the ground shows below it, as designed
  const editable = { v: 5, format: '1:1', stage: { w: 1080, h: 1080 }, layers: [{ id: 's1', type: 'shape', role: 'device', shape: 'rect', x: 0, y: 84, w: 100, h: 16, fill: '#ffffff' }], image: { x: 0, y: 0, w: 100, h: 84 }, bg: null, palette: { primary: '#0E6A6E' }, regions: [{ id: 'r1', role: 'background', x: 0, y: 0, w: 100, h: 84 }] };
  const [top, band] = await px(editable, 'square', [[50, 2], [50, 92]]);
  ok(is(top, 'green'), 'an editable composition still fits its photograph to its region (the strip at the very top is cropped by the fit) ' + said(top));
  ok(band[0] > 240 && band[1] > 240 && band[2] > 240, 'and its own footer band is drawn over the ground beneath ' + said(band));
  // Full AI chosen, nothing painted yet: the plan (its live layers) is what there is to show
  const planned = Object.assign({}, editable, { approach: 'artwork', finished: true });
  const [ptop, pband] = await px(planned, 'square', [[50, 2], [50, 92]]);
  ok(is(ptop, 'green') && pband[0] > 240, 'a Full AI plan that has not been painted is still drawn as the plan, layers and all');
}

ok(!errors.length, 'no page error (' + errors.join(' | ') + ')');
await browser.close();
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
