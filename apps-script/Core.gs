/**
 * هستهٔ منطق سرویس همگام‌سازی قرآن نئون (بدون وابستگی به سرویس‌های گوگل → در Node هم تست می‌شود).
 * ذخیره‌سازی از طریق شیء store تزریق می‌شود (Code.gs برای Sheets، tests/sync-server.mjs برای حافظه):
 *   store.read(id)            → [{k,u,st,d,v}]  (v رشتهٔ JSON)
 *   store.write(id, rows)     → upsert بر اساس k
 *   store.wipe(id)
 * قرارداد: docs/api-contract.md → «همگام‌سازی (Apps Script)».
 */
var QN_VERSION = 1;
var QN_MAX_OPS = 500;
var QN_MAX_JSON = 3000;
var QN_MAX_ROWS = 20000;
var QN_PULL_LIMIT = 1000;
var QN_DAY = 86400000;
var QN_ID_RE = /^[A-Za-z0-9_-]{16,64}$/;
var QN_KEY_RE = /^(a:\d{1,3}:\d{1,3}|s:\d{1,3}|m:\d{1,3}:\d{1,3}|p:\d{1,3}:\d{1,3}:\d{1,3}|c:[A-Za-z0-9_-]{1,32}|ps)$/;

function qnHandle(req, store, now) {
  if (!req || typeof req !== 'object') return { ok: false, error: 'bad_request' };
  var action = req.action;
  if (action === 'ping') return { ok: true, v: QN_VERSION, serverTime: now };
  if (typeof req.id !== 'string' || !QN_ID_RE.test(req.id)) return { ok: false, error: 'bad_id' };
  if (action === 'push') return qnPush(req, store, now);
  if (action === 'pull') return qnPull(req, store, now);
  if (action === 'wipe') { store.wipe(req.id); return { ok: true, serverTime: now }; }
  return { ok: false, error: 'bad_action' };
}

function qnPush(req, store, now) {
  var ops = req.ops;
  if (!Array.isArray(ops)) return { ok: false, error: 'bad_ops' };
  if (ops.length > QN_MAX_OPS) return { ok: false, error: 'too_many_ops' };
  var rows = store.read(req.id), byKey = {}, lastSt = 0, i;
  for (i = 0; i < rows.length; i++) { byKey[rows[i].k] = rows[i]; if (rows[i].st > lastSt) lastSt = rows[i].st; }
  var count = rows.length, changed = [], results = [];
  for (i = 0; i < ops.length; i++) {
    var op = ops[i];
    if (!op || typeof op.k !== 'string' || !QN_KEY_RE.test(op.k) || typeof op.u !== 'number' || !isFinite(op.u) || op.u <= 0) { results.push({ k: op && op.k, status: 'bad' }); continue; }
    var u = Math.min(Math.round(op.u), now + QN_DAY); // ساعت جلوافتادهٔ کلاینت نمی‌تواند آینده را مسموم کند
    var del = op.d === true, json = '';
    if (!del) {
      if (!op.v || typeof op.v !== 'object' || Array.isArray(op.v)) { results.push({ k: op.k, status: 'bad' }); continue; }
      json = JSON.stringify(op.v);
      if (json.length > QN_MAX_JSON) { results.push({ k: op.k, status: 'bad' }); continue; }
    }
    var cur = byKey[op.k];
    if (cur && cur.u >= u) { results.push({ k: op.k, status: 'stale', rec: qnRec(cur) }); continue; }
    if (!cur && count >= QN_MAX_ROWS) { results.push({ k: op.k, status: 'full' }); continue; }
    lastSt = Math.max(now, lastSt + 1);
    var row = { k: op.k, u: u, st: lastSt, d: del, v: json };
    if (!cur) count++;
    byKey[op.k] = row; changed.push(row);
    results.push({ k: op.k, status: 'ok', u: u });
  }
  if (changed.length) store.write(req.id, changed);
  return { ok: true, results: results, serverTime: now };
}

function qnRec(r) {
  var v = null;
  if (!r.d && r.v) { try { v = JSON.parse(r.v); } catch (e) { v = null; } }
  return { k: r.k, u: r.u, d: !!r.d, v: v };
}

function qnPull(req, store, now) {
  var since = typeof req.since === 'number' && isFinite(req.since) && req.since > 0 ? req.since : 0;
  var limit = typeof req.limit === 'number' && req.limit >= 1 ? Math.min(Math.floor(req.limit), QN_PULL_LIMIT) : QN_PULL_LIMIT;
  var rows = store.read(req.id).filter(function (r) { return r.st > since; });
  rows.sort(function (a, b) { return a.st - b.st; });
  var more = rows.length > limit;
  if (more) rows = rows.slice(0, limit);
  var next = rows.length ? rows[rows.length - 1].st : since;
  return { ok: true, records: rows.map(qnRec), next: next, more: more, serverTime: now };
}
