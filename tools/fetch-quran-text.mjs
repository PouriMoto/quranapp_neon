#!/usr/bin/env node
// متن کامل قرآن (و ترجمه) را از API می‌گیرد و فایل‌های همراه اپ را می‌سازد: data/text-<edition>.json
//   node tools/fetch-quran-text.mjs                       ← quran-simple + fa.fooladvand
//   node tools/fetch-quran-text.mjs --editions quran-simple,fa.makarem
//   node tools/fetch-quran-text.mjs --verify              ← فقط اعتبارسنجی فایل‌های موجود
// گزینه‌ها: --out data  --api https://api.quranhub.com/v1  --concurrency 3
// ادامه‌پذیر: سوره‌های گرفته‌شده در data/.partial-<edition>.json می‌ماند و در اجرای بعد دوباره گرفته نمی‌شود.
import { fileURLToPath } from 'node:url'
import fs from 'node:fs'; import path from 'node:path'
import { parseArgs, DEFAULT_API, getWithRetry, pool, vpnHint } from './lib/qapi.mjs'
import { ayahsOf, ayahItem } from '../js/data/normalize.js'
import { AYAH_COUNTS } from '../js/data/surah-static.js'
import { parseBundle, buildBundle } from '../js/data/bundle.js'

const a = parseArgs(process.argv.slice(2)); const RT = Number.isFinite(+a.retries) && a.retries !== true ? +a.retries : 4
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const out = path.resolve(root, a.out || 'data'), api = a.api || DEFAULT_API, conc = Math.max(1, Math.min(6, +a.concurrency || 3))
const editions = String(a.editions || 'quran-simple,fa.fooladvand').split(',').map((x) => x.trim()).filter(Boolean)
fs.mkdirSync(out, { recursive: true })
const clean = (t) => String(t ?? '').replace(/^\uFEFF/, '').trim()

if (a.verify) {
  let bad = 0
  for (const f of fs.readdirSync(out).filter((x) => /^text-.+\.json$/.test(x))) {
    const ed = f.slice(5, -5); const r = parseBundle(JSON.parse(fs.readFileSync(path.join(out, f), 'utf8')), ed)
    console.log((r.ok ? '✅ ' : '❌ ') + f + (r.ok ? ` (${(fs.statSync(path.join(out, f)).size / 1024).toFixed(0)} KB)` : ' — ' + r.error)); if (!r.ok) bad++
  }
  process.exit(bad ? 1 : 0)
}

for (const ed of editions) {
  if (!/^[A-Za-z0-9_.-]{1,80}$/.test(ed)) { console.error('شناسهٔ edition نامعتبر:', ed); process.exit(2) }
  const partialFile = path.join(out, `.partial-${ed}.json`)
  const part = fs.existsSync(partialFile) ? JSON.parse(fs.readFileSync(partialFile, 'utf8')) : {}
  let done = Object.keys(part).length
  console.log(`\n▶ ${ed}: ${done ? `ادامه (${done} از ۱۱۴ سوره از قبل گرفته شده)` : 'شروع'}`)
  const getSurah = async (s) => {
    if (part[s]) return part[s]
    const j = await getWithRetry(`${api}/surah/${s}/${ed}`, { retries: RT })
    const texts = ayahsOf(j).map((x, i) => clean(ayahItem(x, i).text))
    if (texts.length !== AYAH_COUNTS[s - 1]) throw new Error(`سورهٔ ${s}: ${texts.length} آیه آمد، انتظار ${AYAH_COUNTS[s - 1]}`)
    part[s] = texts; fs.writeFileSync(partialFile, JSON.stringify(part)); process.stdout.write(`\r  سوره ${String(++done).padStart(3)} / ۱۱۴ `)
    return texts
  }
  try {
    // buildBundle ترتیبی است؛ برای سرعت اول موازی می‌گیریم (حداکثر conc)، سپس buildBundle از کش می‌خواند
    await pool(Array.from({ length: 114 }, (_, i) => i + 1), conc, getSurah)
    const json = await buildBundle(ed, getSurah, { name: a.name || '' })
    const file = path.join(out, `text-${ed}.json`)
    fs.writeFileSync(file, JSON.stringify(json)); fs.rmSync(partialFile, { force: true })
    console.log(`\n✅ ${file} (${(fs.statSync(file).size / 1024).toFixed(0)} KB)`)
  } catch (e) { console.error(`\n❌ ${ed}: ${e.message}${vpnHint(e)}\n(پیشرفت ذخیره شد؛ دوباره اجرا کنید.)`); process.exit(1) }
}
console.log('\nمرحلهٔ بعد: node tools/stamp-sw.mjs  سپس commit/push (فایل‌های data/ هم باید در مخزن باشند).')
