/* A shared fixture for the Creative Studio browser journeys: the worker module in this process (SQLite behind the
 * D1 API, stub KV and R2), stub Claude and Gemini that answer by what the prompt asks and can be switched to fail,
 * hang or be missing, a real photograph-sized gradient PNG (so the renderer has imagery worth measuring), the docs
 * served by Python, and a page opener that routes the page's worker calls into the module.
 * Everything here is MOCKED: no provider is reached and nothing is spent. A journey that passes here proves the
 * page and the worker agree; it does not prove what a live model would answer. */
import { spawn } from 'node:child_process';
import zlib from 'node:zlib';
import { chromium, firefox, webkit, DOCS } from './pw.mjs';
import net from 'node:net';
import { D1Lite } from './d1lite.mjs';
process.on('warning', () => {});
const WORKER = new URL('../axiomworkerv4.js', import.meta.url).href;
export const W = 'https://newsaus.heshan-998.workers.dev';

/* ------------------------------------------------------------ a real PNG: a dusk-sky gradient over a darker ground */
const CRC = (() => { const t = new Uint32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
const crc32 = buf => { let c = 0xffffffff; for (const b of buf) c = CRC[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type, data) { const len = Buffer.alloc(4); len.writeUInt32BE(data.length); const td = Buffer.concat([Buffer.from(type, 'ascii'), data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(td)); return Buffer.concat([len, td, crc]); }
export function pngGradient(w, h, top = [232, 138, 74], bottom = [28, 46, 58], flat) {
  const raw = Buffer.alloc((w * 3 + 1) * h);
  for (let y = 0; y < h; y++) {
    raw[y * (w * 3 + 1)] = 0; const t = h > 1 ? y / (h - 1) : 0; const hz = !flat && y > h * 0.62;
    for (let x = 0; x < w; x++) {
      const o = y * (w * 3 + 1) + 1 + x * 3; const k = hz ? 0.55 : 1;
      raw[o] = Math.round((top[0] + (bottom[0] - top[0]) * t) * k); raw[o + 1] = Math.round((top[1] + (bottom[1] - top[1]) * t) * k); raw[o + 2] = Math.round((top[2] + (bottom[2] - top[2]) * t) * k);
    }
  }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
/** a solid block of one colour: a mark whose every pixel is ink and reads as one tone (the gradient's darker lower band is not wanted on a mark) */
export const pngSolid = (w, h, rgb) => pngGradient(w, h, rgb, rgb, true);
/** width and height read from a PNG's header, and whether the signature is right */
export function pngSize(buf) { const b = Buffer.from(buf); const sig = b.slice(0, 8).equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10])); return { ok: sig && b.slice(12, 16).toString('ascii') === 'IHDR', w: b.readUInt32BE(16), h: b.readUInt32BE(20) }; }
/** the entries of a stored (uncompressed) zip as the renderer writes it: name and bytes */
export function unzipStored(buf) {
  const b = Buffer.from(buf); const out = []; let o = 0;
  while (o + 30 <= b.length && b.readUInt32LE(o) === 0x04034b50) {
    const method = b.readUInt16LE(o + 8); const size = b.readUInt32LE(o + 18); const nl = b.readUInt16LE(o + 26); const xl = b.readUInt16LE(o + 28);
    const name = b.slice(o + 30, o + 30 + nl).toString('utf8'); const start = o + 30 + nl + xl;
    out.push({ name, method, data: b.slice(start, start + size) }); o = start + size;
  }
  return out;
}
export const PHOTO = pngGradient(320, 320).toString('base64');
const LOGO = pngGradient(40, 16, [255, 255, 255], [240, 240, 240]).toString('base64');

import { RELEASE, answerFor } from './studio-answers.mjs';
export { RELEASE, answerFor };
/* ------------------------------------------------------------ a streamed answer (S22): the Messages API's event stream */
export function sseAnswer(text, totalMs, model, signal) {
  const enc = new TextEncoder(); const ev = (type, data) => enc.encode('event: ' + type + '\ndata: ' + JSON.stringify(Object.assign({ type }, data)) + '\n\n');
  const pieces = []; const n = 12; const step = Math.ceil(text.length / n); for (let i = 0; i < text.length; i += step) pieces.push(text.slice(i, i + step));
  const gap = Math.max(10, Math.round(totalMs / (pieces.length + 4))); let stopped = false;
  if (signal) signal.addEventListener('abort', () => { stopped = true; });
  return new Response(new ReadableStream({ async start(c) {
    const put = async (type, data, wait) => { if (stopped) return false; try { c.enqueue(ev(type, data)); } catch (e) { return false; } if (wait) await new Promise(r => setTimeout(r, gap)); return !stopped; };
    if (!(await put('message_start', { message: { id: 'msg_fx', type: 'message', role: 'assistant', model, content: [], usage: { input_tokens: 1200, output_tokens: 1 } } }, true))) return;
    await put('content_block_start', { index: 0, content_block: { type: 'thinking', thinking: '' } });
    for (let i = 0; i < 3; i++) if (!(await put('content_block_delta', { index: 0, delta: { type: 'thinking_delta', thinking: 'Reading the material against the client and its campaigns. ' } }, true))) return;
    await put('content_block_stop', { index: 0 }); await put('content_block_start', { index: 1, content_block: { type: 'text', text: '' } });
    for (const p of pieces) if (!(await put('content_block_delta', { index: 1, delta: { type: 'text_delta', text: p } }, true))) return;
    await put('content_block_stop', { index: 1 }); await put('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: 2400 } }); await put('message_stop', {});
    try { c.close(); } catch (e) {}
  }, cancel() { stopped = true; } }), { status: 200, headers: { 'Content-Type': 'text/event-stream; charset=utf-8' } });
}
/* ------------------------------------------------------------ the fixture */
/* S27: the Studio asks its own questions (AskDialog, .st-ask) where it used window.confirm and window.prompt. A harness's dialog
     listeners answer them as before: each question is handed to page.on('dialog') listeners as a dialog-shaped object (type,
     message, defaultValue, accept(text), dismiss()), and with no listener it is dismissed, as Playwright dismisses a browser
     dialog. The answer is given by pressing the dialog's own buttons (and typing the reason), so the page's path is the real one.
   A harness that opens its own pages (studio-browser, studio-review-browser) calls this for each. */
export async function studioAskBridge(page) {
  await page.exposeBinding('__fxStudioAsk', async (src, q) => new Promise(resolve => {
    let settled = false; const done = v => { if (!settled) { settled = true; if (process.env.FX_DEBUG) console.log('  [fx ask] ' + q.type + ' answered ' + JSON.stringify(v) + ': ' + String(q.message).split('\n')[0].slice(0, 80)); resolve(v); } };
    if (process.env.FX_DEBUG) console.log('  [fx ask] ' + q.type + ' asked; listeners ' + page.listenerCount('dialog') + ': ' + String(q.message).split('\n')[0].slice(0, 80));
    const d = { type: () => q.type, message: () => q.message, defaultValue: () => q.defaultValue || '', accept: async v => done({ ok: true, value: v == null ? null : String(v) }), dismiss: async () => done({ ok: false }), page: () => page, studio: true };
    if (page.listenerCount('dialog')) page.emit('dialog', d); else done({ ok: false });
  }));
  await page.addInitScript(() => {
    const seen = new WeakSet();
    const handle = async el => {
      if (seen.has(el)) return; seen.add(el);
      const type = el.getAttribute('data-kind') === 'prompt' ? 'prompt' : 'confirm';
      const message = [el.querySelector('.ov-title'), el.querySelector('.st-ask-text'), el.querySelector('.st-ask-cost')].map(x => (x ? x.textContent.trim() : '')).filter(Boolean).join('\n');
      const ta = el.querySelector('textarea');
      const r = await window.__fxStudioAsk({ type, message, defaultValue: ta ? ta.value : '' });
      if (!el.isConnected) return;
      if (r && r.ok) {
        if (ta) { const v = r.value != null && r.value !== '' ? r.value : (ta.value || 'a reason given by the test'); Object.getOwnPropertyDescriptor(HTMLTextAreaElement.prototype, 'value').set.call(ta, v); ta.dispatchEvent(new Event('input', { bubbles: true })); await new Promise(res => setTimeout(res, 40)); }
        const b = el.querySelector('.st-ask-ok'); if (b) b.click();
      } else { const c = el.querySelector('.st-ask-cancel'); if (c) c.click(); }
    };
    new MutationObserver(() => document.querySelectorAll('.st-ask').forEach(handle)).observe(document, { childList: true, subtree: true });
  });
}

export async function makeStudio(opts) {
  opts = opts || {};
  const PORT = opts.port || 8790;
  const kv = new Map(); const r2 = new Map();
  /* calls: what the stub providers were asked, by kind. providers: switch each one to 'ok', 'down' (a 503 from the
     provider), 'slow' (answers after slowMs) or 'missing' (the key removed from the worker's environment). */
  const calls = { gemini: 0, anthropic: 0, bySys: [] };
  const providers = { claude: 'ok', gemini: 'ok', slowMs: 1500 };
  const env = {
    MIND_DB: new D1Lite(),
    AXIOM_KV: { get: async k => (kv.has(k) ? kv.get(k) : null), put: async (k, v) => { kv.set(k, String(v)); }, delete: async k => { kv.delete(k); }, list: async ({ prefix }) => ({ keys: Array.from(kv.keys()).filter(k => k.startsWith(prefix || '')).map(name => ({ name })), list_complete: true }) },
    AI: { run: async (m, { text }) => ({ data: text.map(() => new Array(8).fill(0.1)) }) },
    MIND_VECTORS: { query: async () => ({ matches: [] }), insert: async () => ({}) },
    MIND_DOCS: { put: async (k, v, o) => { r2.set(k, { v: typeof v === 'string' ? v : Buffer.from(v instanceof ArrayBuffer ? new Uint8Array(v) : v), o }); }, get: async k => (r2.has(k) ? { body: r2.get(k).v, text: async () => String(r2.get(k).v), arrayBuffer: async () => { const x = r2.get(k).v; return typeof x === 'string' ? new TextEncoder().encode(x).buffer : x.buffer.slice(x.byteOffset, x.byteOffset + x.byteLength); }, httpMetadata: (r2.get(k).o || {}).httpMetadata } : null), delete: async k => { r2.delete(k); }, head: async k => (r2.has(k) ? { size: 1 } : null) },
    AXIOM_KEYS: JSON.stringify({ 'full-key': { n: 'Hesh', r: 'full' }, 'read-key': { n: 'Steve', r: 'read' } }),
    ANTHROPIC_API_KEY: 'test', GEMINI_KEY: 'g', STUDIO_INSPECT: opts.inspect === false ? '0' : undefined,
  };
  const keys = { claude: env.ANTHROPIC_API_KEY, gemini: env.GEMINI_KEY };
  const custom = []; const answerWith = (re, fn) => { custom.push({ re, fn }); };
  const setProvider = (name, state) => { providers[name] = state; if (name === 'claude') { if (state === 'missing') delete env.ANTHROPIC_API_KEY; else env.ANTHROPIC_API_KEY = keys.claude; } if (name === 'gemini') { if (state === 'missing') delete env.GEMINI_KEY; else env.GEMINI_KEY = keys.gemini; } };
  const realFetch = globalThis.fetch;
  globalThis.fetch = async (url, init) => {
    const u = String(url);
    if (u.indexOf('generativelanguage') >= 0) {
      if (/\/models\?/.test(u)) return new Response(JSON.stringify({ models: [{ name: 'models/gemini-3-pro-image' }] }), { status: 200 });
      calls.gemini++;
      // p89: a suite may have the provider refuse chosen requests (by their order), to prove one failure does not stop the others
      if (typeof providers.geminiFail === 'function' && providers.geminiFail(calls.gemini)) return new Response(JSON.stringify({ error: { code: 400, message: 'refused by the fixture' } }), { status: 400 });
      if (providers.gemini === 'down') return new Response(JSON.stringify({ error: { code: 503, message: 'The model is overloaded. Please try again later.' } }), { status: 503 });
      if (providers.gemini === 'slow') await new Promise(r => setTimeout(r, providers.slowMs));
      // p89: a suite may give each image request its own delay (by its order), to stagger when pictures finish
      if (typeof providers.geminiMs === 'function') await new Promise(r => setTimeout(r, providers.geminiMs(calls.gemini)));
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ inline_data: { mime_type: 'image/png', data: PHOTO } }] } }] }), { status: 200 });
    }
    if (u.indexOf('api.anthropic.com/v1/models') >= 0) return new Response(JSON.stringify({ data: [{ id: 'claude-opus-5-5' }, { id: 'claude-sonnet-5-5' }] }), { status: 200 });
    if (u.indexOf('api.anthropic.com/v1/messages') >= 0) {
      calls.anthropic++;
      const body = JSON.parse(init.body); const sys = String(body.system || ''); const c0 = body.messages[0].content; const user = typeof c0 === 'string' ? c0 : c0.filter(x => x.type === 'text').map(x => x.text).join('');
      calls.bySys.push(sys.slice(0, 80));
      if (providers.claude === 'down') return new Response(JSON.stringify({ type: 'error', error: { type: 'overloaded_error', message: 'Overloaded' } }), { status: 529 });
      if (providers.claude === 'slow') await new Promise(r => setTimeout(r, providers.slowMs));
      // S22: 'stream' answers a streamed request as the API does - server-sent events, reasoning first, then the answer in
      // pieces spread over streamMs - so the page can be watched while the model writes
      // a suite may answer a kind of call itself (opt-in, by its system prompt); every other call keeps the shared answers
      const own = custom.find(c => c.re.test(sys)); const answer = own ? own.fn(sys, user) : answerFor(sys, user);
      if (providers.claude === 'stream' && body.stream) return sseAnswer(JSON.stringify(answer), providers.streamMs || 8000, body.model, init && init.signal);
      // p89: fastRefuse answers a request that asks for fast output as the API does when its fast rate limit is reached
      if (providers.fastRefuse && body.speed === 'fast') return new Response(JSON.stringify({ type: 'error', error: { type: 'rate_limit_error', message: 'This request would exceed the rate limit for fast mode' } }), { status: 429 });
      // p89: claudeCut = n (or a function of the request) cuts answers off at the token limit, as the API does when max_tokens runs out
      if (typeof providers.claudeCut === 'function' ? providers.claudeCut(sys, body) : providers.claudeCut > 0) { if (typeof providers.claudeCut !== 'function') providers.claudeCut--; return new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(answer).slice(0, 12) }], stop_reason: 'max_tokens', model: body.model, usage: { input_tokens: 100, output_tokens: body.max_tokens } }), { status: 200 }); }
      return new Response(JSON.stringify({ content: [{ type: 'text', text: JSON.stringify(answer) }], stop_reason: 'end_turn', model: body.model }), { status: 200 });
    }
    if (u.startsWith('http://127.0.0.1')) return realFetch(url, init);
    return new Response('', { status: 404 });
  };
  const mod = await import(WORKER + '?fixture=' + Date.now()); const handler = mod.default; const ctx = { waitUntil() {} };
  async function api(method, path, body, key = 'full-key') {
    const r = new Request(W + path, { method, headers: Object.assign({ 'Content-Type': 'application/json' }, key ? { 'X-Axiom-Key': key } : {}), body: body ? JSON.stringify(body) : undefined });
    const res = await handler.fetch(r, env, ctx); const t = await res.text(); try { return Object.assign(JSON.parse(t), { _status: res.status }); } catch (e) { return { _status: res.status, _text: t }; }
  }
  // two clients with their own kits: MCA with the HOOF campaign and its logo, AEP with nothing in common
  await api('POST', '/brand/kit', { ns: 'mca', name: 'Minerals Council of Australia', palette: { primary: '#0E6A6E' }, rules: 'Label the answer Fact, never Busted.', campaigns: [{ id: 'hoof', name: 'Hands Off Our Fuel', signoff: 'Hands Off Our Fuel.' }], facts: [{ text: 'Mining directly employs more than 300,000 Australians', source: 'ABS', status: 'approved' }], banned: [{ term: 'subsidy', allowNegated: true, use: 'credit' }], logoB64: LOGO, logoMime: 'image/png' });
  await api('POST', '/brand/kit', { ns: 'aep', name: 'Australian Energy Producers', palette: { primary: '#2F7FD6' }, campaigns: [{ id: 'gas', name: 'Gas for the transition' }], facts: [{ text: 'Gas supplies a quarter of Australia\'s energy', source: 'DCCEEW', status: 'approved' }] });
  await api('GET', '/studio/status');

  // RC: a static server left running on this port (an interrupted run) would serve another tree's pages and the run would pass or
  // fail on the wrong page; the port must be free, or the harness stops and says so
  await new Promise((resolve, reject) => { const probe = net.createServer(); probe.once('error', e => reject(new Error('port ' + PORT + ' is already in use (' + e.code + '): a static server from an earlier run may still be serving another tree; stop it, or pick another port'))); probe.once('listening', () => probe.close(resolve)); probe.listen(PORT, '0.0.0.0'); });
  const server = spawn('python3', ['-m', 'http.server', String(PORT), '--directory', DOCS], { stdio: 'ignore' }); process.on('exit', () => { try { server.kill(); } catch (e) {} });   // a harness that stops early must not leave its server holding the port
  await new Promise(r => setTimeout(r, 900));
  // S23: another engine when asked (firefox, webkit); Chromium by default
  const engine = (opts && opts.browser === 'firefox') ? firefox : (opts && opts.browser === 'webkit') ? webkit : chromium;
  const browser = await engine.launch();
  /* hold: a path pattern whose requests wait until released, to make a request "still running" on purpose */
  const holds = []; const seen = []; const fails = [];
  async function open(o) {
    o = o || {};
    const ctxB = await browser.newContext(Object.assign({ viewport: o.viewport || { width: 1440, height: 900 }, acceptDownloads: true, reducedMotion: o.reducedMotion || 'no-preference' }, o.isMobile ? { isMobile: true } : {}, o.hasTouch ? { hasTouch: true } : {}));
    const page = await ctxB.newPage();
    page.errors = [];
    // S24: a harness's own guards attach here, before the page is loaded, so nothing it reports while loading is missed
    if (typeof o.onPage === 'function') await o.onPage(page);
    page.on('pageerror', e => { page.errors.push(String(e.message)); if (!o.quiet) console.log('  [pageerror] ' + String(e.stack || e.message).split('\n').slice(0, 3).join(' | ').slice(0, 400)); });
    if (!o.keepStorage) await page.addInitScript(({ W, role, store, key }) => { if (!sessionStorage.getItem('__fx')) { sessionStorage.setItem('__fx', '1'); Object.keys(localStorage).filter(k => k.indexOf('ax_studio') === 0).forEach(k => localStorage.removeItem(k)); Object.keys(store || {}).forEach(k => localStorage.setItem(k, store[k])); /* 23 November 2026: the wizard asks Express or Detailed first and remembers the last answer; the harnesses written for the seven steps start as a person who chose Detailed last time */ if (!localStorage.getItem('ax_studio_build')) localStorage.setItem('ax_studio_build', 'detailed'); } localStorage.setItem('axiom_worker_url', W); localStorage.setItem('axiom_access_key', key || (role === 'read' ? 'read-key' : 'full-key')); }, { W, role: o.role, store: o.store, key: o.key || '' });   // S29 (FS1): no role is injected; the page learns it from the worker, as in production
    await page.route(/^https:\/\/(?!127\.0\.0\.1)[^/]+\//, async route => {
      const rq = route.request(); const u = rq.url();
      if (!u.startsWith(W)) return route.abort();
      const path = u.slice(W.length); seen.push({ method: rq.method(), path, body: rq.postData() });
      for (const h of holds) if (h.re.test(path)) await h.wait;
      // a request made to fail on purpose (once): the page must cope and retry, never pretend it succeeded
      const fi = fails.findIndex(f => f.re.test(path)); if (fi >= 0) { const f = fails.splice(fi, 1)[0]; f.hit++;
        const run0 = async () => { const b0 = rq.postDataBuffer(); const r0 = await handler.fetch(new Request(u, { method: rq.method(), headers: rq.headers(), body: b0 && rq.method() !== 'GET' ? b0 : undefined }), env, ctx); return r0.text(); };
        // detach: the worker carries on with the request while the browser loses the connection (S22: a step dropped mid-call)
        if (f.detach) f.running = run0().then(t => { f.committed = t; }, () => {}); else if (f.after) f.committed = await run0();
        if (f.abort) return route.abort('connectionreset');
        return route.fulfill({ status: f.status || 500, headers: { 'content-type': 'application/json' }, body: JSON.stringify(f.body || { error: 'internal_error', detail: 'made to fail by the harness' }) }); }
      const headers = rq.headers(); const body = rq.postDataBuffer();
      const res = await handler.fetch(new Request(u, { method: rq.method(), headers, body: body && rq.method() !== 'GET' ? body : undefined }), env, ctx);
      const hh = {}; res.headers.forEach((v, k) => { hh[k] = v; });
      return route.fulfill({ status: res.status, headers: hh, body: Buffer.from(await res.arrayBuffer()) });
    });
    if (o.init) await page.addInitScript(o.init);   // S23: a script the page runs before its own (a stubbed browser API)
    await studioAskBridge(page);   // S27: the Studio's own questions reach this page's dialog listeners
    await page.goto('http://127.0.0.1:' + PORT + '/index.html', { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => typeof go === 'function' && window.AXUI && window.STRender && typeof studioInit === 'function');
    if (o.go !== false) { await page.evaluate(() => go('studio')); await page.waitForSelector('#studio-root .st-head'); }
    page.ctxB = ctxB; return page;
  }
  /* fail the next matching request; with {after:true} the worker handles it first (it commits) and the browser still sees the failure, as a timeout after the server wrote;
     {abort:true} drops the connection instead of answering, and {detach:true} lets the worker carry on with it in the background meanwhile */
  function failNext(re, status, body, o2) { const f = { re, status, body, hit: 0, after: !!(o2 && o2.after), abort: !!(o2 && o2.abort), detach: !!(o2 && o2.detach) }; fails.push(f); return f; }
  function hold(re) { let release; const wait = new Promise(r => { release = r; }); const h = { re, wait }; holds.push(h); return () => { release(); holds.splice(holds.indexOf(h), 1); }; }
  async function close() { await browser.close(); server.kill(); globalThis.fetch = realFetch; }
  return { env, handler, api, calls, providers, setProvider, answerWith, open, close, hold, failNext, seen, r2, kv, PORT };
}

/* ------------------------------------------------------------ a tiny test runner */
export function runner(title) {
  let pass = 0, fail = 0; const results = [];
  console.log(title);
  return {
    async t(name, fn) { const t0 = Date.now(); try { await fn(); pass++; results.push({ name, ok: true, ms: Date.now() - t0 }); console.log('  ok   ' + name); } catch (e) { fail++; results.push({ name, ok: false, err: String(e && e.message || e) }); console.log('  FAIL ' + name + '\n       ' + (e && e.stack || e).toString().split('\n').slice(0, 4).join('\n       ')); } },
    done() { console.log('\n' + pass + ' passed, ' + fail + ' failed'); return { pass, fail, results }; },
  };
}
export const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || 'expected') + ': ' + JSON.stringify(a) + ' !== ' + JSON.stringify(b)); };
export const ok = (v, m) => { if (!v) throw new Error(m || 'expected truthy'); };

/* ------------------------------------------------------------ S18: the Design workspace's places, by name
   The inspector has two modes (Properties, Creative Partner) and two controls (Checks, History); the words and the brand are
   tools in the dock (Text, Brand), as are Design, Images and Layers. place(page, name) opens the place an older harness called
   by its S17 name: Copy -> the Text tool, Quality -> Checks, Versions -> History, Art Director / Partner -> Creative Partner. */
const RT = '#studio-root ';
const PLACE = { copy: ['tool', 'Text'], text: ['tool', 'Text'], brand: ['tool', 'Brand'], design: ['tool', 'Design'], images: ['tool', 'Images'], layers: ['tool', 'Layers'],
  quality: ['tab', 'checks'], checks: ['tab', 'checks'], versions: ['tab', 'history'], history: ['tab', 'history'], properties: ['tab', 'properties'],
  'art director': ['tab', 'director'], partner: ['tab', 'director'], 'creative director': ['tab', 'director'], 'creative partner': ['tab', 'director'] };
export async function tool(page, name) {
  const b = page.locator(RT + '.st-dock-btn:has-text("' + name + '")').first();
  if ((await b.getAttribute('aria-pressed')) !== 'true') await b.click();
  await page.waitForSelector(RT + '.st-library[data-tool="' + name.toLowerCase() + '"]');
}
/* S24: the canvas has one tool row; aligning, spreading, ordering and grouping the selection live in its Arrange menu.
   arrange(page, 'Align left' | 'To front' | 'Group' | ...) opens the menu when it is closed and presses the button. */
export async function arrange(page, label) {
  if (!(await page.$(RT + '.st-le-arrange[open]'))) await page.click(RT + '.st-le-arrange > summary');
  await page.click(RT + '.st-le-arrpop button:has-text("' + label + '")');
}
export async function place(page, name) {
  const p = PLACE[String(name).toLowerCase()]; if (!p) throw new Error('no Studio place called ' + name);
  if (p[0] === 'tool') return tool(page, p[1]);
  const tab = await page.$(RT + '#st-tabbtn-' + p[1]);
  if (tab) { await tab.click(); await page.waitForSelector(RT + '#st-tabbtn-' + p[1] + '[aria-selected="true"]'); }
  // the S17 Art Director tab showed the thread: its S18 place is the Creative Partner's Conversation
  if (/^(art director|partner)$/i.test(name)) { const c = await page.$(RT + '.st-cd-tab:has-text("Conversation")'); if (c) await c.click(); await page.waitForSelector(RT + '.st-cd-conv'); const w = await page.$(RT + '.st-cd-convhead button:has-text("Whole project")'); if (w) await w.click(); }
}
