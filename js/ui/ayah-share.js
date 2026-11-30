// برگهٔ «اشتراک آیه»: پیش‌نمایش متن جذاب (عربی و فارسی جدا) + لینک خواندن + لینک شنیدن.
import { h, icon } from '../lib/dom.js'
import { ayahShareText } from '../lib/ayah-text.js'
import { surahUrl, ayahListenUrl, shareText, copyText } from '../lib/share.js'
import { openSheet } from './sheet.js'

export function openAyahShare({ surahName, s, n, ar, tr }) {
  const readUrl = surahUrl(s, n), listenUrl = ayahListenUrl(s, n)
  const text = ayahShareText({ surah: surahName, n, ar, tr, readUrl, listenUrl })
  const body = h('div', { class: 'sheet__body' },
    h('pre', { class: 'share-preview', dir: 'rtl' }, text),
    h('div', { class: 'row-actions' },
      h('button', { type: 'button', class: 'btn', onclick: () => shareText(text, `سوره ${surahName} · آیه ${n}`) }, icon('share-2', 18), 'اشتراک‌گذاری'),
      h('button', { type: 'button', class: 'btn secondary', onclick: () => copyText(text, 'متن اشتراک کپی شد') }, icon('copy', 18), 'کپی متن')),
    h('div', { class: 'row-actions' },
      h('button', { type: 'button', class: 'btn secondary small', onclick: () => copyText(readUrl, 'لینک آیه کپی شد') }, icon('link', 16), 'کپی لینک آیه'),
      h('button', { type: 'button', class: 'btn secondary small', onclick: () => copyText(listenUrl, 'لینک شنیدن کپی شد') }, icon('headphones', 16), 'کپی لینک شنیدن')),
    h('p', { class: 'note' }, 'هر کس لینک «شنیدن» را باز کند، مستقیم به همین آیه می‌رسد و با یک لمس تلاوتش را می‌شنود.'))
  return openSheet('اشتراک آیه', body)
}
