// S18: متن/صوت همراه اپ — اعتبارسنجی، بارگیری و اسکریپت‌های tools (روی API جعلی محلی). node tests/unit-bundle.mjs
import { fileURLToPath } from 'node:url'
import http from 'node:http'; import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'
import { execFile } from 'node:child_process'; import { promisify } from 'node:util'
import { parseBundle, buildBundle, loadBundle, bundledSurah, resetBundleCache } from '../js/data/bundle.js'
import { parseSampleManifest } from '../js/data/sample-audio.js'
import { AYAH_COUNTS } from '../js/data/surah-static.js'
const run = promisify(execFile)
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
let pass = 0, fail = 0
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? '✅ ' : '❌ ') + m) }
const good = (ed = 'quran-simple') => ({ v: 1, edition: ed, name: 'x', s: AYAH_COUNTS.map((c, i) => Array.from({ length: c }, (_, j) => `متن ${i + 1}:${j + 1}`)) })

// parseBundle
ok(parseBundle(good(), 'quran-simple').ok, 'parseBundle: فایل درست')
ok(!parseBundle(null).ok && !parseBundle({ v: 2 }).ok && !parseBundle({ ...good(), edition: '../x' }).ok, 'parseBundle: ساختار/نسخه/edition نامعتبر')
ok(!parseBundle(good('a'), 'b').ok, 'parseBundle: edition با نام فایل نمی‌خواند')
{ const g = good(); g.s.pop(); ok(!parseBundle(g).ok, 'parseBundle: ۱۱۳ سوره رد') }
{ const g = good(); g.s[1].pop(); ok(/سورهٔ 2/.test(parseBundle(g).error), 'parseBundle: تعداد آیهٔ غلط با شمارهٔ سوره گزارش می‌شود') }
{ const g = good(); g.s[113][0] = '  '; ok(!parseBundle(g).ok, 'parseBundle: آیهٔ خالی رد') }
ok((await buildBundle('quran-simple', async (s) => Array.from({ length: AYAH_COUNTS[s - 1] }, (_, i) => `t${s}.${i}`))).s.length === 114, 'buildBundle: ۱۱۴ سوره')
let threw = false; try { await buildBundle('quran-simple', async () => ['x']) } catch { threw = true } ok(threw, 'buildBundle: داده ناقص خطا می‌دهد')

// loadBundle با fetch جعلی
const realFetch = globalThis.fetch; let hits = 0
globalThis.fetch = async (u) => { hits++; if (/text-quran-simple\.json$/.test(u)) return new Response(JSON.stringify(good()), { headers: { 'content-type': 'application/json' } }); if (/text-bad\.json$/.test(u)) return new Response('{"v":1,"edition":"bad","s":[]}', { headers: { 'content-type': 'application/json' } }); return new Response('nf', { status: 404 }) }
resetBundleCache()
const r1 = await bundledSurah('quran-simple', 112)
ok(r1.complete && r1.items.length === 4 && r1.items[0].n === 1 && r1.items[0].text === 'متن 112:1' && r1.items[0].audio === '', 'bundledSurah: رکورد هم‌شکل readStored')
await bundledSurah('quran-simple', 1); await bundledSurah('quran-simple', 2); ok(hits === 1, 'بارگیری فقط یک بار در هر نشست')
ok(await bundledSurah('fa.none', 1) === null && await bundledSurah('bad', 1) === null && await bundledSurah('../etc', 1) === null, 'نبودن/نامعتبر بودن فایل → null بدون خطا')
globalThis.fetch = realFetch
ok(parseSampleManifest({ v: 1, reciter: 'ar.x.hafs', ext: 'mp3', surahs: { 1: 7, 112: 4, 999: 3, 5: 'a' } })?.surahs[112] === 4 && !parseSampleManifest({ v: 1, reciter: '../x', ext: 'mp3', surahs: { 1: 7 } }) && !parseSampleManifest({ v: 1, reciter: 'a', ext: 'mp3', surahs: {} }), 'parseSampleManifest: معتبر/نامعتبر؛ سورهٔ ۹۹۹ حذف')

// اسکریپت‌های tools روی API جعلی
const srv = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x'); let m
  if ((m = u.pathname.match(/^\/v1\/surah\/(\d+)\/(.+)$/))) {
    const s = +m[1], ed = m[2], c = AYAH_COUNTS[s - 1]
    if (ed === 'fail.ed') { r.writeHead(500); return r.end() }
    const ay = Array.from({ length: c }, (_, i) => ({ numberInSurah: i + 1, text: (i === 0 && s === 1 ? '\uFEFF' : '') + `نص ${s}:${i + 1}`, audio: `http://localhost:${srv.address().port}/a/${s}/${i + 1}.mp3` }))
    r.writeHead(200, { 'content-type': 'application/json' }); return r.end(JSON.stringify({ code: 200, data: { number: s, numberOfAyahs: c, ayahs: ay } }))
  }
  if ((m = u.pathname.match(/^\/a\/(\d+)\/(\d+)\.mp3$/))) { r.writeHead(200, { 'content-type': 'audio/mpeg' }); return r.end(Buffer.alloc(2000, +m[2])) }
  r.writeHead(404); r.end()
}).listen(0)
await new Promise((res) => srv.once('listening', res))
const api = `http://localhost:${srv.address().port}/v1`, tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'qn-bundle-'))
try {
  const t = await run('node', [path.join(R, 'tools/fetch-quran-text.mjs'), '--api', api, '--out', tmp, '--editions', 'quran-simple', '--concurrency', '4'])
  const f = path.join(tmp, 'text-quran-simple.json'); const j = JSON.parse(fs.readFileSync(f, 'utf8'))
  ok(parseBundle(j, 'quran-simple').ok && j.s[0][0] === 'نص 1:1' && !fs.existsSync(path.join(tmp, '.partial-quran-simple.json')), 'fetch-quran-text: فایل معتبر؛ BOM پاک؛ فایل پیشرفت حذف')
  ok(/stamp-sw/.test(t.stdout), 'fetch-quran-text: یادآوری stamp-sw')
  const v = await run('node', [path.join(R, 'tools/fetch-quran-text.mjs'), '--verify', '--out', tmp]); ok(/✅/.test(v.stdout), 'fetch-quran-text --verify سالم')
  fs.writeFileSync(f, JSON.stringify({ ...j, s: j.s.slice(1) })); let bad = false; try { await run('node', [path.join(R, 'tools/fetch-quran-text.mjs'), '--verify', '--out', tmp]) } catch { bad = true } ok(bad, '--verify فایل خراب را رد می‌کند (کد خروج ≠ ۰)')
  // ادامه‌پذیری: ویرایش خراب‌شونده → خطا، پیشرفت حفظ می‌شود
  let err = ''; try { await run('node', [path.join(R, 'tools/fetch-quran-text.mjs'), '--api', api, '--out', tmp, '--editions', 'fail.ed', '--concurrency', '2']) } catch (e) { err = e.stderr }
  ok(/❌/.test(err) && /دوباره اجرا/.test(err), 'خطای API: پیام روشن + راهنمای اجرای دوباره')
  const err2 = await run('node', [path.join(R, 'tools/fetch-quran-text.mjs'), '--api', 'http://localhost:59871/v1', '--out', tmp, '--editions', 'quran-simple', '--retries', '0']).catch((e) => e.stderr)
  ok(/VPN/.test(err2), 'API در دسترس نیست → پیشنهاد VPN')
  const sa = path.join(tmp, 'audio'); const a1 = await run('node', [path.join(R, 'tools/fetch-sample-audio.mjs'), '--api', api, '--out', sa, '--surahs', '1,112'])
  const man = JSON.parse(fs.readFileSync(path.join(sa, 'manifest.json'), 'utf8'))
  ok(parseSampleManifest(man)?.surahs[1] === 7 && man.surahs[112] === 4 && fs.existsSync(path.join(sa, '112/4.mp3')) && fs.statSync(path.join(sa, '1/7.mp3')).size === 2000, 'fetch-sample-audio: manifest و فایل‌ها')
  ok(/✅ نمونهٔ صوت سالم/.test(a1.stdout), 'fetch-sample-audio: اعتبارسنجی پایانی')
  fs.rmSync(path.join(sa, '112/2.mp3')); let bad2 = false; try { await run('node', [path.join(R, 'tools/fetch-sample-audio.mjs'), '--verify', '--out', sa]) } catch { bad2 = true } ok(bad2, 'sample --verify فایل ناقص را رد می‌کند')
  await run('node', [path.join(R, 'tools/fetch-sample-audio.mjs'), '--api', api, '--out', sa, '--surahs', '1,112']); ok(fs.existsSync(path.join(sa, '112/2.mp3')), 'اجرای دوباره فقط ناقص‌ها را کامل می‌کند')
} finally { srv.close(); fs.rmSync(tmp, { recursive: true, force: true }) }
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
