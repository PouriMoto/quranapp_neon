import { h, icon, $$ } from '../lib/dom.js'
import { fa } from '../lib/format.js'
import { loadSurahs } from '../data/surahs.js'
import { getLast } from '../state/progress.js'
import { loadFavs, isSurahFav, toggleSurahFav, onFavs } from '../state/favorites.js'
import { href } from '../app/router.js'

export async function mount(root) {
  let kind = 'all', q = ''
  const filter = h('input', { type: 'search', placeholder: 'نام یا شمارهٔ سوره…', 'aria-label': 'فیلتر سوره‌ها', oninput: (e) => { q = e.target.value.trim(); draw() } })
  const chips = [['all', 'همه'], ['meccan', 'مکی'], ['medinan', 'مدنی'], ['fav', 'علاقه‌مندی']].map(([k, label]) =>
    h('button', { type: 'button', class: 'chip' + (k === kind ? ' active' : ''), 'aria-pressed': k === kind, dataset: { k }, onclick: (e) => { kind = k; chips.forEach((c) => { const on = c.dataset.k === k; c.classList.toggle('active', on); c.setAttribute('aria-pressed', on) }); draw() } }, label))
  const list = h('ul', { class: 'surah-list' }), cont = h('div'), note = h('div')
  root.append(cont, note, h('label', { class: 'searchbar' }, icon('search', 18), filter), h('div', { class: 'filterrow' }, chips), list)
  list.append(h('li', { class: 'empty' }, 'در حال دریافت فهرست سوره‌ها…'))
  let data = await loadSurahs(), alive = true
  await loadFavs()
  const off = onFavs(() => alive && draw())

  function drawContinue() {
    const l = getLast(); cont.replaceChildren()
    if (!l) return
    const s = data.list[l.s - 1]
    cont.append(h('a', { class: 'continue', 'data-link': `/quran/${l.s}?ayah=${l.n}`, href: href(`/quran/${l.s}?ayah=${l.n}`) },
      h('span', { class: 'continue__icon' }, icon('book-open', 22)),
      h('span', { class: 'continue__text' }, h('small', null, 'ادامهٔ مطالعه'), h('strong', null, `سوره ${s.fa} · آیه ${fa(l.n)}`)),
      icon('arrow-left', 20)))
  }
  function draw() {
    const nq = q.replace(/[۰-۹]/g, (d) => '۰۱۲۳۴۵۶۷۸۹'.indexOf(d))
    const rows = data.list.filter((s) => {
      if (kind === 'meccan' && s.type !== 'meccan') return false
      if (kind === 'medinan' && s.type !== 'medinan') return false
      if (kind === 'fav' && !isSurahFav(s.n)) return false
      if (!nq) return true
      return String(s.n) === nq || s.fa.includes(q) || (s.ar || '').includes(q) || s.en.toLowerCase().includes(nq.toLowerCase())
    })
    list.replaceChildren(...(rows.length ? rows.map(row) : [h('li', { class: 'empty' }, kind === 'fav' ? 'هنوز سوره‌ای را با قلب علامت نزده‌اید.' : 'سوره‌ای پیدا نشد.')]))
    $$('.heart', list).forEach(() => {})
  }
  function row(s) {
    const fav = isSurahFav(s.n)
    return h('li', { class: 'surah' },
      h('a', { class: 'surah__main', href: href(`/quran/${s.n}`), 'data-link': `/quran/${s.n}` },
        h('span', { class: 'num' }, h('span', null, fa(s.n))),
        h('span', { class: 'surah__info' }, h('b', null, s.fa), h('small', null, `${fa(s.count)} آیه · ${s.type === 'medinan' ? 'مدنی' : s.type === 'meccan' ? 'مکی' : ''}`)),
        h('span', { class: 'surah__ar', lang: 'ar' }, s.ar || '')),
      h('button', { type: 'button', class: 'icon-btn heart' + (fav ? ' on' : ''), 'aria-pressed': fav, 'aria-label': (fav ? 'حذف از علاقه‌مندی: ' : 'افزودن به علاقه‌مندی: ') + s.fa, onclick: () => toggleSurahFav(s.n) }, icon('heart', 20)))
  }
  function drawNote() {
    note.replaceChildren()
    if (data.source === 'builtin') note.append(h('div', { class: 'banner' }, icon('wifi-off', 18), h('span', null, 'اتصال به API برقرار نشد؛ فهرست داخلی نمایش داده می‌شود (نام عربی و نوع نزول ممکن است ناقص باشد).'),
      h('button', { type: 'button', class: 'btn small', onclick: async () => { data = await loadSurahs({ force: true }); drawNote(); draw() } }, 'تلاش دوباره')))
  }
  drawContinue(); drawNote(); draw()
  return () => { alive = false; off() }
}
