/* The client's Google Sheet, as the Creative Studio writes it (build p82): tools/studio-sheet.gs, the Apps Script bound to a
 * client's spreadsheet, run here against a stand-in spreadsheet. The payloads are the worker's own shape
 * (tests/studio-clientnotify-worker.mjs holds the worker to it). No Google, no network.
 *   GS1 the first write makes the project's tab: the heading, the calendar's labels down column A from row 3, one column a piece
 *   GS2 a later write changes the same cells; what the team typed in Status and Link stays; a new piece takes the next column,
 *       never one the team filled by hand; a renamed tab is still the project's tab
 *   GS3 another project gets its own tab; two with one title do not collide
 *   GS4 a ping answers; a wrong key is refused once a key is set; a body that is not the Studio's writes nothing
 * Run: node tests/studio-sheet-script-test.mjs */
import fs from 'node:fs'; import vm from 'node:vm';
const SRC = fs.readFileSync(new URL('../tools/studio-sheet.gs', import.meta.url), 'utf8');
let pass = 0, fail = 0;
const t = async (name, fn) => { try { await fn(); pass++; console.log('  ok   ' + name); } catch (e) { fail++; console.log('  FAIL ' + name + '\n       ' + String((e && e.stack) || e).split('\n').slice(0, 3).join('\n       ')); } };
const eq = (a, b, m) => { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error((m || 'not equal') + ': ' + JSON.stringify(a) + ' !== ' + JSON.stringify(b)); };
const ok = (v, m) => { if (!v) throw new Error(m || 'expected true'); };

/* a stand-in spreadsheet: cells by "row,col"; formatting calls are accepted and forgotten */
function book() {
  const sheets = []; let nextId = 100; const props = { script: {}, doc: {} };
  const mkSheet = name => {
    const cells = new Map(); const sh = { name, id: nextId++, cells, widths: {}, rules: [] };
    const range = (r, c, nr = 1, nc = 1) => { const R = {
      setValue(v) { cells.set(r + ',' + c, v); return R; },
      getValues() { const out = []; for (let i = 0; i < nr; i++) { const row = []; for (let j = 0; j < nc; j++) row.push(cells.has((r + i) + ',' + (c + j)) ? cells.get((r + i) + ',' + (c + j)) : ''); out.push(row); } return out; } };
      return new Proxy(R, { get: (o, k) => (k in o ? o[k] : () => proxy) , set: () => true }); var proxy; };
    const api = { getSheetId: () => sh.id, getName: () => sh.name, setName(n) { sh.name = n; }, getRange(r, c, nr, nc) { const x = range(r, c, nr, nc); return wrap(x); },
      getLastRow: () => Math.max(0, ...Array.from(cells.keys()).map(k => +k.split(',')[0])), getLastColumn: () => Math.max(0, ...Array.from(cells.keys()).map(k => +k.split(',')[1])),
      setFrozenColumns() {}, setFrozenRows() {}, setColumnWidth(c, w) { sh.widths[c] = w; }, setConditionalFormatRules(r) { sh.rules = r; }, _: sh };
    sheets.push(api); return api;
  };
  // every formatting method on a range answers the range again, so chains like setValue().setFontWeight().setFontSize() run
  const wrap = R => { const p = new Proxy({}, { get: (o, k) => (k === 'getValues' ? () => R.getValues() : k === 'setValue' ? v => { R.setValue(v); return p; } : () => p) }); return p; };
  const builder = () => { const b = new Proxy({}, { get: (o, k) => (k === 'build' ? () => ({ rule: 1 }) : () => b) }); return b; };
  const ss = { getSheets: () => sheets.slice(), getSheetByName: n => sheets.find(s => s._.name === n) || null, insertSheet: n => mkSheet(n), getUrl: () => 'https://docs.google.com/spreadsheets/d/FAKE/edit' };
  const store = o => ({ getProperty: k => (k in o ? o[k] : null), setProperty(k, v) { o[k] = String(v); } });
  const ctx = vm.createContext({
    SpreadsheetApp: { getActiveSpreadsheet: () => ss, newConditionalFormatRule: builder },
    PropertiesService: { getScriptProperties: () => store(props.script), getDocumentProperties: () => store(props.doc) },
    LockService: { getScriptLock: () => ({ waitLock() {}, releaseLock() {} }) },
    ContentService: { MimeType: { JSON: 'json' }, createTextOutput: s => ({ text: s, setMimeType() { return this; } }) } });
  vm.runInContext(SRC, ctx);
  const post = body => JSON.parse(vm.runInContext('doPost', ctx)({ postData: { contents: JSON.stringify(body) } }).text);
  const at = (sh, r, c) => (sh._.cells.has(r + ',' + c) ? sh._.cells.get(r + ',' + c) : '');
  return { ss, sheets, props, post, at };
}
const LABELS = ['Creative', 'Status', 'Platform', 'Post Copy - Suggestion', 'Link:', 'Copy approved/Not approved - Client:', 'Suggested changes if not approved - Client:', 'Updated Copy - Curious Minds:', 'Content Link',
  'Updated copy approved/Not approved - Client:', 'Imagery - Curious Minds', 'Imagery approved/Not approved - Client:', 'Comments or Suggested changes if not approved - Client:', 'Studio reference'];
const piece = (id, title, over) => ({ id, cells: Object.assign({ 'Creative': title, 'Platform': 'Facebook 1:1', 'Post Copy - Suggestion': title + ' copy', 'Copy approved/Not approved - Client:': 'PENDING APPROVAL', 'Suggested changes if not approved - Client:': '',
  'Updated Copy - Curious Minds:': '', 'Content Link': 'https://example.test/#sp=p1', 'Updated copy approved/Not approved - Client:': '', 'Imagery - Curious Minds': 'Copy only: no imagery', 'Imagery approved/Not approved - Client:': '',
  'Comments or Suggested changes if not approved - Client:': '', 'Studio reference': id }, over || {}) });
const body = (pid, title, pieces, extra) => Object.assign({ v: 1, key: '', project: { id: pid, title }, tab: title, heading: 'Minerals Council of Australia_' + title, labels: LABELS, pieces }, extra || {});
const row = l => 3 + LABELS.indexOf(l);

console.log('studio-sheet-script-test (the Apps Script writes the calendar: a tab a project, a column a piece, the team\'s rows left alone)');
const B = book(); let tab = null;
await t('GS1: the first write makes the tab: heading, the labels down column A from row 3, one column a piece', async () => {
  const r = B.post(body('p1', 'Fuel tax review', [piece('a1', 'Myth post'), piece('a2', 'Jobs post')])); eq(r.ok, true, JSON.stringify(r)); eq(r.pieces, 2);
  eq(B.sheets.length, 1); tab = B.sheets[0]; eq(tab._.name, 'Fuel tax review'); ok(/#gid=100$/.test(r.url), r.url);
  eq(B.at(tab, 1, 1), 'Minerals Council of Australia_Fuel tax review');
  eq(LABELS.map((l, i) => B.at(tab, 3 + i, 1)), LABELS, 'the labels, in the calendar\'s order');
  eq([B.at(tab, row('Creative'), 2), B.at(tab, row('Creative'), 3)], ['Myth post', 'Jobs post']);
  eq(B.at(tab, row('Copy approved/Not approved - Client:'), 2), 'PENDING APPROVAL'); eq(B.at(tab, row('Studio reference'), 3), 'a2');
  eq([B.at(tab, row('Status'), 2), B.at(tab, row('Link:'), 2)], ['', ''], 'the team\'s rows are left empty');
});
await t('GS2: a later write changes the same cells; the team\'s Status and Link stay; a new piece takes the next free column; a renamed tab is still the tab', async () => {
  tab._.cells.set(row('Status') + ',2', 'LIVE'); tab._.cells.set(row('Link:') + ',2', 'https://client.example/petition');
  tab._.cells.set(row('Creative') + ',4', 'A column the team added by hand'); tab.setName('Fuel tax - renamed by Laura');
  const r = B.post(body('p1', 'Fuel tax review', [piece('a1', 'Myth post', { 'Copy approved/Not approved - Client:': 'NOT APPROVED', 'Suggested changes if not approved - Client:': 'Tania, 12 Dec (v1, change requested): softer', 'Status': 'OFF', 'Link:': 'x' }), piece('a2', 'Jobs post'), piece('a3', 'Royalties post')]));
  eq(r.ok, true, JSON.stringify(r)); eq(B.sheets.length, 1, 'no second tab');
  eq(B.at(tab, row('Copy approved/Not approved - Client:'), 2), 'NOT APPROVED'); ok(/softer/.test(B.at(tab, row('Suggested changes if not approved - Client:'), 2)));
  eq([B.at(tab, row('Status'), 2), B.at(tab, row('Link:'), 2)], ['LIVE', 'https://client.example/petition'], 'what the team typed stays, even when a write names those rows');
  eq(B.at(tab, row('Creative'), 4), 'A column the team added by hand', 'the team\'s own column is not taken');
  eq([B.at(tab, row('Creative'), 5), B.at(tab, row('Studio reference'), 5)], ['Royalties post', 'a3'], 'the new piece is in the next free column');
  eq(B.at(tab, row('Creative'), 3), 'Jobs post');
});
await t('GS3: another project gets its own tab; two with one title do not collide', async () => {
  eq(B.post(body('p2', 'Royalties', [piece('b1', 'One')])).ok, true); eq(B.post(body('p3', 'Royalties', [piece('c1', 'Two')])).ok, true);
  eq(B.sheets.map(s => s._.name), ['Fuel tax - renamed by Laura', 'Royalties', 'Royalties (2)']);
  eq(B.post(body('p2', 'Royalties', [piece('b1', 'One again')])).ok, true); eq(B.sheets.length, 3); eq(B.at(B.sheets[1], row('Creative'), 2), 'One again');
});
await t('GS4: a ping answers; a wrong key is refused once a key is set; a body that is not the Studio\'s writes nothing', async () => {
  const p = B.post({ v: 1, ping: true, key: '' }); eq([p.ok, p.url], [true, 'https://docs.google.com/spreadsheets/d/FAKE/edit']);
  eq(B.post({ hello: 1 }).ok, false); eq(B.sheets.length, 3);
  B.props.script.STUDIO_KEY = 'long-random';
  eq(B.post(body('p9', 'Locked out', [piece('z1', 'Z')])), { ok: false, error: 'wrong key' }); eq(B.sheets.length, 3, 'nothing was written');
  eq(B.post(body('p9', 'Let in', [piece('z1', 'Z')], { key: 'long-random' })).ok, true); eq(B.sheets.length, 4);
});
console.log('\n' + pass + ' passed, ' + fail + ' failed');
process.exit(fail ? 1 : 0);
