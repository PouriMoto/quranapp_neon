// جستجو (S9): متن ترجمه (API: /search/{q}?language=fa) و متن عربی (محلی، روی سوره‌های ذخیره‌شده).
// debounce، لغو درخواست قبلی، حالت‌های خالی/بدون‌نتیجه/خطا/آفلاین، لینک به آیه، گنجینه، مسیر حفظ.
import { h, icon } from '../lib/dom.js'
import { fa, faText, cleanText } from '../lib/format.js'
import { CONFIG } from '../config.js'
import { loadSurahs, surahByN } from '../data/surahs.js'
import { ensureAyahs } from '../data/quran.js'
import { searchTranslation, searchArabicLocal } from '../data/search.js'
import { MIN_QUERY, PAGE, normQuery, highlightSegments, looksArabic } from '../lib/search-utils.js'
import { getPrefs } from '../state/prefs.js'
import { loadFavs, isAyahFav, toggleAyahFav, onFavs } from '../state/favorites.js'
import { addAyahToMemorize, ayahInPlan } from '../ui/plan-add.js'
import { toast } from '../ui/toast.js'
import { href } from '../app/router.js'
import { readJson, writeJson } from '../lib/storage.js'

const DEBOUNCE = 350
const EXAMPLES = ['صبر', 'رحمت', 'نماز', 'بهشت', 'شکر']

export async function mount(root, ctx) {
  ctx.header({ title: 'جستجو', back: true })
  await Promise.all([loadSurahs(), loadFavs()])
  let alive = true, seq = 0, ctl = null, timer = null, last = null, shown = PAGE
  const saved = readJson('search.mode', 'tr')
  let mode = ctx.query.mode === 'ar' ? 'ar' : ctx.query.mode === 'tr' ? 'tr' : saved === 'ar' ? 'ar' : 'tr'
  const ctlAll = new AbortController(), other = new Map() // `${mode}|${s}:${n}` → Promise<متن مکمل>

  // ——— اسکلت
  const input = h('input', { type: 'search', class: 'search-input', dir: 'auto', enterkeyhint: 'search', autocomplete: 'off', autocapitalize: 'off', spellcheck: 'false', maxlength: 80,
    placeholder: 'جستجو در ترجمه یا متن عربی…', 'aria-label': 'عبارت جستجو', dataset: { role: 'q' } })
  const clearBtn = h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'پاک‌کردن', dataset: { act: 'clear' }, hidden: true, onclick: () => { input.value = ''; input.focus(); onInput(true) } }, icon('x', 18))
  const form = h('form', { class: 'searchbar', role: 'search', onsubmit: (e) => { e.preventDefault(); onInput(true) } }, icon('search', 18), input, clearBtn)
  const seg = h('div', { class: 'seg', role: 'tablist', 'aria-label': 'محل جستجو' })
  const status = h('p', { class: 'note search-status', role: 'status', 'aria-live': 'polite', dataset: { role: 'status' } })
  const list = h('div', { class: 'search-list', dataset: { role: 'results' } })
  const more = h('div', { class: 'row-actions search-more' })
  root.append(form, seg, status, list, more)

  const drawSeg = () => seg.replaceChildren(...[['tr', 'ترجمه'], ['ar', 'متن عربی']].map(([k, label]) =>
    h('button', { type: 'button', role: 'tab', class: 'seg__b' + (mode === k ? ' active' : ''), 'aria-selected': mode === k, dataset: { mode: k },
      onclick: () => { if (mode === k) return; mode = k; writeJson('search.mode', k); drawSeg(); onInput(true) } }, label)))

  // ——— رسم نتیجه
  const emptyBox = (ic, title, text, ...actions) => h('div', { class: 'stub search-empty', dataset: { state: ic } }, h('span', { class: 'stub__icon' }, icon(ic, 34)), h('h2', null, title), text ? h('p', null, text) : null, actions.length ? h('div', { class: 'row-actions' }, actions) : null)
  const hl = (text, q, cls, lang) => h('p', { class: cls, ...(lang ? { lang, dir: 'rtl' } : {}) }, highlightSegments(text, q).map((s) => (s.hit ? h('mark', null, s.t) : s.t)))

  function otherText(m, it) {
    const k = `${m}|${it.s}:${it.n}`
    if (!other.has(k)) {
      const ed = m === 'tr' ? CONFIG.ARABIC_EDITION : getPrefs().translation
      other.set(k, ensureAyahs(ed, it.s, it.n, ctlAll.signal).then((items) => { const t = items.find((x) => x.n === it.n)?.text ?? ''; return m === 'tr' ? cleanText(t) : faText(t) }))
    }
    return other.get(k)
  }

  const cards = []
  function resultCard(it, q, m) {
    const s = surahByN(it.s), key = `${it.s}:${it.n}`
    const primary = m === 'tr' ? hl(faText(it.text), q, 'ayah__tr rcard__tr') : hl(it.text, q, 'ayah__ar rcard__ar', 'ar')
    const extra = h('div', { class: 'rcard__extra', hidden: true })
    const card = h('article', { class: 'rcard', dataset: { key } })
    const link = `/quran/${it.s}?ayah=${it.n}`
    const showBtn = h('button', { type: 'button', class: 'tcard__btn', dataset: { act: 'other' }, 'aria-expanded': 'false' })
    const favBtn = h('button', { type: 'button', class: 'tcard__btn', dataset: { act: 'fav' } })
    const memBtn = h('button', { type: 'button', class: 'tcard__btn', dataset: { act: 'mem' } })
    let loaded = false
    const drawShow = () => { const on = !extra.hidden; showBtn.replaceChildren(icon('eye', 20), h('span', null, on ? 'پنهان' : (m === 'tr' ? 'متن عربی' : 'ترجمه'))); showBtn.setAttribute('aria-expanded', on) }
    showBtn.onclick = async () => {
      if (!extra.hidden) { extra.hidden = true; return drawShow() }
      extra.hidden = false; drawShow()
      if (loaded) return
      extra.replaceChildren(h('p', { class: 'note' }, 'در حال دریافت…'))
      try {
        const t = await otherText(m, it); if (!alive) return
        loaded = true
        extra.replaceChildren(t ? h('p', { class: m === 'tr' ? 'ayah__ar rcard__ar' : 'ayah__tr rcard__tr', ...(m === 'tr' ? { lang: 'ar', dir: 'rtl' } : {}), dataset: { role: 'other' } }, t) : h('p', { class: 'note' }, 'متن در دسترس نیست'))
      } catch (e) { if (alive && !e.aborted) { other.delete(`${m}|${it.s}:${it.n}`); extra.replaceChildren(h('p', { class: 'note', dataset: { role: 'other-err' } }, 'دریافت متن ممکن نشد؛ اتصال را بررسی کنید.')) } }
    }
    favBtn.onclick = async () => { const on = await toggleAyahFav(it.s, it.n); toast(on ? 'به گنجینه افزوده شد' : 'از گنجینه حذف شد') }
    memBtn.onclick = () => { addAyahToMemorize(it.s, it.n); cards.forEach((c) => c._draw()) }
    card._draw = () => {
      const fav = isAyahFav(it.s, it.n), inP = ayahInPlan(it.s, it.n)
      favBtn.replaceChildren(icon(fav ? 'check' : 'heart', 20), h('span', null, fav ? 'در گنجینه' : 'گنجینه')); favBtn.setAttribute('aria-pressed', fav); favBtn.classList.toggle('on', fav)
      favBtn.setAttribute('aria-label', fav ? `حذف از گنجینه: ${s.fa} ${fa(it.n)}` : `افزودن به گنجینه: ${s.fa} ${fa(it.n)}`)
      memBtn.replaceChildren(icon(inP ? 'check' : 'brain', 20), h('span', null, inP ? 'در مسیر حفظ' : 'افزودن به حفظ')); memBtn.disabled = inP
      memBtn.setAttribute('aria-label', inP ? 'این آیه در مسیر حفظ است' : `افزودن به مسیر حفظ: ${s.fa} ${fa(it.n)}`)
    }
    drawShow(); card._draw()
    card.append(
      h('div', { class: 'rcard__top' }, h('a', { class: 'rcard__ref', href: href(link), 'data-link': link, dataset: { role: 'ref' } }, `سوره ${s.fa} · آیه ${fa(it.n)}`), (s.ar || it.surahAr) ? h('span', { class: 'rcard__ar-name', lang: 'ar' }, s.ar || it.surahAr) : null),
      primary, extra,
      h('div', { class: 'tcard__actions' },
        h('a', { class: 'tcard__btn primary', href: href(link), 'data-link': link, dataset: { act: 'open' }, 'aria-label': `مطالعهٔ آیه در سوره ${s.fa}` }, icon('book-open', 20), h('span', null, 'مطالعه')),
        favBtn, memBtn, showBtn))
    return card
  }

  function drawResults() {
    cards.length = 0; more.replaceChildren()
    const r = last; if (!r) return
    const q = r.usedQuery || r.query
    const slice = r.items.slice(0, shown)
    list.replaceChildren(...slice.map((it) => { const c = resultCard(it, q, r.mode); cards.push(c); return c }))
    if (r.items.length > shown) more.append(h('button', { type: 'button', class: 'btn secondary', dataset: { act: 'more' }, onclick: () => { const y = scrollY; shown += PAGE; drawResults(); scrollTo(0, y) } }, `نمایش بیشتر (${fa(r.items.length - shown)} مورد دیگر)`))
  }

  const setStatus = (t) => { status.textContent = t }
  function showIdle() {
    last = null; cards.length = 0; more.replaceChildren(); setStatus('')
    list.replaceChildren(emptyBox('search', 'جستجو در قرآن', mode === 'tr' ? 'کلمه یا عبارتی از ترجمه را بنویسید؛ نتیجه‌ها با نام سوره و شمارهٔ آیه می‌آیند.' : 'کلمه‌ای از متن عربی را بنویسید (با یا بدون اعراب). جستجوی عربی روی سوره‌هایی انجام می‌شود که روی این دستگاه خوانده یا ذخیره شده‌اند.',
      h('div', { class: 'filterrow search-examples' }, EXAMPLES.map((w) => h('button', { type: 'button', class: 'chip', dataset: { example: w }, onclick: () => { input.value = w; onInput(true) } }, w)))))
  }
  function showShort() { last = null; more.replaceChildren(); setStatus(`حداقل ${fa(MIN_QUERY)} حرف بنویسید.`); list.replaceChildren() }
  function showLoading() { setStatus('در حال جستجو…'); list.setAttribute('aria-busy', 'true'); more.replaceChildren(); if (!cards.length) list.replaceChildren(emptyBox('loader', 'در حال جستجو…', '')) }

  function showResults(r) {
    list.removeAttribute('aria-busy'); last = r; shown = PAGE
    if (!r.items.length) return showNone(r)
    const where = r.mode === 'tr' ? (r.editionName ? `ترجمهٔ ${faText(r.editionName)}` : 'ترجمه') : 'متن عربی'
    const total = r.count > r.items.length ? fa(r.count) : fa(r.items.length)
    setStatus(`${total} نتیجه برای «${r.query}» در ${where}` + (r.truncated ? ` (${fa(r.items.length)} مورد اول نمایش داده می‌شود)` : '') + (r.mode === 'ar' ? ` · ${fa(r.scanned)} سورهٔ ذخیره‌شده` : ''))
    drawResults()
  }
  function showNone(r) {
    list.removeAttribute('aria-busy'); more.replaceChildren(); cards.length = 0
    setStatus(`نتیجه‌ای برای «${r.query}» پیدا نشد.`)
    const switchBtn = (to, label) => h('button', { type: 'button', class: 'btn secondary', dataset: { act: 'switch-' + to }, onclick: () => { mode = to; writeJson('search.mode', to); drawSeg(); onInput(true) } }, label)
    if (r.mode === 'ar') {
      list.replaceChildren(emptyBox('search', 'نتیجه‌ای پیدا نشد',
        r.scanned ? `در ${fa(r.scanned)} سورهٔ ذخیره‌شده روی این دستگاه چیزی نبود${r.partial ? ` (${fa(r.partial)} سوره فقط تا بخشی از آیات ذخیره شده)` : ''}. سوره‌های بیشتر را بخوانید یا دانلود کنید تا جستجو کامل‌تر شود.` : 'هنوز متن عربی سوره‌ای روی این دستگاه ذخیره نشده است. چند سوره را باز کنید یا از تنظیمات دانلود کنید.',
        switchBtn('tr', 'جستجو در ترجمه')))
    } else {
      list.replaceChildren(emptyBox('search', 'نتیجه‌ای پیدا نشد', 'املای دیگری را امتحان کنید یا کلمهٔ کوتاه‌تر/ریشهٔ کلمه را بنویسید.', looksArabic(r.query) ? switchBtn('ar', 'جستجو در متن عربی') : null))
    }
  }
  function showError(e, q) {
    list.removeAttribute('aria-busy'); more.replaceChildren(); cards.length = 0; last = null
    const offline = !navigator.onLine || e?.network
    setStatus(offline ? 'اتصال برقرار نیست.' : 'جستجو ناموفق بود.')
    const retry = h('button', { type: 'button', class: 'btn', dataset: { act: 'retry' }, onclick: () => run(q) }, icon('rotate-ccw', 18), 'تلاش دوباره')
    const local = h('button', { type: 'button', class: 'btn secondary', dataset: { act: 'switch-ar' }, onclick: () => { mode = 'ar'; writeJson('search.mode', 'ar'); drawSeg(); run(q) } }, 'جستجو در متن عربی ذخیره‌شده')
    list.replaceChildren(emptyBox(offline ? 'wifi-off' : 'circle-alert', offline ? 'آفلاین هستید' : 'جستجو ناموفق بود',
      offline ? 'جستجوی ترجمه به اینترنت نیاز دارد. جستجوی متن عربی روی سوره‌های ذخیره‌شده بدون اینترنت کار می‌کند.' : `خطای سرور${e?.status ? ` (${fa(e.status)})` : ''}؛ کمی بعد دوباره امتحان کنید.`, retry, mode === 'tr' ? local : null))
    list.firstChild.dataset.error = offline ? 'offline' : 'server'
  }

  // ——— اجرا
  async function run(q) {
    ctl?.abort(); ctl = new AbortController(); const my = ++seq, mine = mode
    showLoading()
    try {
      const r = mine === 'tr' ? await searchTranslation(q, { signal: ctl.signal }) : await searchArabicLocal(q)
      if (!alive || my !== seq) return
      showResults(r)
    } catch (e) {
      if (!alive || my !== seq || e?.aborted) return
      showError(e, q)
    }
  }
  function syncUrl(q) {
    const p = new URLSearchParams(); if (q) p.set('q', q); if (mode === 'ar') p.set('mode', 'ar')
    const s = p.toString()
    try { history.replaceState(history.state, '', href('/search') + (s ? '?' + s : '')) } catch { /* ignore */ }
  }
  /** immediate=true (Enter، پاک‌کردن، تغییر حالت) بدون debounce. */
  function onInput(immediate = false) {
    clearTimeout(timer)
    clearBtn.hidden = !input.value
    const q = normQuery(input.value)
    const go = () => {
      syncUrl(q)
      if (!q) { ctl?.abort(); seq++; return showIdle() }
      if ([...q].length < MIN_QUERY) { ctl?.abort(); seq++; return showShort() }
      run(q)
    }
    if (immediate) go(); else timer = setTimeout(go, DEBOUNCE)
  }
  input.addEventListener('input', () => onInput(false))
  const onOnline = () => { if (list.firstChild?.dataset?.error === 'offline') { const q = normQuery(input.value); if (q) run(q) } }
  addEventListener('online', onOnline)
  const onFav = onFavs(() => alive && cards.forEach((c) => c._draw()))

  drawSeg()
  const q0 = normQuery(ctx.query.q ?? ''); input.value = q0; clearBtn.hidden = !q0
  if (q0) onInput(true); else showIdle()
  if (!q0) setTimeout(() => alive && input.focus(), 0)
  return () => { alive = false; clearTimeout(timer); ctl?.abort(); ctlAll.abort(); removeEventListener('online', onOnline); onFav?.() }
}
