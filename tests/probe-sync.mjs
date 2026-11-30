// بررسی استقرار واقعی Apps Script (روی کامپیوتر خودتان): node tests/probe-sync.mjs <URL>
// همان نوع درخواست مرورگر: POST با text/plain و دنبال‌کردن ریدایرکت. (Node CORS ندارد؛ CORS را باید در مرورگر از تنظیمات دید.)
const url = process.argv[2]
if (!/^https:\/\/script\.google\.com\/.+\/exec$/.test(url ?? '')) { console.log('استفاده: node tests/probe-sync.mjs https://script.google.com/macros/s/…/exec'); process.exit(2) }
const id = 'probe' + Math.random().toString(36).slice(2, 12).padEnd(10, 'x') + 'zzzzzz'
const call = async (action, body = {}) => {
  const t = Date.now(), r = await fetch(url, { method: 'POST', headers: { 'content-type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ v: 1, action, id, ...body }), redirect: 'follow' })
  const text = await r.text(); let j = null; try { j = JSON.parse(text) } catch { /* html */ }
  return { status: r.status, ms: Date.now() - t, cors: r.headers.get('access-control-allow-origin'), j, head: text.slice(0, 80) }
}
let bad = 0; const check = (c, m, extra = '') => { console.log((c ? '✅ ' : '❌ ') + m + (extra ? ' — ' + extra : '')); if (!c) bad++ }
let r = await call('ping'); check(r.j?.ok === true, 'ping', `${r.ms}ms · CORS=${r.cors} · ${r.j ? '' : r.head}`)
r = await call('push', { ops: [{ k: 'a:2:5', u: 1000, v: { s: 2, n: 5, savedAt: 1000, tags: [], note: 'probe' } }] }); check(r.j?.results?.[0]?.status === 'ok', 'push (ردیف جدید)', r.ms + 'ms')
r = await call('push', { ops: [{ k: 'a:2:5', u: 500, v: { note: 'old' } }] }); check(r.j?.results?.[0]?.status === 'stale' && r.j.results[0].rec?.v?.note === 'probe', 'push قدیمی‌تر → stale + نسخهٔ سرور')
r = await call('push', { ops: [{ k: 'a:2:5', u: 2000, d: true }] }); check(r.j?.results?.[0]?.status === 'ok', 'push tombstone')
r = await call('pull', { since: 0 }); check(r.j?.records?.length === 1 && r.j.records[0].d === true, 'pull', `next=${r.j?.next}`)
const big = Array.from({ length: 200 }, (_, i) => ({ k: `m:3:${i + 1}`, u: 3000 + i, v: { box: 1, due: 1, last: 1, reps: 1, lapses: 0 } }))
r = await call('push', { ops: big }); check(r.j?.results?.length === 200, 'push ۲۰۰ ردیف', r.ms + 'ms')
r = await call('wipe'); check(r.j?.ok === true, 'wipe')
r = await call('pull', { since: 0 }); check(r.j?.records?.length === 0, 'پس از wipe خالی است')
console.log(bad ? `\n${bad} مورد ناموفق` : '\nهمه‌چیز درست است'); process.exit(bad ? 1 : 0)
