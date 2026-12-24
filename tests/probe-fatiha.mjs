#!/usr/bin/env node
// تراز صوت حمد روی ماشین شما:
//   node tests/probe-fatiha.mjs                 → فقط قاری پیش‌فرض (یا شناسهٔ دلخواه به‌عنوان آرگومان)
//   node tests/probe-fatiha.mjs --all           → همهٔ قاری‌ها + نوشتن data/fatiha-align.json
// تشخیص از «متن» آیه‌های فهرست صوتی است: مورد ۱ «بسم‌الله» = هم‌تراز؛ «الحمد…» = جابه‌جا (اپ تصحیح می‌کند).
import fs from 'node:fs'; import path from 'node:path'; import { fileURLToPath } from 'node:url'
import { parseArgs, getApi, pool } from '../tools/lib/qapi.mjs'
import { ayahsOf, ayahItem, listOf } from '../js/data/normalize.js'
import { canonicalAudioId } from '../js/data/sources.js'
import { detectFatihaShift } from '../js/data/audio-align.js'
const argv = process.argv.slice(2), a = parseArgs(argv), api = a.api
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const one = async (ed) => {
  const j = await getApi(`/surah/1/${ed}`, { api, retries: 2 }), items = ayahsOf(j).map((x, i) => ayahItem(x, i))
  return { ed, items, shift: detectFatihaShift(items) }
}
if (a.all) {
  const eds = [...new Set(listOf(await getApi('/edition/', { api, retries: 3 })).filter((e) => e.format === 'audio' && (!e.language || e.language === 'ar')).map((e) => canonicalAudioId(e.identifier)))]
  const shift = {}, rows = await pool(eds, 4, async (ed) => { try { return await one(ed) } catch (e) { return { ed, err: e.message } } })
  for (const r of rows) {
    if (r.err) { console.log('✗', r.ed, r.err); continue }
    console.log(r.shift === true ? 'جابه‌جا ' : r.shift === false ? 'هم‌تراز ' : 'نامشخص ', r.ed.padEnd(34), r.items.length + ' مورد', '|', (r.items[0]?.text || '').slice(0, 30))
    if (typeof r.shift === 'boolean') shift[r.ed] = r.shift
  }
  const out = a.out || path.join(root, 'data', 'fatiha-align.json'); fs.mkdirSync(path.dirname(out), { recursive: true })
  fs.writeFileSync(out, JSON.stringify({ v: 1, checked: new Date().toISOString(), shift }, null, 1)); console.log('→', out, '\nبعد: node tools/stamp-sw.mjs و commit/push.')
} else {
  const ed = argv.find((x) => !x.startsWith('--')) || 'ar.abdulbasitmurattal.hafs', r = await one(ed)
  console.log(`${ed}: ${r.items.length} مورد؛ تشخیص: ${r.shift === true ? 'جابه‌جا (مورد ۱ = الحمد)' : r.shift === false ? 'هم‌تراز (مورد ۱ = بسم‌الله)' : 'نامشخص'}`)
  for (const x of r.items) console.log(' ', x.n, x.audio, '|', x.text.slice(0, 40))
}
