// وضعیت سلامت قاریان (S19): data/reciters-status.json که tests/probe-reciters.mjs می‌سازد.  {v:1, checked:'ISO', status:{<id>:'ok'|'bad'}}
// نبودن فایل = همه «ناشناخته» (هیچ برچسبی). فقط وضعیت 'bad' برچسب «ناپایدار» می‌گیرد.
let cache
export function parseStatus(j) {
  if (!j || j.v !== 1 || !j.status || typeof j.status !== 'object') return null
  const status = {}; for (const [k, v] of Object.entries(j.status)) if (v === 'ok' || v === 'bad') status[k] = v
  return { checked: typeof j.checked === 'string' ? j.checked : '', status }
}
export async function loadReciterStatus(base = globalThis.__QN_BASE ?? '') {
  if (cache !== undefined) return cache
  try { const r = await fetch(`${base}/data/reciters-status.json`); cache = r.ok ? parseStatus(await r.json()) : null } catch { cache = null }
  return cache
}
export const isUnstable = (st, id) => st?.status?.[id] === 'bad'
