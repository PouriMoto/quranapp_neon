// کمک‌های مشترک اسکریپت‌های tools (Node ≥ 18). روی کامپیوتر خودتان اجرا شوند؛ اگر API فیلتر است VPN سیستم را روشن کنید.
import dns from 'node:dns'
import { sourcesFor, pathFor } from '../../js/data/sources.js'
dns.setDefaultResultOrder('ipv4first') // Node گاهی روی IPv6 ۲۵ ثانیه معطل می‌ماند (ویندوز/ایران)
export function parseArgs(argv) {
  const o = {}
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]; if (!a.startsWith('--')) continue
    const [k, v] = a.slice(2).split('=')
    o[k] = v ?? (argv[i + 1] && !argv[i + 1].startsWith('--') ? argv[++i] : true)
  }
  return o
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms))
export function vpnHint(e) {
  const m = String(e?.cause?.code || e?.cause?.message || e?.message || e)
  return /ENOTFOUND|bad port|ECONNRESET|ECONNREFUSED|ETIMEDOUT|EAI_AGAIN|fetch failed|timeout|abort|HTTP (403|451)/i.test(m)
    ? '\n⚠️  به نظر می‌رسد API در دسترس نیست. اگر در ایران هستید VPN (کل سیستم) را روشن کنید و دوباره اجرا کنید؛ اسکریپت از همان‌جا ادامه می‌دهد.' : ''
}
export async function getWithRetry(url, { retries = 4, timeout = 25000, as = 'json' } = {}) {
  let last
  for (let i = 0; i <= retries; i++) {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), timeout)
    try {
      const r = await fetch(url, { signal: ctl.signal, headers: as === 'json' ? { accept: 'application/json' } : {} })
      if (!r.ok) { last = new Error('HTTP ' + r.status); if (r.status < 500 && r.status !== 429) throw last }
      else return as === 'json' ? await r.json() : Buffer.from(await r.arrayBuffer())
    } catch (e) { last = e; if (/HTTP 4(?!29)/.test(e.message)) throw e } finally { clearTimeout(t) }
    await sleep(800 * 2 ** i)
  }
  throw last
}
/** GET از اولین منبعی که جواب بدهد (ترتیب: js/data/sources.js). با --api فقط همان پایگاه و مسیر بدون تبدیل. */
let lastSrc = ''
export async function getApi(path, { api, retries = 3, timeout = 25000 } = {}) {
  if (api) return getWithRetry(api + path, { retries, timeout })
  let first
  for (const src of sourcesFor(path)) {
    try {
      const j = await getWithRetry(src.base + pathFor(src, path), { retries: Math.min(retries, 2), timeout })
      if (lastSrc !== src.id) { console.log(`↳ منبع: ${src.name}`); lastSrc = src.id }
      return j
    } catch (e) { first ??= e; console.warn(`⚠️  ${src.name}: ${e.cause?.code || e.message} → منبع بعدی`) }
  }
  throw first
}
/** اجرای تابع روی فهرست با هم‌زمانی محدود؛ ترتیب نتیجه حفظ می‌شود. */
export async function pool(items, n, fn) {
  const out = new Array(items.length); let i = 0
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => { while (i < items.length) { const k = i++; out[k] = await fn(items[k], k) } }))
  return out
}
