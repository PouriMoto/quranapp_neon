// تراز صوت سورهٔ حمد (S18-fix). نمونهٔ مشاهده‌شده (قاری پیش‌فرض، API): فهرست صوت سورهٔ ۱ «بدون بسم‌الله» شمرده شده
// (۷ آیه: الحمد … غیر المغضوب)، ولی متن (حفص با بسم‌الله = آیهٔ ۱) آیهٔ ۷ را «صراط الذین … الضالین» می‌شمارد. نتیجه: صوت آیهٔ k = متن آیهٔ k+1.
// نگاشت: آیهٔ ۱ (بسم‌الله) بدون صوت در فهرست API؛ آیهٔ k (۲..۶) = مورد k−1؛ آیهٔ ۷ = موردهای ۶ و ۷ پشت‌سرهم (audio و audio2).
// این رفتار با تنظیم «اصلاح تراز سورهٔ حمد» قابل خاموش‌کردن است (اگر قاری‌ای درست‌شمارش بود). خالص و قابل‌تست.

/** items خام یک edition صوتی → items هم‌تراز با متن. فقط برای سورهٔ ۱ با ۶ یا ۷ مورد؛ غیر از آن همان ورودی. */
export function alignAudioItems(s, items, { enabled = true, bismUrl = '' } = {}) {
  if (!enabled || s !== 1 || !Array.isArray(items) || (items.length !== 7 && items.length !== 6)) return items
  const by = new Map(items.map((x) => [x.n, x]))
  const g = (k) => by.get(k)?.audio || ''
  const out = [{ ...(by.get(1) || { n: 1, text: '' }), n: 1, audio: bismUrl || '', audio2: '', raw: 0 }]
  for (let n = 2; n <= 6; n++) out.push({ ...(by.get(n) || { text: '' }), n, audio: g(n - 1), audio2: '', raw: n - 1 })
  out.push({ ...(by.get(7) || { text: '' }), n: 7, audio: g(6), audio2: g(7), raw: 6, raw2: 7 })
  return out
}
