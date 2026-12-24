#!/usr/bin/env node
// نمونه صوت همراه اپ (پخش بدون اینترنت/VPN): assets/audio/sample/<surah>/<ayah>.mp3 + manifest.json
//   node tools/fetch-sample-audio.mjs                          ← عبدالباسط، سوره‌های ۱ و ۱۱۲
//   node tools/fetch-sample-audio.mjs --surahs 1,112,113,114 --reciter ar.abdulbasitmurattal.hafs
//   سرور جایگزین: node tools/fetch-sample-audio.mjs --api https://api.alquran.cloud/v1 --reciter ar.abdulbasitmurattal --as-reciter ar.abdulbasitmurattal.hafs
//   node tools/fetch-sample-audio.mjs --verify
// گزینه‌ها: --out assets/audio/sample  --api …  --name "عبدالباسط (مرتل)"
// نکته: سورهٔ ۱ هم «بسم‌الله» آغاز سوره‌ها را آفلاین می‌کند. حجم کل را کم نگه دارید (چند مگابایت).
import { fileURLToPath } from 'node:url'
import fs from 'node:fs'; import path from 'node:path'
import { parseArgs, DEFAULT_API, getWithRetry, pool, vpnHint } from './lib/qapi.mjs'
import { ayahsOf, ayahItem } from '../js/data/normalize.js'
import { AYAH_COUNTS } from '../js/data/surah-static.js'
import { parseSampleManifest } from '../js/data/sample-audio.js'

const a = parseArgs(process.argv.slice(2)); const RT = Number.isFinite(+a.retries) && a.retries !== true ? +a.retries : 4
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const out = path.resolve(root, a.out || 'assets/audio/sample'), api = a.api || DEFAULT_API
const reciter = a.reciter || 'ar.abdulbasitmurattal.hafs'
const surahs = String(a.surahs || '1,112').split(',').map(Number).filter((s) => Number.isInteger(s) && s >= 1 && s <= 114)
const mf = path.join(out, 'manifest.json')

function verify() {
  if (!fs.existsSync(mf)) { console.error('manifest.json نیست'); return 1 }
  const m = parseSampleManifest(JSON.parse(fs.readFileSync(mf, 'utf8'))); if (!m) { console.error('❌ manifest نامعتبر'); return 1 }
  let bad = 0, bytes = 0
  for (const [s, c] of Object.entries(m.surahs)) for (let n = 1; n <= c; n++) {
    const f = path.join(out, s, `${n}.${m.ext}`)
    if (!fs.existsSync(f) || fs.statSync(f).size < 500) { console.error('❌ ناقص:', f); bad++ } else bytes += fs.statSync(f).size
  }
  console.log(bad ? `❌ ${bad} فایل ناقص` : `✅ نمونهٔ صوت سالم (${(bytes / 1048576).toFixed(2)} MB، سوره‌های ${Object.keys(m.surahs).join('، ')})`)
  return bad ? 1 : 0
}
if (a.verify) process.exit(verify())
if (!surahs.length) { console.error('--surahs نامعتبر'); process.exit(2) }
if (!/^[A-Za-z0-9_.-]{1,80}$/.test(reciter)) { console.error('شناسهٔ قاری نامعتبر'); process.exit(2) }
fs.mkdirSync(out, { recursive: true })
const manifest = { v: 1, reciter: a['as-reciter'] || reciter, name: a.name || '', ext: 'mp3', surahs: {} }
try {
  for (const s of surahs) {
    const j = await getWithRetry(`${api}/surah/${s}/${reciter}`, { retries: RT })
    const items = ayahsOf(j).map((x, i) => ayahItem(x, i))
    if (items.length !== AYAH_COUNTS[s - 1] || items.some((x) => !x.audio)) throw new Error(`سورهٔ ${s}: فهرست صوت ناقص (${items.length} آیه، ${items.filter((x) => x.audio).length} لینک)`)
    fs.mkdirSync(path.join(out, String(s)), { recursive: true })
    let n = 0
    await pool(items, 3, async (it) => {
      const f = path.join(out, String(s), `${it.n}.mp3`)
      if (!fs.existsSync(f) || fs.statSync(f).size < 500) fs.writeFileSync(f, await getWithRetry(it.audio, { as: 'buf', retries: RT }))
      process.stdout.write(`\r  سورهٔ ${s}: ${++n}/${items.length} `)
    })
    manifest.surahs[s] = items.length; console.log('✓')
  }
  // صوت «بسم‌الله»: فهرست صوت API سورهٔ حمد معمولاً بسم‌الله ندارد، پس جدا می‌گیریم (آدرس پیش‌فرض تأییدنشده است؛ با --bismillah-url عوضش کنید)
  const bu = typeof a['bismillah-url'] === 'string' ? a['bismillah-url'] : 'https://everyayah.com/data/Abdul_Basit_Murattal_192kbps/001001.mp3'
  try {
    const buf = await getWithRetry(bu, { as: 'buf', retries: RT })
    if (buf.length < 2000 || buf.length > 600000) throw new Error('حجم نامعتبر: ' + buf.length)
    fs.writeFileSync(path.join(out, 'bismillah.mp3'), buf); manifest.bismillah = 'bismillah.mp3'; console.log('✓ bismillah.mp3')
  } catch (e) { console.warn(`⚠️ بسم‌الله دریافت نشد (${e.message}). فایل mp3 را دستی در ${path.join(out, 'bismillah.mp3')} بگذارید و "bismillah":"bismillah.mp3" را در manifest.json اضافه کنید، یا --bismillah-url <آدرس> بدهید.`) }
  fs.writeFileSync(mf, JSON.stringify(manifest, null, 1))
  process.exitCode = verify()
  console.log('\nمرحلهٔ بعد: node tools/stamp-sw.mjs  سپس commit/push.')
} catch (e) { console.error(`\n❌ ${e.message}${vpnHint(e)}\n(فایل‌های گرفته‌شده می‌مانند؛ دوباره اجرا کنید.)`); process.exit(1) }
