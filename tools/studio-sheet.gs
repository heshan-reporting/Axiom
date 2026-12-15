/* Creative Studio -> Google Sheets (build studio-p84). Google Apps Script: ONE script for every client's review sheet.
 *
 * The Studio posts a project here whenever a piece is shared with the client or the client replies on a review link. The
 * post names the client's spreadsheet; this script opens it and keeps three things in it:
 *   Overview          one row for every piece shared with the client, across projects: the artwork, where it stands, who
 *                     has the next move. The team's columns (Status, Go-live date, Owner, Notes) are never written here.
 *   a tab a project   a copy of that sheet's own "Project template" tab: the labels down column A, one column a piece, the
 *                     artwork shown in the cell. Rows marked for the team (Status, Go-live date, Live post link, the
 *                     sign-off ticks) are never written, so what the team types there stays.
 *   Guide             how to read the sheet.
 * A blank sheet is laid out on its first write. The team may edit "Project template" (rename the sign-off rows, add rows
 * of their own): new projects follow it. A piece keeps its column and its Overview row (found by its Studio reference), and
 * a project keeps its tab even when the tab is renamed. What a client typed is always written as text, never as a formula.
 *
 * SET UP (once, for the whole agency, about two minutes):
 *   1. Signed in as the Google account that can edit the clients' review sheets: script.google.com > New project.
 *      Delete what is there, paste this whole file, Save.
 *   2. Deploy > New deployment > type "Web app". Execute as: Me. Who has access: Anyone. Deploy, and authorise it.
 *   3. Copy the web app address (it ends /exec). In the Creative Studio open any project, go to Client review, open
 *      Connections, paste it under "Sheet connection", Save. The Studio pairs itself with the script: it makes a key, the
 *      script keeps it (Script property STUDIO_KEY), and from then on nothing without that key is written.
 *   After that, connecting a client is pasting its sheet's ordinary address under "Google Sheet" in Connections.
 *   To pair again (a new worker, a lost key): Project Settings > Script properties > delete STUDIO_KEY, then Save in
 *   Connections once more. After editing this script: Deploy > Manage deployments > edit > Version: New version.
 *
 * tests/studio-sheet-script-test.mjs runs this file against stand-in spreadsheets. */
var FONT = 'Inter', INK = '#0f172a', NAVY = '#0b1f2a', TEAL = '#0e6a6e', MUTE = '#64748b', SOFT = '#475569', LINE = '#e2e8f0', PANEL = '#f8fafc', BAND = '#e6f4f4', TEAM = '#fffbeb';
var OV = 'Overview', TP = 'Project template', GD = 'Guide';
var TAB_TOP = 4;                 // a project tab: title, campaign, a gap, then the sections and their rows
var OV_TOP = 8, OV_REF = 17, OV_STUDIO = 12, OV_LAST = 300;   // the Overview: rows from 8; A to L are the Studio's, M to P the team's, Q the reference
var OV_HEAD = ['Project', 'Artwork', 'Creative', 'Platform', 'Version', 'Client decision', 'Waiting on', 'Last client reply', 'By', 'Latest client comment', 'Shared on', 'Open', 'Status', 'Go-live date', 'Owner', 'Notes', 'Studio reference'];
var OV_WIDTH = [200, 92, 220, 150, 70, 160, 130, 130, 130, 320, 110, 120, 120, 120, 130, 260, 130];
var STATUS = ['Draft', 'Scheduled', 'Live', 'Off', 'Dropped'];
var GOOD = ['#dcfce7', '#166534'], BAD = ['#fee2e2', '#991b1b'], WAIT = ['#fef3c7', '#92400e'], LIVE = ['#ccfbf1', '#115e59'], SOON = ['#dbeafe', '#1e40af'], GONE = ['#e2e8f0', '#475569'];

function doPost(e) {
  var out;
  try {
    var b = JSON.parse(e.postData.contents); var props = PropertiesService.getScriptProperties(); var want = props.getProperty('STUDIO_KEY') || '';
    if (!want) {   // not paired yet: the first claim keeps the key
      if (typeof b.claim === 'string' && b.claim.length >= 24) { props.setProperty('STUDIO_KEY', b.claim); return answer({ ok: true, claimed: true }); }
      return answer({ ok: false, error: 'not paired' });
    }
    if (b.claim) return answer(b.claim === want ? { ok: true, claimed: true } : { ok: false, error: 'already paired' });
    if (b.key !== want) return answer({ ok: false, error: 'wrong key' });
    if (b.ping && !b.sheet) return answer({ ok: true, hub: true });
    if (!b.sheet) return answer({ ok: false, error: 'not a Creative Studio write' });
    var ss; try { ss = SpreadsheetApp.openById(String(b.sheet)); } catch (err) { return answer({ ok: false, error: 'cannot open the sheet' }); }
    if (b.ping) return answer({ ok: true, url: ss.getUrl(), title: ss.getName() });
    var sync = !b.setup;
    if (sync && (!b.project || !b.project.id || !b.layout || !b.pieces)) return answer({ ok: false, error: 'not a Creative Studio write' });
    var lock = LockService.getScriptLock(); lock.waitLock(20000);
    try {
      ensure(ss, b);
      if (!sync) out = { ok: true, url: ss.getUrl(), title: ss.getName() };
      else { dropExamples(ss, b); var sh = tabFor(ss, b); write(sh, b); overview(ss, b, sh); out = { ok: true, url: ss.getUrl() + '#gid=' + sh.getSheetId(), pieces: b.pieces.length }; }
    } finally { lock.releaseLock(); }
  } catch (err2) { out = { ok: false, error: String((err2 && err2.message) || err2).slice(0, 200) }; }
  return answer(out);
}
function doGet() { return answer({ ok: true, what: 'Creative Studio sheet connection. The Studio writes here by POST.' }); }
function answer(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

/* -- what is written: always text, a link, or a picture of an https address. Never a formula made of someone's words. -- */
function okUrl(u) { return typeof u === 'string' && /^https:\/\/[^\s"<>\\]{4,1500}$/.test(u); }
function text(s) { return SpreadsheetApp.newRichTextValue().setText(String(s == null ? '' : s).slice(0, 45000)).build(); }
function link(label, url) { return okUrl(url) ? SpreadsheetApp.newRichTextValue().setText(label).setLinkUrl(url).build() : text(''); }
function picture(range, url) { range.setFormula('=IMAGE("' + url + '")'); }
function isExample(id) { return /^example-/.test(String(id || '')); }

/** The three standing tabs, made only when missing: what the team changed in them is theirs. */
function ensure(ss, b) {
  if (!ss.getSheetByName(OV)) buildOverview(ss, b);
  if (!ss.getSheetByName(TP) && b.layout) buildTemplate(ss, b);
  if (!ss.getSheetByName(GD)) buildGuide(ss);
  var first = ss.getSheetByName('Sheet1'); if (first && first.getLastRow() === 0 && ss.getSheets().length > 1) ss.deleteSheet(first);
}
/** The example the sheet was handed over with goes when the first real piece arrives. */
function dropExamples(ss, b) {
  var real = false; for (var i = 0; i < b.pieces.length; i++) if (!isExample(b.pieces[i].id)) real = true;
  if (!real) return;
  var all = ss.getSheets(); for (var j = 0; j < all.length; j++) if (/^Example - /.test(all[j].getName()) && ss.getSheets().length > 1) ss.deleteSheet(all[j]);
}
/** The project's tab: the one made for it before (by its id, so a renamed tab is still found), or a copy of the template. */
function tabFor(ss, b) {
  var id = String(b.project.id); var found = ss.createDeveloperMetadataFinder().withKey('studio_project').withValue(id).find();
  for (var i = 0; i < found.length; i++) { try { var was = found[i].getLocation().getSheet(); if (was) return was; } catch (e) {} }
  var tp = ss.getSheetByName(TP); if (!tp) throw new Error('the sheet has no "' + TP + '" tab');
  var base = String(b.tab || b.project.title || id).slice(0, 90), name = base, n = 2;
  while (ss.getSheetByName(name)) name = base + ' (' + (n++) + ')';
  var sh = tp.copyTo(ss); sh.setName(name); sh.addDeveloperMetadata('studio_project', id);
  try { sh.setTabColor(TEAL); ss.setActiveSheet(sh); ss.moveActiveSheet(2); } catch (e2) {}
  return sh;
}
function write(sh, b) {
  sh.getRange(1, 1).setRichTextValue(text(b.heading || b.project.title)); sh.getRange(2, 1).setRichTextValue(text(b.project.campaign || ''));
  var kinds = {}, team = {}, mine = [];
  for (var s = 0; s < b.layout.length; s++) for (var q = 0; q < b.layout[s].rows.length; q++) { var x = b.layout[s].rows[q]; kinds[x.l] = x.k || 'text'; if (x.team) team[x.l] = 1; else mine.push(x.l); }
  // where each label is: read column A. A Studio row the tab lacks is added at the bottom; a team row the team removed is theirs to remove
  var last = Math.max(sh.getLastRow(), TAB_TOP - 1); var colA = last >= TAB_TOP ? sh.getRange(TAB_TOP, 1, last - TAB_TOP + 1, 1).getValues() : []; var rows = {};
  for (var i = 0; i < colA.length; i++) { var t = String(colA[i][0] || '').trim(); if (t && !rows[t]) rows[t] = TAB_TOP + i; }
  for (var j = 0; j < mine.length; j++) if (!rows[mine[j]]) { rows[mine[j]] = ++last; sh.getRange(last, 1).setRichTextValue(text(mine[j])).setFontWeight('bold'); }
  // where each piece is: the "Studio reference" row holds its id; a piece not there yet takes the next free column
  var refRow = rows['Studio reference']; if (!refRow) throw new Error('the tab has no Studio reference row');
  var lastCol = Math.max(sh.getLastColumn(), 1); var refs = lastCol >= 2 ? sh.getRange(refRow, 2, 1, lastCol - 1).getValues()[0] : []; var cols = {};
  for (var c = 0; c < refs.length; c++) { var id = String(refs[c] || '').trim(); if (id) cols[id] = c + 2; }
  var free = lastUsedCol(sh, last, lastCol) + 1;   // a column the team filled by hand (no reference) is never taken
  for (var p = 0; p < b.pieces.length; p++) {
    var piece = b.pieces[p]; var col = cols[piece.id];
    if (!col) { col = free++; cols[piece.id] = col; newColumn(sh, col, last); }
    var cells = []; for (var label in piece.cells) if (!team[label] && rows[label]) cells.push({ r: rows[label], k: kinds[label] || 'text', l: label, v: piece.cells[label] });
    cells.sort(function (a, z) { return a.r - z.r; });
    // neighbouring rows go in one write; a picture is a formula, so it is set after the text
    var run = [], start = 0, pics = [];
    var flush = function () { if (run.length) sh.getRange(start, col, run.length, 1).setRichTextValues(run); run = []; };
    for (var k = 0; k < cells.length; k++) {
      var it = cells[k]; var pic = it.k === 'image' && okUrl(it.v); if (pic) pics.push(it);
      var rt = it.k === 'link' ? link(it.l, it.v) : text(pic ? '' : it.v);
      if (run.length && it.r === start + run.length) run.push([rt]); else { flush(); start = it.r; run = [[rt]]; }
    }
    flush(); for (var m = 0; m < pics.length; m++) picture(sh.getRange(pics[m].r, col), pics[m].v);
  }
}
function lastUsedCol(sh, lastRow, lastCol) {
  var grid = sh.getRange(TAB_TOP, 2, Math.max(1, lastRow - TAB_TOP + 1), Math.max(1, lastCol - 1)).getValues(); var used = 1;
  for (var r = 0; r < grid.length; r++) for (var c = 0; c < grid[r].length; c++) { var v = grid[r][c]; if (v !== '' && v !== false && v != null && c + 2 > used) used = c + 2; }
  return used;
}
/** A piece's new column takes the look and the team's drop-downs and tick boxes of the first one. */
function newColumn(sh, col, lastRow) {
  if (col <= 2) return;
  try {
    var grown = col > sh.getMaxColumns(); if (grown) sh.insertColumnsAfter(sh.getMaxColumns(), col - sh.getMaxColumns());
    var n = Math.max(1, lastRow - TAB_TOP + 1); var from = sh.getRange(TAB_TOP, 2, n, 1), to = sh.getRange(TAB_TOP, col, n, 1);
    if (grown) { from.copyTo(to, SpreadsheetApp.CopyPasteType.PASTE_FORMAT, false); sh.setColumnWidth(col, 330); }
    from.copyTo(to, SpreadsheetApp.CopyPasteType.PASTE_DATA_VALIDATION, false);
  } catch (e) {}
}
/** One row a piece on the Overview. The Studio writes A to L and the reference; M to P are the team's. */
function overview(ss, b, tab) {
  var sh = ss.getSheetByName(OV); if (!sh) return;
  var last = Math.max(sh.getLastRow(), OV_TOP - 1); var refs = last >= OV_TOP ? sh.getRange(OV_TOP, OV_REF, last - OV_TOP + 1, 1).getValues() : [];
  var real = false; for (var q = 0; q < b.pieces.length; q++) if (!isExample(b.pieces[q].id)) real = true;
  if (real) for (var i = refs.length - 1; i >= 0; i--) if (isExample(refs[i][0])) { sh.deleteRow(OV_TOP + i); refs.splice(i, 1); }
  var at = {}; for (var j = 0; j < refs.length; j++) { var id = String(refs[j][0] || '').trim(); if (id) at[id] = OV_TOP + j; }
  var next = OV_TOP + refs.length; var tabUrl = ss.getUrl() + '#gid=' + tab.getSheetId();
  for (var p = 0; p < b.pieces.length; p++) {
    var piece = b.pieces[p], o = piece.o || {}; var row = at[piece.id];
    if (!row) { row = next++; at[piece.id] = row; if (row > sh.getMaxRows()) sh.insertRowsAfter(sh.getMaxRows(), 100); }
    var pic = okUrl(o.image);
    sh.getRange(row, 1, 1, OV_STUDIO).setRichTextValues([[link(b.project.title || b.tab || b.project.id, tabUrl), text(''), text(o.creative), text(o.platform), text(o.version), text(o.decision), text(o.waiting), text(o.replied), text(o.by), text(o.comment), text(o.shared), link('Open in Studio', o.link)]]);
    if (pic) picture(sh.getRange(row, 2), o.image);
    sh.getRange(row, OV_REF).setRichTextValue(text(piece.id));
  }
  sh.getRange(5, 10).setRichTextValue(text(Utilities.formatDate(new Date(), 'Australia/Sydney', 'd MMM yyyy, h:mm a')));
}

/* -- the look. Built once per sheet; after that the tabs are the team's to adjust. -- */
function trim(sh, rows, cols) { var mr = sh.getMaxRows(), mc = sh.getMaxColumns(); if (mr > rows) sh.deleteRows(rows + 1, mr - rows); if (mc > cols) sh.deleteColumns(cols + 1, mc - cols); }
function tone(kind, word, pair, ranges) { var r = SpreadsheetApp.newConditionalFormatRule(); r = kind === 'starts' ? r.whenTextStartsWith(word) : r.whenTextEqualTo(word); return r.setBackground(pair[0]).setFontColor(pair[1]).setBold(true).setRanges(ranges).build(); }
function statusList() { return SpreadsheetApp.newDataValidation().requireValueInList(STATUS, true).setAllowInvalid(false).build(); }
function banner(sh, cols, title, sub) {
  sh.getRange(1, 1, 2, cols).setBackground(NAVY).setWrapStrategy(SpreadsheetApp.WrapStrategy.OVERFLOW);
  sh.getRange(1, 1).setRichTextValue(text(title)).setFontSize(18).setFontWeight('bold').setFontColor('#ffffff').setVerticalAlignment('bottom');
  sh.getRange(2, 1, 1, cols).setFontColor('#a7c4c6').setVerticalAlignment('top'); sh.getRange(2, 1).setRichTextValue(text(sub));
  sh.setRowHeight(1, 46); sh.setRowHeight(2, 28); sh.setRowHeight(3, 10);
}
function buildOverview(ss, b) {
  var sh = ss.insertSheet(OV, 0), n = OV_HEAD.length, last = OV_LAST, body = last - OV_TOP + 1; trim(sh, last, n);
  sh.setHiddenGridlines(true); sh.setTabColor(TEAL);
  sh.getRange(1, 1, last, n).setFontFamily(FONT).setFontSize(10).setFontColor(INK).setVerticalAlignment('middle').setWrapStrategy(SpreadsheetApp.WrapStrategy.CLIP);
  banner(sh, n, b.client || 'Creative Studio review', 'Creative Studio review. Every piece shared with the client, and where each one stands.');
  // the counts: formulas over the rows below, so they follow whatever is there
  var tiles = [[1, 'Pieces shared', '=COUNTA(Q' + OV_TOP + ':Q)'], [3, 'Awaiting client', '=COUNTIF(G' + OV_TOP + ':G,"Client")'], [4, 'Changes to make', '=COUNTIF(G' + OV_TOP + ':G,"Curious Minds")'], [6, 'Approved', '=COUNTIF(G' + OV_TOP + ':G,"No one")'], [7, 'Live', '=COUNTIF(M' + OV_TOP + ':M,"Live")'], [10, 'Last update from the Studio', '']];
  for (var i = 0; i < tiles.length; i++) {
    var c = tiles[i][0]; sh.getRange(4, c, 2, 1).setBackground(PANEL).setBorder(null, true, null, null, null, null, TEAL, SpreadsheetApp.BorderStyle.SOLID_MEDIUM).setWrapStrategy(SpreadsheetApp.WrapStrategy.OVERFLOW);
    sh.getRange(4, c).setValue(tiles[i][1]).setFontSize(9).setFontWeight('bold').setFontColor(MUTE).setVerticalAlignment('bottom');
    var v = sh.getRange(5, c).setFontSize(20).setFontWeight('bold').setHorizontalAlignment('left'); if (tiles[i][2]) v.setFormula(tiles[i][2]); else v.setValue('Nothing written yet').setFontSize(11).setFontWeight('normal').setFontColor(SOFT);
  }
  sh.setRowHeight(4, 24); sh.setRowHeight(5, 42); sh.setRowHeight(6, 12); sh.setRowHeight(7, 34); sh.setRowHeights(OV_TOP, body, 76);
  sh.getRange(7, 1, 1, n).setValues([OV_HEAD]).setBackground(NAVY).setFontColor('#ffffff').setFontWeight('bold');
  sh.getRange(7, OV_STUDIO + 1, 1, 4).setBackground(TEAL); sh.getRange(7, OV_STUDIO + 1).setNote('Columns M to P are the team\'s. The Creative Studio never writes them.');
  for (var w = 0; w < n; w++) sh.setColumnWidth(w + 1, OV_WIDTH[w]);
  sh.getRange(OV_TOP, 1, body, n).setBorder(null, null, true, null, null, true, LINE, SpreadsheetApp.BorderStyle.SOLID);
  sh.getRange(OV_TOP, OV_STUDIO + 1, body, 4).setBackground(TEAM);
  sh.getRange(OV_TOP, 2, body, 1).setHorizontalAlignment('center'); sh.getRange(7, 5, body + 1, 1).setHorizontalAlignment('center');
  sh.getRange(OV_TOP, 3, body, 1).setFontWeight('bold').setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP);
  sh.getRange(OV_TOP, 10, body, 1).setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP); sh.getRange(OV_TOP, 16, body, 1).setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP);
  sh.getRange(OV_TOP, OV_REF, body, 1).setFontSize(8).setFontColor(MUTE);
  sh.getRange(OV_TOP, 13, body, 1).setDataValidation(statusList());
  sh.getRange(OV_TOP, 14, body, 1).setDataValidation(SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(false).build()).setNumberFormat('d mmm yyyy').setHorizontalAlignment('left');
  var dec = [sh.getRange(OV_TOP, 6, body, 2)], st = [sh.getRange(OV_TOP, 13, body, 1)];
  sh.setConditionalFormatRules([tone('is', 'Approved', GOOD, dec), tone('is', 'No one', GOOD, dec), tone('is', 'Changes requested', BAD, dec), tone('is', 'Curious Minds', BAD, dec), tone('is', 'Awaiting client', WAIT, dec), tone('is', 'Client', WAIT, dec),
    tone('is', 'Live', LIVE, st), tone('is', 'Scheduled', SOON, st), tone('is', 'Off', GONE, st), tone('is', 'Dropped', GONE, st)]);
  sh.setFrozenRows(7); sh.setFrozenColumns(3);
  try { sh.getRange(7, 1, body + 1, n).createFilter(); sh.getRange(7, 1, body + 1, OV_STUDIO).protect().setWarningOnly(true).setDescription('Written by the Creative Studio. Edits here are replaced on the next update.'); } catch (e) {}
  return sh;
}
function buildTemplate(ss, b) {
  var cols = 13, count = 0; for (var s = 0; s < b.layout.length; s++) count += 1 + b.layout[s].rows.length;
  var sh = ss.insertSheet(TP, ss.getSheets().length), last = TAB_TOP + count - 1; trim(sh, last + 2, cols);
  sh.setHiddenGridlines(true); sh.setTabColor('#94a3b8');
  sh.getRange(1, 1, last + 2, cols).setFontFamily(FONT).setFontSize(10).setFontColor(INK).setVerticalAlignment('top').setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP);
  banner(sh, cols, 'Project', 'Campaign'); sh.getRange(1, 1).setFontSize(16);
  sh.getRange(2, 2).setValue('White cells are written by the Creative Studio and refresh on every update. Tinted rows are the team\'s to fill.');
  sh.setColumnWidth(1, 250); sh.setColumnWidths(2, cols - 1, 330);
  var r = TAB_TOP, decisions = [], statuses = [], open = [];
  for (var i = 0; i < b.layout.length; i++) {
    var sec = b.layout[i];
    sh.getRange(r, 1, 1, cols).setBackground(BAND).setFontColor(TEAL).setFontSize(9).setFontWeight('bold').setVerticalAlignment('middle').setWrapStrategy(SpreadsheetApp.WrapStrategy.OVERFLOW);
    sh.getRange(r, 1).setValue(sec.t); sh.setRowHeight(r, 30); r++;
    for (var j = 0; j < sec.rows.length; j++, r++) {
      var x = sec.rows[j], k = x.k || 'text'; var cells = sh.getRange(r, 2, 1, cols - 1), first = sh.getRange(r, 2);
      sh.getRange(r, 1).setValue(x.l).setBackground(PANEL).setFontColor(SOFT).setFontWeight('bold');
      if (x.team) { cells.setBackground(TEAM); open.push(cells); }
      if (k === 'image') { sh.setRowHeight(r, 300); cells.setHorizontalAlignment('center').setVerticalAlignment('middle'); }
      else if (k !== 'long') { sh.setRowHeight(r, 30); sh.getRange(r, 1, 1, cols).setVerticalAlignment('middle'); }
      if (k === 'decision') { cells.setFontWeight('bold'); decisions.push(cells); }
      if (k === 'status') { statuses.push(cells); first.setDataValidation(statusList()); }
      if (k === 'date') { first.setDataValidation(SpreadsheetApp.newDataValidation().requireDate().setAllowInvalid(false).build()); cells.setNumberFormat('d mmm yyyy').setHorizontalAlignment('left'); }
      if (k === 'check') first.setDataValidation(SpreadsheetApp.newDataValidation().requireCheckbox().build());
      if (k === 'ref') sh.getRange(r, 1, 1, cols).setFontSize(8).setFontColor(MUTE);
    }
  }
  sh.getRange(TAB_TOP + 1, 2, 1, cols - 1).setFontSize(11).setFontWeight('bold');   // the piece's name heads its column
  sh.getRange(TAB_TOP, 1, count, cols).setBorder(null, null, true, true, true, true, LINE, SpreadsheetApp.BorderStyle.SOLID);
  var rules = []; if (decisions.length) rules.push(tone('starts', 'Approved', GOOD, decisions), tone('starts', 'Changes requested', BAD, decisions), tone('starts', 'Awaiting client', WAIT, decisions));
  if (statuses.length) rules.push(tone('is', 'Live', LIVE, statuses), tone('is', 'Scheduled', SOON, statuses), tone('is', 'Off', GONE, statuses), tone('is', 'Dropped', GONE, statuses));
  sh.setConditionalFormatRules(rules); sh.setFrozenRows(TAB_TOP + 1); sh.setFrozenColumns(1);
  try { sh.protect().setWarningOnly(true).setDescription('Written by the Creative Studio. Only the tinted rows are the team\'s to edit.').setUnprotectedRanges(open); } catch (e) {}
  return sh;
}
function buildGuide(ss) {
  var sh = ss.insertSheet(GD, ss.getSheets().length); var rows = [
    ['Overview', 'One row for every piece shared with the client, across all projects. Filter or sort it with the arrows in the header row.'],
    ['Project tabs', 'One tab per project. Each piece is a column: read down it for the artwork, the copy, the client\'s decision, what they asked for and what changed.'],
    ['White cells', 'Written by the Creative Studio when a piece is shared and each time the client replies. Anything typed there is replaced on the next update.'],
    ['Tinted cells', 'The team\'s: status, go-live date, owner, notes, the live post link and the sign-off ticks. The Studio never writes them.'],
    ['Approved', 'The client approved that version on the review link.'],
    ['Changes requested', 'The client asked for changes. Their words are in the row under the decision.'],
    ['Awaiting client', 'Shared with the client, with no decision yet.'],
    ['Waiting on', 'Who has the next move: the client, Curious Minds, or no one once the version shown is approved.'],
    ['The artwork', 'The picture is the version the client is looking at now. "Open the artwork" opens it full size; "Open in the Creative Studio" opens the piece itself.'],
    ['Project template', 'New project tabs are copies of this tab. Rename the sign-off rows or add rows of your own there, and new projects follow.'],
    ['Where replies come from', 'The client answers on the review link the Studio sends. This sheet records those answers; it is not where the client replies.']];
  trim(sh, rows.length + 3, 2); sh.setHiddenGridlines(true);
  sh.getRange(1, 1, rows.length + 3, 2).setFontFamily(FONT).setFontSize(10).setFontColor(INK).setVerticalAlignment('middle').setWrapStrategy(SpreadsheetApp.WrapStrategy.WRAP);
  sh.getRange(1, 1, 1, 2).setBackground(NAVY).setWrapStrategy(SpreadsheetApp.WrapStrategy.OVERFLOW); sh.getRange(1, 1).setValue('How to read this sheet').setFontSize(16).setFontWeight('bold').setFontColor('#ffffff');
  sh.getRange(3, 1, rows.length, 2).setValues(rows).setBorder(null, null, true, null, null, true, LINE, SpreadsheetApp.BorderStyle.SOLID); sh.getRange(3, 1, rows.length, 1).setFontWeight('bold');
  sh.getRange(6, 1).setBackground(TEAM); sh.getRange(7, 1).setBackground(GOOD[0]).setFontColor(GOOD[1]); sh.getRange(8, 1).setBackground(BAD[0]).setFontColor(BAD[1]); sh.getRange(9, 1).setBackground(WAIT[0]).setFontColor(WAIT[1]);
  sh.setColumnWidth(1, 220); sh.setColumnWidth(2, 640); sh.setRowHeight(1, 46); sh.setRowHeight(2, 10); sh.setRowHeights(3, rows.length, 44);
  return sh;
}
