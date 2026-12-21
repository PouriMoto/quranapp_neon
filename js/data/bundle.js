// متن همراه اپ (S18): data/text-<edition>.json  =  { v:1, edition, name?, s: [ [متن آیهٔ ۱ سورهٔ ۱…], … ۱۱۴ سوره ] }
// با tools/fetch-quran-text.mjs ساخته می‌شود. اگر فایل نباشد/نامعتبر باشد، اپ مثل قبل از API و IndexedDB می‌خواند.
import { AYAH_COUNTS } from './surah-static.js'

export const EDITION_RE = /^[A-Za-z0-9_.-]{1,80}$/

/** اعتبارسنجی ساختار بسته؛ {ok:true, edition, name, s} یا {ok:false, error}. خالص (قابل تست در Node). */
export function parseBundle(json, expectEdition) {
  if (!json || typeof json !== 'object' || json.v !== 1) return { ok: false, error: 'ساختار/نسخهٔ فایل نامعتبر' }
  if (typeof json.edition !== 'string' || !EDITION_RE.test(json.edition)) return { ok: false, error: 'شناسهٔ edition نامعتبر' }
  if (expectEdition && json.edition !== expectEdition) return { ok: false, error: 'edition با نام فایل نمی‌خواند' }
  if (!Array.isArray(json.s) || json.s.length !== 114) return { ok: false, error: 'باید ۱۱۴ سوره باشد' }
  for (let i = 0; i < 114; i++) {
    const a = json.s[i]
    if (!Array.isArray(a) || a.length !== AYAH_COUNTS[i]) return { ok: false, error: `سورهٔ ${i + 1}: تعداد آیه ${a?.length} به‌جای ${AYAH_COUNTS[i]}` }
    if (a.some((t) => typeof t !== 'string' || !t.trim())) return { ok: false, error: `سورهٔ ${i + 1}: آیهٔ خالی/نامعتبر` }
  }
  return { ok: true, edition: json.edition, name: typeof json.name === 'string' ? json.name : '', s: json.s }
}

/** ساخت فایل بسته از تابع دریافت سوره: getSurah(s) → ['متن آیه ۱', …]. (برای اسکریپت‌های tools و تست) */
export async function buildBundle(edition, getSurah, { name = '', onProgress } = {}) {
  const s = []
  for (let i = 1; i <= 114; i++) { s.push(await getSurah(i)); onProgress?.(i) }
  const json = { v: 1, edition, name, s }
  const chk = parseBundle(json, edition)
  if (!chk.ok) throw new Error(chk.error)
  return json
}

const loaded = new Map() // edition → Promise<{s}|null>
export const bundleUrl = (edition, base = '') => `${base}/data/text-${edition}.json`

/** بارگیری یک بار در هر نشست؛ نبودن فایل = null (بدون خطا). */
export function loadBundle(edition, base = globalThis.__QN_BASE ?? '') {
  if (!EDITION_RE.test(String(edition))) return Promise.resolve(null)
  if (!loaded.has(edition)) {
    loaded.set(edition, (async () => {
      try {
        const r = await fetch(bundleUrl(edition, base))
        if (!r.ok || !/json|text/.test(r.headers.get('content-type') || 'json')) return null
        const p = parseBundle(await r.json(), edition)
        return p.ok ? p : null
      } catch { return null }
    })())
  }
  return loaded.get(edition)
}
export const resetBundleCache = () => loaded.clear()

/** رکورد هم‌شکل readStored: {items:[{n,text,audio:''}], total, complete:true} یا null. */
export async function bundledSurah(edition, s) {
  const b = await loadBundle(edition)
  const arr = b?.s?.[s - 1]
  return arr ? { items: arr.map((text, i) => ({ n: i + 1, text, audio: '' })), total: arr.length, complete: true, bundled: true } : null
}
export async function bundledEditions(list) {
  const out = []; for (const e of list) if (await loadBundle(e)) out.push(e)
  return out
}
