// تراز صوت سورهٔ حمد (S18-fix). نمونهٔ مشاهده‌شده (قاری پیش‌فرض، API): فهرست صوت سورهٔ ۱ «بدون بسم‌الله» شمرده شده
// (۷ آیه: الحمد … غیر المغضوب)، ولی متن (حفص با بسم‌الله = آیهٔ ۱) آیهٔ ۷ را «صراط الذین … الضالین» می‌شمارد. نتیجه: صوت آیهٔ k = متن آیهٔ k+1.
// نگاشت: آیهٔ ۱ (بسم‌الله) بدون صوت در فهرست API؛ آیهٔ k (۲..۶) = مورد k−1؛ آیهٔ ۷ = موردهای ۶ و ۷ پشت‌سرهم (audio و audio2).
// این رفتار با تنظیم «اصلاح تراز سورهٔ حمد» قابل خاموش‌کردن است (اگر قاری‌ای درست‌شمارش بود). خالص و قابل‌تست.

const arNorm = (t) => String(t || '').replace(/[\uFEFF\u064B-\u065F\u0670\u0640\u06D6-\u06ED]/g, '').replace(/[أإآٱ]/g, 'ا').replace(/ي/g, 'ی').replace(/ك/g, 'ک').replace(/\s+/g, ' ').trim()
/** از متن آیه‌های فهرست صوتی تشخیص می‌دهد این edition جابه‌جاست یا نه. true: مورد ۱ = «الحمد» (بدون بسم‌الله)؛ false: مورد ۱ = «بسم‌الله» (هم‌تراز متن)؛ null: متن کافی نیست. */
export function detectFatihaShift(items) {
  if (!Array.isArray(items)) return null
  const t = (n) => arNorm(items.find((x) => x.n === n)?.text)
  const a = t(1), b = t(7)
  if (a.startsWith('بسم')) return false
  if (a.startsWith('الحمد')) return true
  if (b.startsWith('صراط') || b.startsWith('صرط')) return false
  if (b.startsWith('غیر')) return true
  return null
}
// بازنویسی‌های تأییدشده با probe: {<editionId>: true|false}؛ از data/fatiha-align.json (اختیاری)
let overrides = {}
export function setFatihaOverrides(j) { overrides = j && j.v === 1 && j.shift && typeof j.shift === 'object' ? j.shift : {} }
export async function loadFatihaOverrides(base = globalThis.__QN_BASE ?? '') {
  try { const r = await fetch(`${base}/data/fatiha-align.json`); if (r.ok) setFatihaOverrides(await r.json()) } catch { /* اختیاری */ }
}
/** تصمیم نهایی برای یک قاری: بازنویسی دستی ← تشخیص از متن ← پیش‌فرض true (قاری پیش‌فرض تأییدشده جابه‌جاست). */
export function decideShift(reciter, items) {
  if (typeof overrides[reciter] === 'boolean') return overrides[reciter]
  return detectFatihaShift(items) ?? true
}

/** items خام یک edition صوتی → items هم‌تراز با متن. فقط برای سورهٔ ۱ با ۶ یا ۷ مورد؛ غیر از آن همان ورودی. */
export function alignAudioItems(s, items, { enabled = true, bismUrl = '', shift = true } = {}) {
  if (!enabled || !shift || s !== 1 || !Array.isArray(items) || (items.length !== 7 && items.length !== 6)) return items
  const by = new Map(items.map((x) => [x.n, x]))
  const g = (k) => by.get(k)?.audio || ''
  const out = [{ ...(by.get(1) || { n: 1, text: '' }), n: 1, audio: bismUrl || '', audio2: '', raw: 0 }]
  for (let n = 2; n <= 6; n++) out.push({ ...(by.get(n) || { text: '' }), n, audio: g(n - 1), audio2: '', raw: n - 1 })
  out.push({ ...(by.get(7) || { text: '' }), n: 7, audio: g(6), audio2: g(7), raw: 6, raw2: 7 })
  return out
}
