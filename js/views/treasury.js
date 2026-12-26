import { h, icon } from '../lib/dom.js'
import { fa, stripBismillah, cleanText, faText } from '../lib/format.js'
import { CONFIG } from '../config.js'
import { loadSurahs, surahByN } from '../data/surahs.js'
import { ensureAyahs } from '../data/quran.js'
import { getPrefs } from '../state/prefs.js'
import { loadFavs, allFavs, onFavs, toggleAyahFav, toggleSurahFav, updateAyah, restoreFav } from '../state/favorites.js'
import { allCats, catName, addCat, removeCat, getCustomCats } from '../state/categories.js'
import { STATUS, getStatus } from '../state/memory.js'
import { playSingle } from '../player/quran-audio.js'
import { player } from '../player/player.js'
import { openSheet } from '../ui/sheet.js'
import { addAyahToMemorize, addSurahToMemorize, ayahInPlan, surahInPlan } from '../ui/plan-add.js'
import { toast } from '../ui/toast.js'
import { href } from '../app/router.js'
import { readJson, writeJson } from '../lib/storage.js'
import { randomAyah } from '../data/random-ayah.js'

export async function mount(root) {
  await Promise.all([loadSurahs(), loadFavs()])
  const ui = { tab: 'ayah', cat: 'all', sort: readJson('treasury.sort', 'time'), ...{} }
  const ctl = new AbortController(), texts = new Map() // `${s}` → Promise<{ar,tr}>
  let alive = true
  const open = new Set() // کارت‌های بازشده (`s:n`) — با رسم دوباره حفظ می‌شود

  const tabs = h('div', { class: 'seg', role: 'tablist' })
  const catRow = h('div', { class: 'filterrow', 'aria-label': 'دسته‌ها' })
  const sortSel = h('select', { 'aria-label': 'مرتب‌سازی', onchange: (e) => { ui.sort = e.target.value; writeJson('treasury.sort', ui.sort); draw() } },
    [['time', 'جدیدترین'], ['surah', 'ترتیب سوره'], ['cat', 'دسته']].map(([v, t]) => h('option', { value: v, selected: v === ui.sort }, t)))
  const list = h('div', { class: 'treasury-list' })
  // کارت «آیهٔ تصادفی» (هر بار باز شدن صفحه یک آیهٔ جدید؛ متن همراه اپ/کش/API)
  let rnd = null
  const rndCard = h('section', { class: 'rnd', dataset: { role: 'random' }, 'aria-label': 'آیهٔ تصادفی' })
  async function drawRandom() {
    rnd = randomAyah(Math.random, rnd); const r = rnd
    rndCard.replaceChildren(h('p', { class: 'note' }, 'در حال آوردن آیه…'))
    try {
      const { ar, tr } = await textFor(r.s, r.n); if (!alive || rnd !== r) return
      let t = cleanText(ar[r.n - 1]?.text ?? ''); if (r.n === 1 && r.s !== 1) t = stripBismillah(t)
      rndCard.replaceChildren(
        h('div', { class: 'rnd__ref' }, h('b', null, `${surahByN(r.s).fa} · آیهٔ ${fa(r.n)}`), h('button', { type: 'button', class: 'btn secondary small', dataset: { act: 'rnd-next' }, onclick: drawRandom }, icon('repeat', 16), 'آیهٔ دیگر')),
        h('p', { class: 'mem-ar', lang: 'ar', dir: 'rtl', dataset: { role: 'rnd-ar' } }, t || 'متن در دسترس نیست'),
        h('p', { class: 'mem-tr', dataset: { role: 'rnd-tr' } }, faText(tr[r.n - 1]?.text ?? '')),
        h('div', { class: 'row-actions' },
          h('a', { class: 'btn small', href: href(`/quran/${r.s}?ayah=${r.n}`), 'data-link': `/quran/${r.s}?ayah=${r.n}` }, 'خواندن در قرآن'),
          h('button', { type: 'button', class: 'btn secondary small', onclick: () => playSingle(r.s, r.n) }, icon('play', 16), 'پخش')))
    } catch (e) { if (alive && rnd === r) rndCard.replaceChildren(h('p', { class: 'note' }, 'آیهٔ تصادفی بدون اینترنت/متن ذخیره‌شده در دسترس نیست. '), h('button', { type: 'button', class: 'btn secondary small', onclick: drawRandom }, 'تلاش دوباره')) }
  }
  drawRandom()
  root.append(rndCard, h('div', { class: 'treasury-head' }, tabs, h('label', { class: 'sortbox' }, sortSel)), catRow, list)
  const off = onFavs(() => alive && draw())

  const favs = () => allFavs()
  const ayahs = () => favs().filter((f) => f.type === 'a')
  const surahs = () => favs().filter((f) => f.type === 's')

  function drawTabs() {
    tabs.replaceChildren(...[['ayah', `آیات (${fa(ayahs().length)})`], ['surah', `سوره‌ها (${fa(surahs().length)})`]].map(([k, label]) =>
      h('button', { type: 'button', role: 'tab', class: 'seg__b' + (ui.tab === k ? ' active' : ''), 'aria-selected': ui.tab === k, onclick: () => { ui.tab = k; draw() } }, label)))
  }
  function drawCats() {
    catRow.hidden = ui.tab !== 'ayah'; if (catRow.hidden) return
    const chip = (id, label) => h('button', { type: 'button', class: 'chip' + (ui.cat === id ? ' active' : ''), 'aria-pressed': ui.cat === id, onclick: () => { ui.cat = id; draw() } }, label)
    const used = new Set(ayahs().flatMap((a) => a.tags ?? []))
    catRow.replaceChildren(chip('all', 'همه'), ...allCats().filter((c) => used.has(c.id) || ui.cat === c.id).map((c) => chip(c.id, c.name)), chip('none', 'بدون دسته'))
  }

  // متن آیه (از کش IndexedDB یا دسته‌ٔ اول API)
  function textFor(s, n) {
    if (!texts.has(s)) {
      const p = getPrefs()
      texts.set(s, Promise.all([ensureAyahs(CONFIG.ARABIC_EDITION, s, n, ctl.signal), ensureAyahs(p.translation, s, n, ctl.signal).catch(() => [])]).then(([ar, tr]) => ({ ar, tr, upTo: n })))
    }
    return texts.get(s).then(async (r) => {
      if (r.upTo >= n) return r
      texts.delete(s); return textFor(s, n)
    })
  }

  function sorted(arr) {
    const a = [...arr]
    if (ui.sort === 'surah') return a.sort((x, y) => x.s - y.s || x.n - y.n)
    if (ui.sort === 'cat') { const idx = (r) => { const ids = allCats().map((c) => c.id); const t = (r.tags ?? []).map((i) => ids.indexOf(i)).filter((i) => i >= 0); return t.length ? Math.min(...t) : 999 }; return a.sort((x, y) => idx(x) - idx(y) || y.savedAt - x.savedAt) }
    return a.sort((x, y) => y.savedAt - x.savedAt)
  }

  const isCurrent = (r) => player.current?.surah === r.s && player.current?.ayah === r.n
  function ayahCard(r) {
    const s = surahByN(r.s), key = `${r.s}:${r.n}`
    const arEl = h('p', { class: 'ayah__ar', lang: 'ar', dir: 'rtl' }, '…'), trEl = h('p', { class: 'ayah__tr' })
    textFor(r.s, r.n).then(({ ar, tr }) => {
      if (!alive) return
      let t = cleanText(ar[r.n - 1]?.text ?? ''); if (r.n === 1 && r.s !== 1) t = stripBismillah(t)
      arEl.textContent = t || 'متن در دسترس نیست'; trEl.textContent = faText(tr[r.n - 1]?.text ?? '')
    }).catch((e) => { if (alive && !e.aborted) arEl.textContent = 'دریافت متن ناموفق بود' })
    const st = getStatus(r.s, r.n)
    const isOpen = open.has(key)
    const body = h('div', { class: 'tcard__body', id: `tb-${r.s}-${r.n}` }, arEl, trEl,
      h('a', { class: 'tcard__open', href: href(`/quran/${r.s}?ayah=${r.n}`), 'data-link': `/quran/${r.s}?ayah=${r.n}` }, 'باز کردن در مطالعه', icon('arrow-left', 16)))
    const card = h('article', { class: 'tcard' + (isOpen ? ' open' : '') + (isCurrent(r) ? ' is-playing' : ''), dataset: { key } })
    const toggle = h('button', { type: 'button', class: 'tcard__toggle', 'aria-expanded': isOpen, 'aria-controls': body.id, onclick: () => {
      const on = !card.classList.contains('open'); card.classList.toggle('open', on); toggle.setAttribute('aria-expanded', on); on ? open.add(key) : open.delete(key)
    } }, h('span', { class: 'tcard__ref' }, `سوره ${s.fa} · آیه ${fa(r.n)}`), icon('chevron-down', 20, 'tcard__chev'))
    const playBtn = h('button', { type: 'button', class: 'tcard__btn primary', dataset: { act: 'play' } })
    playBtn.onclick = async () => {
      if (isCurrent(r)) { player.toggle(); return }
      open.add(key); card.classList.add('open'); toggle.setAttribute('aria-expanded', 'true')
      await playSingle(r.s, r.n)
    }
    card._drawPlay = () => {
      const cur = isCurrent(r), on = cur && player.playing
      card.classList.toggle('is-playing', cur)
      playBtn.replaceChildren(icon(on ? 'pause' : 'play', 20), h('span', null, on ? 'توقف' : 'پخش')); playBtn.setAttribute('aria-label', on ? 'توقف پخش آیه' : 'پخش همین آیه')
    }
    card._drawPlay()
    // append بومی مقدار null را به‌صورت متن «null» می‌نویسد؛ پس حذفش می‌کنیم
    card.append(...[
      h('div', { class: 'tcard__top' }, toggle, h('span', { class: 'status status--' + st }, STATUS[st])),
      body,
      (r.tags?.length || r.note) ? h('div', { class: 'tcard__meta' }, ...(r.tags ?? []).map((id) => h('span', { class: 'tag' }, catName(id))), r.note ? h('p', { class: 'tcard__note' }, r.note) : null) : null,
      h('div', { class: 'tcard__actions' },
        playBtn,
        act('brain', ayahInPlan(r.s, r.n) ? 'در مسیر حفظ' : 'افزودن به حفظ', () => { addAyahToMemorize(r.s, r.n); draw() }, ayahInPlan(r.s, r.n) ? 'on' : '', { 'data-act': 'mem' }),
        act('sparkles', 'دسته', () => openCats(r)),
        act('pencil', r.note ? 'ویرایش یادداشت' : 'یادداشت', () => openNote(r)),
        h('button', { type: 'button', class: 'tcard__btn', disabled: true, title: 'به‌زودی', 'aria-label': 'ساخت ویدیو (به‌زودی)' }, icon('play', 20), h('span', null, 'ویدیو · به‌زودی')),
        act('trash-2', 'حذف', async () => { const rec = { ...r }; await toggleAyahFav(r.s, r.n); toast('از گنجینه حذف شد', '', { label: 'بازگردانی', fn: () => restoreFav(rec) }) }, 'danger'))].filter(Boolean))
    return card
  }
  const act = (ic, label, fn, cls = '', attrs = {}) => h('button', { type: 'button', class: 'tcard__btn ' + cls, 'aria-label': label, onclick: fn, ...attrs }, icon(ic, 20), h('span', null, label))

  function surahCard(r) {
    const s = surahByN(r.s)
    return h('div', { class: 'surah' },
      h('a', { class: 'surah__main', href: href(`/quran/${r.s}`), 'data-link': `/quran/${r.s}` }, h('span', { class: 'num' }, h('span', null, fa(r.s))), h('span', { class: 'surah__info' }, h('b', null, s.fa), h('small', null, `${fa(s.count)} آیه`)), h('span', { class: 'surah__ar', lang: 'ar' }, s.ar || '')),
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': (surahInPlan(r.s) ? 'در مسیر حفظ: ' : 'افزودن به مسیر حفظ: ') + s.fa, 'data-act': 'mem-surah', disabled: surahInPlan(r.s) || null, onclick: () => { addSurahToMemorize(r.s); draw() } }, icon(surahInPlan(r.s) ? 'check' : 'brain', 18)),
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'حذف از گنجینه: ' + s.fa, onclick: async () => { const rec = { ...r }; await toggleSurahFav(r.s); toast('سوره از گنجینه حذف شد', '', { label: 'بازگردانی', fn: () => restoreFav(rec) }) } }, icon('trash-2', 20)))
  }

  function draw() {
    drawTabs(); drawCats()
    sortSel.parentNode.hidden = ui.tab !== 'ayah'
    let rows
    if (ui.tab === 'surah') {
      rows = surahs().sort((a, b) => b.savedAt - a.savedAt).map(surahCard)
      list.replaceChildren(...(rows.length ? rows : [empty('هنوز سوره‌ای ذخیره نکرده‌اید', 'در صفحهٔ قرآن، قلب کنار هر سوره را بزنید.')]))
      return
    }
    let a = ayahs()
    if (ui.cat === 'none') a = a.filter((r) => !r.tags?.length)
    else if (ui.cat !== 'all') a = a.filter((r) => r.tags?.includes(ui.cat))
    rows = sorted(a).map(ayahCard)
    list.replaceChildren(...(rows.length ? rows : [empty(ayahs().length ? 'آیه‌ای در این دسته نیست' : 'گنجینهٔ شما خالی است', ayahs().length ? 'دستهٔ دیگری را انتخاب کنید.' : 'هنگام مطالعه، آیه را لمس کنید و «ذخیره» را بزنید تا اینجا بماند.')]))
  }
  const empty = (t, p) => h('div', { class: 'stub' }, h('span', { class: 'stub__icon' }, icon('gem', 34)), h('h2', null, t), h('p', null, p))

  // ——— یادداشت
  function openNote(r) {
    const ta = h('textarea', { rows: 5, maxlength: 1000, placeholder: 'یادداشت خصوصی شما دربارهٔ این آیه…', 'aria-label': 'یادداشت' }, r.note || '')
    const close = openSheet(`یادداشت · ${surahByN(r.s).fa} ${fa(r.n)}`, h('div', { class: 'sheet__body' }, ta,
      h('div', { class: 'row-actions' }, h('button', { type: 'button', class: 'btn', onclick: async () => { await updateAyah(r.s, r.n, { note: ta.value.trim() }); close(); toast('یادداشت ذخیره شد') } }, 'ذخیره'),
        r.note ? h('button', { type: 'button', class: 'btn secondary', onclick: async () => { await updateAyah(r.s, r.n, { note: '' }); close() } }, 'حذف یادداشت') : null),
      h('p', { class: 'note' }, 'یادداشت‌ها فقط روی همین دستگاه می‌مانند.')))
    ta.focus()
  }
  // ——— دسته‌ها
  function openCats(r) {
    const body = h('div', { class: 'sheet__body' })
    const input = h('input', { type: 'text', maxlength: 24, placeholder: 'دستهٔ جدید…', 'aria-label': 'نام دستهٔ جدید' })
    const draw2 = () => {
      const cur = new Set(getRec(r).tags ?? []), custom = new Set(getCustomCats().map((c) => c.id))
      body.replaceChildren(
        h('div', { class: 'filterrow' }, allCats().map((c) => h('span', { class: 'chipwrap' },
          h('button', { type: 'button', class: 'chip' + (cur.has(c.id) ? ' active' : ''), 'aria-pressed': cur.has(c.id), onclick: async () => { cur.has(c.id) ? cur.delete(c.id) : cur.add(c.id); await updateAyah(r.s, r.n, { tags: [...cur] }); draw2() } }, c.name),
          custom.has(c.id) ? h('button', { type: 'button', class: 'chip__x', 'aria-label': 'حذف دستهٔ ' + c.name, onclick: async () => { removeCat(c.id); for (const a of ayahs()) if (a.tags?.includes(c.id)) await updateAyah(a.s, a.n, { tags: a.tags.filter((t) => t !== c.id) }); draw2() } }, icon('x', 14)) : null))),
        h('div', { class: 'row-actions' }, input, h('button', { type: 'button', class: 'btn secondary small', onclick: async () => { const c = addCat(input.value); if (!c) return; cur.add(c.id); await updateAyah(r.s, r.n, { tags: [...cur] }); draw2() } }, 'افزودن')))
    }
    draw2(); openSheet(`دسته‌بندی · ${surahByN(r.s).fa} ${fa(r.n)}`, body)
  }
  const getRec = (r) => ayahs().find((x) => x.s === r.s && x.n === r.n) ?? r

  const redrawPlay = () => alive && list.querySelectorAll('.tcard').forEach((c) => c._drawPlay?.())
  const offPlay = [player.on('track', redrawPlay), player.on('state', redrawPlay)]
  draw()
  return () => { alive = false; ctl.abort(); off(); offPlay.forEach((f) => f()) }
}
