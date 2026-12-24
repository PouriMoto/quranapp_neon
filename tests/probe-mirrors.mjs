#!/usr/bin/env node
// سنجش منابع جایگزین صوت روی ماشین شما:  node tests/probe-mirrors.mjs  [--reciters ar.alafasy,ar.husary] [--out data/mirrors-status.json]
// برای هر قاری و هر منبع، آیهٔ ۱۱۲:۱ را (۲ کیلوبایت اول) می‌گیرد و فهرست منابع سالم را در data/mirrors-status.json می‌نویسد.
import fs from 'node:fs'; import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { MIRRORS } from '../js/data/audio-mirrors.js'
import { RECITERS } from '../js/data/reciters.js'
import { parseArgs, pool } from '../tools/lib/qapi.mjs'

/** خالص با fetch تزریقی: {ok:{<baseId>:[mirrorId…]}, detail:[{reciter,mirror,ok,why}]} */
export async function probeMirrors(reciters, fetchFn = fetch, { timeout = 15000 } = {}) {
  const jobs = reciters.flatMap((r) => MIRRORS.map((m) => ({ r, m })))
  const detail = await pool(jobs, 6, async ({ r, m }) => {
    const url = m.url(r, 112, 1); if (!url) return { reciter: r, mirror: m.id, ok: false, why: 'نگاشت ندارد' }
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), timeout)
    try {
      const res = await fetchFn(url, { headers: { range: 'bytes=0-2047' }, signal: ctl.signal })
      if (!(res.status === 200 || res.status === 206)) return { reciter: r, mirror: m.id, ok: false, why: 'HTTP ' + res.status }
      const n = (await res.arrayBuffer()).byteLength
      return n >= 1000 ? { reciter: r, mirror: m.id, ok: true } : { reciter: r, mirror: m.id, ok: false, why: `کوچک (${n}B)` }
    } catch (e) { return { reciter: r, mirror: m.id, ok: false, why: e.cause?.code || e.message } } finally { clearTimeout(t) }
  })
  const ok = {}; for (const d of detail) if (d.ok) (ok[d.reciter] ??= []).push(d.mirror)
  for (const r of reciters) ok[r] ??= []
  return { ok, detail }
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const a = parseArgs(process.argv.slice(2)), root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
  const out = a.out || path.join(root, 'data', 'mirrors-status.json')
  const reciters = typeof a.reciters === 'string' ? a.reciters.split(',') : RECITERS.filter((r) => r.everyayah || r.qcom).map((r) => r.id)
  const { ok, detail } = await probeMirrors(reciters)
  for (const d of detail) console.log(`${d.ok ? '✓' : '✗'} ${d.reciter.padEnd(26)} ${d.mirror.padEnd(10)} ${d.ok ? '' : d.why}`)
  const perMirror = Object.fromEntries(MIRRORS.map((m) => [m.id, detail.filter((d) => d.mirror === m.id && d.ok).length]))
  console.log('\nتعداد قاری سالم در هر منبع:', perMirror)
  fs.mkdirSync(path.dirname(out), { recursive: true })
  fs.writeFileSync(out, JSON.stringify({ v: 1, checked: new Date().toISOString(), ok }, null, 1)); console.log('→', out, '\nبعد: node tools/stamp-sw.mjs و commit/push.')
}
