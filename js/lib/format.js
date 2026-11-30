const nf = new Intl.NumberFormat('fa-IR', { useGrouping: false })
export const fa = (n) => nf.format(n)
export function formatTime(s) {
  if (!Number.isFinite(s) || s < 0) s = 0
  const m = Math.floor(s / 60), r = Math.floor(s % 60)
  return `${m}:${String(r).padStart(2, '0')}`
}
export const clamp = (v, a, b) => Math.min(b, Math.max(a, v))
// حذف اعراب و یکسان‌سازی حروف عربی/فارسی برای تطبیق متن
const MARKS = /[ؐ-ًؚ-ٰٟۖ-ۭـ]/g
export function normalizeAr(s) {
  return String(s).replace(MARKS, '').replace(/[ٱأإآ]/g, 'ا').replace(/ى/g, 'ي').replace(/ی/g, 'ي').replace(/ک/g, 'ك').replace(/ة/g, 'ه')
}
/** اگر متن آیه با «بسم الله الرحمن الرحیم» شروع شود (در سوره‌ای غیر از فاتحه) آن را حذف می‌کند. */
export function stripBismillah(text) {
  const target = 'بسم الله الرحمن الرحيم'
  let norm = '', idx = []
  for (let i = 0; i < text.length; i++) { const c = normalizeAr(text[i]); if (c) { norm += c; idx.push(i) } }
  if (!norm.startsWith(target) || norm.length <= target.length) return text
  return text.slice(idx[target.length]).trimStart()
}
/** حذف نویسه‌های نامرئی (BOM ابتدای متن API). */
export const cleanText = (s) => String(s ?? '').replace(/[\uFEFF\u200B]/g, '')
/** ترجمه‌های API با حروف عربی (ك ي ى) می‌آیند؛ برای نمایش فارسی یکسان می‌شوند. */
export const faText = (s) => cleanText(s).replace(/ي/g, 'ی').replace(/ى/g, 'ی').replace(/ك/g, 'ک')
