// متن آمادهٔ کپی و اشتراک یک آیه. خالص (بدون DOM) تا در Node تست شود.
import { fa } from './format.js'

const ref = (surah, n) => `سوره ${surah} · آیه ${fa(n)}`

/** کپی: آیه + ترجمه + مرجع + لینک آیه. */
export function ayahCopyText({ surah, n, ar, tr, readUrl }) {
  return [`﴿ ${ar} ﴾`, tr || '', `📖 ${ref(surah, n)}`, readUrl ? `🔗 ${readUrl}` : ''].filter((x) => x !== '').join('\n\n')
}

/** اشتراک: متن عربی و فارسی در بخش‌های جدا، با نشان‌های تزئینی، مرجع و دو لینک (خواندن / شنیدن). */
export function ayahShareText({ surah, n, ar, tr, readUrl, listenUrl }) {
  const line = '✦ ───── ❖ ───── ✦'
  const parts = [line, `﴿ ${ar} ﴾`, line]
  if (tr) parts.push(`🌿 ترجمه\n«${tr}»`)
  parts.push(`📖 ${ref(surah, n)}`)
  if (listenUrl) parts.push(`🎧 شنیدن تلاوت این آیه:\n${listenUrl}`)
  if (readUrl) parts.push(`📜 خواندن در قرآن نئون:\n${readUrl}`)
  return parts.join('\n\n')
}
