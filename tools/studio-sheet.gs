/* Creative Studio -> Google Sheet (build studio-p82). Google Apps Script, bound to ONE client's spreadsheet.
 *
 * The Studio posts a project here whenever a piece is shared with the client or the client replies on a review link. Each
 * project gets its own tab, laid out as the agency's content calendar: the labels down column A, one column a piece.
 * The Studio owns the cells it sends. "Status" and "Link:" are the team's rows: this script never writes them, so what
 * the team types there stays. A piece keeps its column (found by the "Studio reference" row), and a project keeps its tab
 * even when the tab is renamed.
 *
 * SET UP (once per client, about three minutes):
 *   1. Make a new Google Sheet for the client, for example "MCA - Creative Studio review".
 *   2. In it: Extensions > Apps Script. Delete what is there, paste this whole file, Save.
 *   3. Deploy > New deployment > type "Web app". Execute as: Me. Who has access: Anyone. Deploy, and authorise it.
 *   4. Copy the web app address (it ends /exec). In the Creative Studio open a project of that client, go to Client review,
 *      open Connections, paste it under Google Sheet, Save, then Send a test.
 *   Optional lock: Project Settings > Script properties > add STUDIO_KEY with a long random value, and give the worker the
 *   same value as the secret STUDIO_SHEET_KEY. Without it, the address itself is the only key: keep it private.
 *   After editing this script: Deploy > Manage deployments > edit > Version: New version, so the same address serves it.
 *
 * tests/studio-sheet-script-test.mjs runs this file against a stand-in spreadsheet. */
var TOP = 3;   // the labels start on row 3; row 1 is the heading, as in the calendar
var TEAM_ROWS = { 'Status': 1, 'Link:': 1 };

function doPost(e) {
  var out;
  try {
    var b = JSON.parse(e.postData.contents);
    var want = PropertiesService.getScriptProperties().getProperty('STUDIO_KEY') || '';
    if (want && b.key !== want) return answer({ ok: false, error: 'wrong key' });
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    if (b.ping) return answer({ ok: true, url: ss.getUrl() });
    if (!b.project || !b.project.id || !b.labels || !b.pieces) return answer({ ok: false, error: 'not a Creative Studio write' });
    var lock = LockService.getScriptLock(); lock.waitLock(20000);
    try { var sh = tabFor(ss, b); write(sh, b); out = { ok: true, url: ss.getUrl() + '#gid=' + sh.getSheetId(), pieces: b.pieces.length }; }
    finally { lock.releaseLock(); }
  } catch (err) { out = { ok: false, error: String((err && err.message) || err).slice(0, 200) }; }
  return answer(out);
}
function doGet() { return answer({ ok: true, what: 'Creative Studio sheet connection. The Studio writes here by POST.' }); }
function answer(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/** The project's tab: the one made for it before (by its id, so a renamed tab is still found), or a new one. */
function tabFor(ss, b) {
  var props = PropertiesService.getDocumentProperties(); var k = 'tab_' + b.project.id; var id = props.getProperty(k);
  var all = ss.getSheets();
  for (var i = 0; i < all.length; i++) if (id && String(all[i].getSheetId()) === id) return all[i];
  var name = b.tab || b.project.title || b.project.id; var n = 2;
  while (ss.getSheetByName(name)) name = (b.tab || b.project.id) + ' (' + (n++) + ')';
  var sh = ss.insertSheet(name); props.setProperty(k, String(sh.getSheetId()));
  dress(sh, b);
  return sh;
}
/** A new tab's look: labels bold and frozen, wide wrapped columns, the three decisions coloured. */
function dress(sh, b) {
  sh.setFrozenColumns(1); sh.setFrozenRows(1); sh.setColumnWidth(1, 300);
  var last = TOP + b.labels.length - 1; var rules = [];
  var paint = function (text, bg) { rules.push(SpreadsheetApp.newConditionalFormatRule().whenTextEqualTo(text).setBackground(bg).setRanges([sh.getRange(TOP, 2, b.labels.length, 60)]).build()); };
  paint('APPROVED', '#d9ead3'); paint('NOT APPROVED', '#f4cccc'); paint('PENDING APPROVAL', '#fff2cc');
  sh.setConditionalFormatRules(rules);
  sh.getRange(TOP, 1, b.labels.length, 1).setFontWeight('bold').setVerticalAlignment('top').setWrap(true);
  sh.getRange(last, 1, 1, 61).setFontColor('#999999').setFontSize(8);
}
function write(sh, b) {
  sh.getRange(1, 1).setValue(b.heading || b.project.title).setFontWeight('bold').setFontSize(14);
  // where each label is: read column A; a label not there yet is added (in order on a new tab, at the bottom on an old one)
  var rows = {}; var lastRow = Math.max(sh.getLastRow(), TOP - 1);
  var colA = lastRow >= TOP ? sh.getRange(TOP, 1, lastRow - TOP + 1, 1).getValues() : [];
  for (var i = 0; i < colA.length; i++) { var t = String(colA[i][0] || '').trim(); if (t && !rows[t]) rows[t] = TOP + i; }
  var next = colA.length ? lastRow + 1 : TOP;
  for (var j = 0; j < b.labels.length; j++) { var lb = b.labels[j]; if (!rows[lb]) { rows[lb] = next++; sh.getRange(rows[lb], 1).setValue(lb).setFontWeight('bold'); } }
  // where each piece is: the "Studio reference" row holds its id; a piece not there yet takes the next free column
  var refRow = rows['Studio reference']; var lastCol = Math.max(sh.getLastColumn(), 1); var cols = {};
  var refs = lastCol >= 2 ? sh.getRange(refRow, 2, 1, lastCol - 1).getValues()[0] : [];
  for (var c = 0; c < refs.length; c++) { var id = String(refs[c] || '').trim(); if (id) cols[id] = c + 2; }
  // a column the team filled by hand (no reference) is never taken: the next free one is after the last used column
  var free = lastUsedCol(sh, lastCol) + 1;
  for (var p = 0; p < b.pieces.length; p++) {
    var piece = b.pieces[p]; var col = cols[piece.id]; var fresh = !col;
    if (fresh) { col = free++; cols[piece.id] = col; sh.setColumnWidth(col, 320); }
    for (var label in piece.cells) {
      if (TEAM_ROWS[label] || !rows[label]) continue;
      sh.getRange(rows[label], col).setValue(piece.cells[label]);
    }
    if (fresh) sh.getRange(TOP, col, next - TOP, 1).setWrap(true).setVerticalAlignment('top');
  }
}
function lastUsedCol(sh, lastCol) {
  var lastRow = Math.max(sh.getLastRow(), TOP); var grid = sh.getRange(TOP, 2, lastRow - TOP + 1, Math.max(1, lastCol - 1)).getValues(); var used = 1;
  for (var r = 0; r < grid.length; r++) for (var c = 0; c < grid[r].length; c++) if (String(grid[r][c] || '') !== '' && c + 2 > used) used = c + 2;
  return used;
}
