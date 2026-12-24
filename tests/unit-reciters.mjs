import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'; import { spawn } from 'node:child_process'; import { fileURLToPath } from 'node:url'
import { arabicName, RECITERS, reciterMeta } from '../js/data/reciters.js'
import { parseStatus, isUnstable } from '../js/data/reciter-status.js'
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? '✅ ' : '❌ ') + m) }
ok(arabicName('ar.alafasy.hafs', 'Alafasy') === 'مشاري راشد العفاسي', 'پسوند روایت نادیده گرفته می‌شود')
ok(arabicName('ar.unknown.hafs', 'Some Reciter') === 'Some Reciter' && arabicName('ar.unknown') === 'ar.unknown', 'ناشناخته: نام API / شناسه')
ok(RECITERS.every((r) => /[\u0600-\u06FF]/.test(r.ar)) && new Set(RECITERS.map((r) => r.id)).size === RECITERS.length && reciterMeta('ar.alafasy.hafs').everyayah === 'Alafasy_128kbps', 'ثبت قاریان: نام‌ها عربی، شناسه‌ها یکتا، متادیتا از پسوند روایت مستقل')
ok(parseStatus({ v: 2 }) === null && parseStatus(null) === null, 'فایل نامعتبر = null')
const st = parseStatus({ v: 1, checked: 'x', status: { a: 'ok', b: 'bad', c: 'weird' } })
ok(isUnstable(st, 'b') && !isUnstable(st, 'a') && !isUnstable(st, 'c') && !isUnstable(null, 'b'), 'فقط bad ناپایدار است')
// probe روی API ساختگی
const srv = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x'), host = `http://127.0.0.1:${srv.address().port}`
  const json = (o) => { r.setHeader('content-type', 'application/json'); r.end(JSON.stringify(o)) }
  if (u.pathname === '/v1/edition/') return json({ data: [{ identifier: 'ar.good.hafs', format: 'audio', language: 'ar' }, { identifier: 'ar.nolink.hafs', format: 'audio', language: 'ar' }, { identifier: 'ar.dead.hafs', format: 'audio', language: 'ar' }, { identifier: 'fa.tr', format: 'text', language: 'fa' }] })
  const m = u.pathname.match(/^\/v1\/surah\/112\/(.+)$/)
  if (m) { const ed = m[1]; return json({ data: { ayahs: [1, 2, 3, 4].map((n) => ({ numberInSurah: n, text: 't', ...(ed === 'ar.nolink.hafs' ? {} : { audio: `${host}/a/${ed}/${n}.mp3` }) })) } }) }
  const a = u.pathname.match(/^\/a\/(.+)\/1\.mp3$/)
  if (a) { if (a[1] === 'ar.dead.hafs') { r.statusCode = 404; return r.end() } r.statusCode = 206; return r.end(Buffer.alloc(2048)) }
  r.statusCode = 404; r.end()
})
await new Promise((r) => srv.listen(0, r))
const tmp = path.join(os.tmpdir(), 'rs-' + Date.now() + '.json')
const res = await new Promise((resolve) => { const c = spawn(process.execPath, ['tests/probe-reciters.mjs', '--api', `http://127.0.0.1:${srv.address().port}/v1`, '--out', tmp], { cwd: path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..') }); let o = ''; c.stdout.on('data', (d) => (o += d)); c.stderr.on('data', (d) => (o += d)); c.on('close', (status) => resolve({ status, o })) })
const j = JSON.parse(fs.readFileSync(tmp, 'utf8'))
ok(res.status === 0 && j.v === 1 && j.status['ar.good.hafs'] === 'ok' && j.status['ar.nolink.hafs'] === 'bad' && j.status['ar.dead.hafs'] === 'bad' && !('fa.tr' in j.status), 'probe: سالم/بدون لینک/۴۰۴ درست تشخیص داده شد')
ok(parseStatus(j) && isUnstable(parseStatus(j), 'ar.dead.hafs'), 'خروجی probe با parseStatus خوانده می‌شود')
srv.close(); fs.unlinkSync(tmp)
console.log(`${pass} ✅ ${fail} ❌`); process.exit(fail ? 1 : 0)
