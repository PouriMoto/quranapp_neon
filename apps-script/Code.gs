/**
 * قرآن نئون — سرویس همگام‌سازی روی Google Apps Script + Google Sheets.
 * راه‌اندازی: docs/sync-setup.md  (اسکریپت را به یک Spreadsheet خالی «bound» کنید، Core.gs را هم کنارش بگذارید).
 * هر «کلید همگام‌سازی» یک برگه (tab) به نام u_<id> دارد؛ ستون‌ها: k | u | st | d | v.
 * منطق LWW، اعتبارسنجی و محدودیت‌ها در Core.gs است. استقرار: Execute as «Me» · Who has access «Anyone».
 */
var QN_SHEET_PREFIX = 'u_';
var QN_MAX_BODY = 400000;

function doGet() { return qnJson({ ok: true, service: 'quranhub-neon-sync', v: QN_VERSION, hint: 'POST only' }); }

function doPost(e) {
  var body = e && e.postData && e.postData.contents;
  if (!body || body.length > QN_MAX_BODY) return qnJson({ ok: false, error: 'bad_body' });
  var req;
  try { req = JSON.parse(body); } catch (err) { return qnJson({ ok: false, error: 'bad_json' }); }
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(20000)) return qnJson({ ok: false, error: 'busy' });
  try { return qnJson(qnHandle(req, qnSheetStore(), Date.now())); }
  catch (err) { return qnJson({ ok: false, error: 'server_error' }); }
  finally { lock.releaseLock(); }
}

function qnJson(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }

function qnSheetStore() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  function sheet(id, create) {
    var name = QN_SHEET_PREFIX + id, sh = ss.getSheetByName(name);
    if (!sh && create) {
      sh = ss.insertSheet(name);
      sh.getRange(1, 1, 1, 5).setValues([['k', 'u', 'st', 'd', 'v']]);
      sh.getRange(1, 1, sh.getMaxRows(), 1).setNumberFormat('@');
      sh.getRange(1, 5, sh.getMaxRows(), 1).setNumberFormat('@');
      sh.setFrozenRows(1);
    }
    return sh;
  }
  var cache = {}; // id → {rows, index}
  return {
    read: function (id) {
      var sh = sheet(id, false), rows = [];
      if (sh && sh.getLastRow() > 1) {
        var vals = sh.getRange(2, 1, sh.getLastRow() - 1, 5).getValues();
        for (var i = 0; i < vals.length; i++) rows.push({ k: String(vals[i][0]), u: Number(vals[i][1]), st: Number(vals[i][2]), d: vals[i][3] === 1 || vals[i][3] === true, v: String(vals[i][4] || '') });
      }
      var index = {}; for (var j = 0; j < rows.length; j++) index[rows[j].k] = j;
      cache[id] = { rows: rows, index: index };
      return rows;
    },
    write: function (id, changed) {
      var sh = sheet(id, true), c = cache[id] || { rows: [], index: {} }, adds = [], i, r;
      var existing = [];
      for (i = 0; i < changed.length; i++) {
        r = changed[i];
        var at = c.index[r.k];
        if (at == null) adds.push(r); else existing.push([at, r]);
      }
      if (existing.length <= 20) {
        for (i = 0; i < existing.length; i++) { r = existing[i][1]; sh.getRange(existing[i][0] + 2, 1, 1, 5).setValues([[r.k, r.u, r.st, r.d ? 1 : 0, r.v]]); }
      } else {
        var all = sh.getRange(2, 1, c.rows.length, 5).getValues();
        for (i = 0; i < existing.length; i++) { r = existing[i][1]; all[existing[i][0]] = [r.k, r.u, r.st, r.d ? 1 : 0, r.v]; }
        sh.getRange(2, 1, all.length, 5).setValues(all);
      }
      if (adds.length) {
        var block = adds.map(function (x) { return [x.k, x.u, x.st, x.d ? 1 : 0, x.v]; });
        sh.getRange(c.rows.length + 2, 1, block.length, 5).setValues(block);
      }
    },
    wipe: function (id) {
      var sh = sheet(id, false);
      if (!sh) return;
      if (ss.getSheets().length > 1) ss.deleteSheet(sh); else sh.clear();
    }
  };
}
