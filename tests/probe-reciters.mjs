#!/usr/bin/env node
// بررسی سلامت قاریان با شبکهٔ واقعی (روی کامپیوتر شما؛ اگر لازم است VPN روشن باشد):
//   node tests/probe-reciters.mjs            → data/reciters-status.json
//   node tests/probe-reciters.mjs --api http://localhost:9999/v1 --limit 5 --out /tmp/x.json
// برای هر قاری: فهرست سورهٔ ۱۱۲ باید ۴ آیه با لینک صوت بدهد و ۲ کیلوبایت اول فایل اولین آیه قابل‌دریافت باشد.
import fs from 'node:fs'; import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseArgs, getApi, pool, vpnHint } from '../tools/lib/qapi.mjs'
import { ayahsOf, ayahItem, listOf } from '../js/data/normalize.js'
import { canonicalAudioId } from '../js/data/sources.js'
import { arabicName } from '../js/data/reciters.js'

const a = parseArgs(process.argv.slice(2)), api = a.api
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const out = a.out || path.join(root, 'data', 'reciters-status.json')

export async function probeOne(id, api) {
  try {
    const j = await getApi(`/surah/112/${id}`, { api, retries: 2, timeout: 20000 })
    const items = ayahsOf(j).map((x, i) => ayahItem(x, i))
    if (items.length !== 4 || items.some((x) => !x.audio)) return { ok: false, why: `فهرست ناقص (${items.length} آیه)` }
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), 20000)
    try {
      const r = await fetch(items[0].audio, { headers: { range: 'bytes=0-2047' }, signal: ctl.signal })
      if (!(r.status === 200 || r.status === 206)) return { ok: false, why: 'HTTP ' + r.status }
      const n = (await r.arrayBuffer()).byteLength
      return n >= 1000 ? { ok: true } : { ok: false, why: `فایل خیلی کوچک (${n} بایت)` }
    } finally { clearTimeout(t) }
  } catch (e) { return { ok: false, why: e.message || String(e) } }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const all = listOf(await getApi('/edition/', { api, retries: 3 }))
    let ids = [...new Set(all.filter((e) => e.format === 'audio' && (!e.language || e.language === 'ar')).map((e) => canonicalAudioId(e.identifier)).filter(Boolean))]
    if (a.limit) ids = ids.slice(0, +a.limit)
    console.log(`${ids.length} قاری؛ بررسی…`)
    const status = {}; let bad = 0
    await pool(ids, +a.concurrency || 4, async (id) => {
      const r = await probeOne(id, api); status[id] = r.ok ? 'ok' : 'bad'; if (!r.ok) bad++
      console.log(`${r.ok ? '✓' : '✗'} ${id}  ${arabicName(id, '')}${r.ok ? '' : '  ← ' + r.why}`)
    })
    fs.mkdirSync(path.dirname(out), { recursive: true })
    fs.writeFileSync(out, JSON.stringify({ v: 1, checked: new Date().toISOString(), status }, null, 1))
    console.log(`\n${ids.length - bad} سالم، ${bad} ناپایدار → ${out}\nبعد: node tools/stamp-sw.mjs  و commit/push.`)
  } catch (e) { console.error('❌ ' + e.message + vpnHint(e)); process.exit(1) }
}
