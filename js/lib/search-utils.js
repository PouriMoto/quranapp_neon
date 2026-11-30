// ابزارهای خالصِ جستجو (بدون DOM/شبکه) تا در Node تست شوند.
// قرارداد: docs/api-contract.md → GET /search/{q}?language=fa  (S9)
import { cleanText } from './format.js'

export const MIN_QUERY = 2
export const MAX_QUERY = 80
// اعراب و کشیده (هم‌دامنه با normalizeAr در format.js)
const MARKS = /[ؐ-ًؚ-ٰٟۖ-ۭـ]/

/** پاک‌سازی ورودی: نویسه‌های نامرئی، فاصله‌های تکراری، حداکثر طول. */
export const normQuery = (q) => cleanText(q).replace(/\s+/g, ' ').trim().slice(0, MAX_QUERY)

const FOLD = { 'ي': 'ی', 'ى': 'ی', 'ك': 'ک', 'ة': 'ه', 'ٱ': 'ا', 'أ': 'ا', 'إ': 'ا', 'آ': 'ا', 'ۀ': 'ه', '‌': ' ', '‍': '' }
/** یکسان‌سازی برای تطبیق: اعراب حذف، ی/ک عربی→فارسی، همزه‌دارها→ا، نیم‌فاصله→فاصله. نقشهٔ اندیس به متن اصلی برمی‌گرداند. */
// dagger=true: الف خنجری (U+0670) به «ا» تبدیل می‌شود (متن عثمانی «ٱلصَّـٰبِرِين» ↔ املای رایج «الصابرین»)؛ وگرنه حذف می‌شود («رحمٰن» ↔ «رحمن»).
export function fold(s, dagger = false) {
  const src = cleanText(s); let norm = ''; const idx = []
  for (let i = 0; i < src.length; i++) {
    const c = src[i]
    if (dagger && c === '\u0670') { norm += 'ا'; idx.push(i); continue }
    if (MARKS.test(c)) continue
    const f = FOLD[c] ?? c
    if (f === '') continue
    norm += f.toLowerCase(); idx.push(i)
  }
  return { norm, idx }
}
export const foldText = (s) => fold(s).norm

/** تکه‌های متن برای هایلایت: [{t, hit}] — تطبیق بدون حساسیت به اعراب/ی‌ک. */
export function highlightSegments(text, query) {
  const src = String(text ?? ''), q = foldText(normQuery(query))
  if (!q) return [{ t: src, hit: false }]
  let spans = []
  for (const dagger of [false, true]) {
    const { norm, idx } = fold(src, dagger); spans = []
    for (let from = 0; ;) {
      const i = norm.indexOf(q, from); if (i < 0) break
      spans.push([idx[i], idx[i + q.length - 1] + 1]); from = i + q.length
    }
    if (spans.length) break
  }
  if (!spans.length) return [{ t: src, hit: false }]
  // اعراب پس از آخرین حرفِ تطبیق هم داخل هایلایت بیاید
  const out = []; let pos = 0
  for (let [a, b] of spans) {
    while (b < src.length && MARKS.test(src[b])) b++
    if (a > pos) out.push({ t: src.slice(pos, a), hit: false })
    out.push({ t: src.slice(a, b), hit: true }); pos = b
  }
  if (pos < src.length) out.push({ t: src.slice(pos), hit: false })
  return out
}

/** حروف فارسی ی/ک → عربی (متن ترجمه‌های API با ي/ك می‌آید؛ تأییدنشده که جستجوی سرور حساس باشد). */
export const toArabicLetters = (q) => String(q).replace(/ی/g, 'ي').replace(/ک/g, 'ك')
export const needsArabicRetry = (q) => /[یک]/.test(q)
/** آیا پرس‌وجو نشانهٔ عربی دارد؟ (اعراب یا حروف خاص عربی) → پیشنهاد جستجوی متن عربی. */
export const looksArabic = (q) => /[ؐ-ًؚ-ٰٟۖ-ۭةٱأإىيك]/.test(q)

/** پاسخ /search → {keyword, count, items:[{s,n,text,surahAr}], editionName}. ساختار تحمل‌پذیر؛ ردیف نامعتبر و تکراری حذف می‌شود. */
export function parseSearchPayload(payload) {
  const d = payload?.data ?? payload ?? {}
  const arr = Array.isArray(d) ? d : Array.isArray(d.ayahs) ? d.ayahs : Array.isArray(d.matches) ? d.matches : []
  const seen = new Set(), items = []
  for (const a of arr) {
    const s = Number(a?.surah?.number ?? a?.surah ?? a?.surahNumber), n = Number(a?.numberInSurah ?? a?.number_in_surah ?? a?.ayahNumber)
    if (!Number.isInteger(s) || s < 1 || s > 114 || !Number.isInteger(n) || n < 1) continue
    const k = s + ':' + n; if (seen.has(k)) continue; seen.add(k)
    items.push({ s, n, text: cleanText(a?.text ?? ''), surahAr: typeof a?.surah?.name === 'string' ? a.surah.name : '' })
  }
  const count = Number.isFinite(Number(d.count)) && Number(d.count) >= items.length ? Number(d.count) : items.length
  return { keyword: String(d.keyword ?? ''), count, items, editionName: String(d.edition?.name ?? d.edition?.englishName ?? '') }
}

/** جستجوی محلی در فهرست آیات [{n,text}] یک سوره → [{n,text}] به ترتیب آیه. */
export function matchAyahs(items, query) {
  const q = foldText(normQuery(query)); if (!q) return []
  return items.filter((it) => fold(it.text).norm.includes(q) || fold(it.text, true).norm.includes(q)).map((it) => ({ n: it.n, text: cleanText(it.text) }))
}

/** بازهٔ نمایش: چند نتیجه در هر صفحه. */
export const PAGE = 20
