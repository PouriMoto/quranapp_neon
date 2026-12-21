// جستجو (S9). ترجمه: GET /search/{q}?language=fa (قرارداد ✅). عربی: محلی روی متن ذخیره‌شدهٔ دستگاه (endpoint تازه نساخته‌ایم).
import { apiGet, ApiError } from './api.js'
import { parseSearchPayload, matchAyahs, normQuery, toArabicLetters, needsArabicRetry } from '../lib/search-utils.js'
import { CONFIG } from '../config.js'
import * as idb from '../lib/idb.js'
import { bundledSurah } from './bundle.js'

export const MAX_RESULTS = 500 // سقف نمایش (count واقعی جدا گزارش می‌شود)

async function fetchSearch(q, signal) {
  try { return parseSearchPayload(await apiGet(`/search/${encodeURIComponent(q)}?language=fa`, { signal, retries: 1 })) }
  catch (e) {
    // ⚠️ تأییدنشده: برخی APIهای مشابه برای «بدون نتیجه» 404 می‌دهند؛ آن را «صفر نتیجه» می‌گیریم نه خطا.
    if (e instanceof ApiError && e.status === 404) return { keyword: q, count: 0, items: [], editionName: '' }
    throw e
  }
}

/** جستجوی متن ترجمه با API. اگر نتیجه‌ای نبود و پرس‌وجو ی/ک فارسی داشت، یک بار با ي/ك عربی (شکل متن API) تکرار می‌شود. */
export async function searchTranslation(raw, { signal } = {}) {
  const q = normQuery(raw)
  let r = await fetchSearch(q, signal), usedQuery = q
  if (!r.items.length && needsArabicRetry(q)) {
    const alt = toArabicLetters(q)
    const r2 = await fetchSearch(alt, signal)
    if (r2.items.length) { r = r2; usedQuery = alt }
  }
  return { mode: 'tr', query: q, usedQuery, count: r.count, truncated: r.items.length > MAX_RESULTS, items: r.items.slice(0, MAX_RESULTS), editionName: r.editionName }
}

/** جستجوی محلی در متن عربی ذخیره‌شده در IndexedDB (هر سوره‌ای که قبلاً خوانده/دانلود شده). */
export async function searchArabicLocal(raw) {
  const q = normQuery(raw), prefix = CONFIG.ARABIC_EDITION + '|'
  const stored = new Map((await idb.entries('text')).filter(([k, v]) => typeof k === 'string' && k.startsWith(prefix) && Array.isArray(v?.items)).map(([k, v]) => [Number(k.split('|')[1]), v]))
  const items = []; let partial = 0, scanned = 0
  for (let s = 1; s <= 114; s++) {
    const rec = stored.get(s) ?? await bundledSurah(CONFIG.ARABIC_EDITION, s) // متن همراه اپ: جستجوی کامل بدون شبکه
    if (!rec) continue
    scanned++; if (!rec.complete) partial++
    for (const m of matchAyahs(rec.items, q)) items.push({ s, n: m.n, text: m.text, surahAr: '' })
  }
  return { mode: 'ar', query: q, usedQuery: q, count: items.length, truncated: items.length > MAX_RESULTS, items: items.slice(0, MAX_RESULTS), scanned, partial }
}
