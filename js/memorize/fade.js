// محو تدریجی آیه (S15) — خالص و قابل تست. پشتیبان «کمک‌چرخ‌ها»ست: هرچه آیه بهتر حفظ شده، کلمه‌های بیشتری محو می‌شود.
// سطح‌ها: light (≈۳۰٪ کلمات محو) ← half (≈۶۰٪) ← letters (فقط حرف اول هر کلمه) ← none (هیچ متنی).
// مجموعهٔ کلمات محو برای هر آیه پایدار است (بذر از کلید آیه) و سطح بالاتر ⊇ سطح پایین‌تر.
export const FADE_LEVELS = ['light', 'half', 'letters', 'none']
export const FADE_RATIO = { light: 0.3, half: 0.6 }
const MARKS = /[ؐ-ًؚ-ٰٟۖ-ۭـ]/

/** سطح پیش‌فرض: آیهٔ تازه کم‌محو؛ مرور بر پایهٔ جعبه؛ «نتوانستم» دوباره یک پله آسان‌تر. */
export function defaultLevel(kind, rec, retry = false) {
  let i = kind === 'new' ? 0 : (rec?.box ?? 0) <= 1 ? 1 : (rec?.box ?? 0) <= 3 ? 2 : 3
  if (retry) i = Math.max(0, i - 1)
  return FADE_LEVELS[i]
}
export const stepLevel = (level, d) => FADE_LEVELS[Math.min(FADE_LEVELS.length - 1, Math.max(0, FADE_LEVELS.indexOf(level) + d))]
export const splitWords = (text) => String(text ?? '').split(/\s+/).filter(Boolean)

function seeded(key) { // mulberry32 روی هش کلید
  let h = 2166136261
  for (let i = 0; i < key.length; i++) { h ^= key.charCodeAt(i); h = Math.imul(h, 16777619) }
  let a = h >>> 0
  return () => { a = (a + 0x6D2B79F5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296 }
}
/** ترتیب پایدار کلمه‌ها برای محو شدن (تصادفیِ بذردار). */
export function fadeOrder(key, n) {
  const r = seeded(key), idx = Array.from({ length: n }, (_, i) => i)
  for (let i = n - 1; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [idx[i], idx[j]] = [idx[j], idx[i]] }
  return idx
}
/** اندیس کلمه‌های محو در این سطح. letters/none: همه. حداقل یک کلمه (اگر کلمه‌ای باشد). */
export function hiddenIndices(key, n, level) {
  if (n <= 0) return new Set()
  if (level === 'letters' || level === 'none') return new Set(Array.from({ length: n }, (_, i) => i))
  const k = Math.min(n, Math.max(1, Math.ceil(n * (FADE_RATIO[level] ?? 0))))
  return new Set(fadeOrder(key, n).slice(0, k))
}
/** حرف اول کلمه با اعرابِ همراهش (حرف + علامت‌های بعدی). */
export function firstLetter(word) {
  const cs = [...word]; let out = cs[0] ?? ''
  for (let i = 1; i < cs.length && MARKS.test(cs[i]); i++) out += cs[i]
  return out
}
/** نمای نهایی: [{i, text, state}] — state: shown | hidden | letter | revealed. revealed: Set اندیس‌هایی که کاربر لمس کرده. */
export function fadeView(words, key, level, revealed = new Set()) {
  const hid = hiddenIndices(key, words.length, level)
  return words.map((w, i) => {
    if (!hid.has(i)) return { i, text: w, state: 'shown' }
    if (revealed.has(i)) return { i, text: w, state: 'revealed' }
    return level === 'letters' ? { i, text: firstLetter(w), state: 'letter', len: [...w].filter((c) => !MARKS.test(c)).length } : { i, text: '', state: 'hidden', len: [...w].filter((c) => !MARKS.test(c)).length }
  })
}
