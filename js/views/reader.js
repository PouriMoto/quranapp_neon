import { h, icon, iconBtn } from '../lib/dom.js'
import { fa, stripBismillah, cleanText, faText } from '../lib/format.js'
import { CONFIG } from '../config.js'
import { loadSurahs, surahByN } from '../data/surahs.js'
import { streamSurah } from '../data/quran.js'
import { getPrefs, setPrefs, onPrefs } from '../state/prefs.js'
import { getLast, setLast } from '../state/progress.js'
import { loadFavs, isSurahFav, isAyahFav, toggleSurahFav, toggleAyahFav, onFavs } from '../state/favorites.js'
import { surahUrl, shareLink, copyText } from '../lib/share.js'
import { addAyahToMemorize, ayahInPlan } from '../ui/plan-add.js'
import { ayahCopyText } from '../lib/ayah-text.js'
import { openAyahShare } from '../ui/ayah-share.js'
import { playAyah, playSingle, cueAyah } from '../player/quran-audio.js'
import { player } from '../player/player.js'
import { goBack, href, navigate } from '../app/router.js'
import { jobOf, onDownload, startDownload, pauseDownload, resumeDownload, surahStatus, requestPersistence, errorText } from '../data/downloads.js'
import { openSheet } from '../ui/sheet.js'
import { toast } from '../ui/toast.js'

export async function mount(root, { params, query, navType, header }) {
  const n = Number(params[0])
  if (!(n >= 1 && n <= 114)) { root.append(h('div', { class: 'stub' }, h('h2', null, 'سوره‌ای با این شماره وجود ندارد'))); return }
  await Promise.all([loadSurahs(), loadFavs()])
  const s = surahByN(n)
  const last = getLast()
  const qa = Number(query.ayah)
  let target = qa >= 1 && qa <= s.count ? qa : (navType === 'pop' && last?.s === n && last.n > 1 ? last.n : 0)
  let ar = [], tr = [], total = s.count, selected = qa >= 1 && qa <= s.count ? qa : 0, trFailed = false
  const ctl = new AbortController(), offs = []
  let alive = true

  // ——— سربرگ
  const favBtn = iconBtn('heart', 'علاقه‌مندی سوره', async () => { await toggleSurahFav(n) }, { cls: 'heart' })
  const dlBtn = iconBtn('download', 'ذخیره برای آفلاین', openDownload)
  const shareBtn = iconBtn('share-2', 'اشتراک‌گذاری سوره', () => shareLink(surahUrl(n, selected || 0), `سوره ${s.fa}`, selected ? `سوره ${s.fa}، آیه ${fa(selected)}` : `سوره ${s.fa}`))
  header({ title: `سوره ${s.fa}`, subtitle: `${s.ar} · ${fa(s.count)} آیه`, back: true, actions: [shareBtn, favBtn, dlBtn] })
  const drawFav = () => { const on = isSurahFav(n); favBtn.classList.toggle('on', on); favBtn.setAttribute('aria-pressed', on); favBtn.setAttribute('aria-label', on ? 'حذف سوره از علاقه‌مندی' : 'افزودن سوره به علاقه‌مندی') }
  drawFav(); offs.push(onFavs(() => { drawFav(); drawAyahBar(); rows.forEach((_, i) => markFav(i + 1)) }))

  // ——— نوار ابزار زیر سربرگ
  const trToggle = h('button', { type: 'button', class: 'chip', onclick: () => setPrefs({ showTranslation: !getPrefs().showTranslation }) })
  const followToggle = h('button', { type: 'button', class: 'chip', onclick: () => setPrefs({ followPlayback: !getPrefs().followPlayback }) })
  const toolbar = h('div', { class: 'reader-tools' }, trToggle, followToggle,
    h('button', { type: 'button', class: 'chip', onclick: openDisplay }, 'Aa اندازه'))
  const drawTools = () => {
    const on = getPrefs().showTranslation; trToggle.textContent = on ? 'ترجمه: روشن' : 'ترجمه: خاموش'; trToggle.classList.toggle('active', on); root.classList.toggle('no-tr', !on)
    const f = getPrefs().followPlayback; followToggle.textContent = f ? 'دنبال‌کردن پخش: روشن' : 'دنبال‌کردن پخش: خاموش'; followToggle.classList.toggle('active', f); followToggle.setAttribute('aria-pressed', f)
  }
  drawTools(); offs.push(onPrefs(drawTools))

  // ——— بدنه
  const status = h('div', { class: 'load-status', hidden: true })
  const errBox = h('div', { class: 'banner', hidden: true })
  const bism = h('div', { class: 'bismillah', lang: 'ar' }, 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ')
  bism.hidden = n === 1 || n === 9
  const invite = h('div', { class: 'listen-invite', hidden: true })
  const text = h('div', { class: 'ayah-list' })
  const prevN = n > 1 ? surahByN(n - 1) : null, nextN = n < 114 ? surahByN(n + 1) : null
  const foot = h('nav', { class: 'surah-nav', 'aria-label': 'سوره قبلی و بعدی' },
    prevN ? h('a', { href: href(`/quran/${n - 1}`), 'data-link': `/quran/${n - 1}` }, icon('arrow-right', 18), `سورهٔ قبل: ${prevN.fa}`) : h('span'),
    nextN ? h('a', { href: href(`/quran/${n + 1}`), 'data-link': `/quran/${n + 1}` }, `سورهٔ بعد: ${nextN.fa}`, icon('arrow-left', 18)) : h('span'))
  root.classList.add('reader')
  root.append(toolbar, status, errBox, invite, bism, text, foot)

  // ——— نوار اقدام آیه
  const bar = h('div', { class: 'ayah-bar', hidden: true, role: 'toolbar', 'aria-label': 'اقدام‌های آیه' })
  document.body.append(bar); offs.push(() => bar.remove())
  const arText = (i) => { let t = cleanText(ar[i]?.text ?? ''); if (i === 0 && n !== 1) t = stripBismillah(t); return t }
  const trText = (i) => faText(tr[i]?.text ?? '')
  function drawAyahBar() {
    if (!selected) { bar.hidden = true; document.body.classList.remove('has-ayahbar'); return }
    bar.hidden = false; document.body.classList.add('has-ayahbar')
    const fav = isAyahFav(n, selected)
    const b = (ic, label, fn, cls = '') => h('button', { type: 'button', class: 'ayah-bar__btn ' + cls, 'aria-label': label, onclick: fn }, icon(ic, 20), h('span', null, label))
    bar.replaceChildren(
      h('button', { type: 'button', class: 'ayah-bar__nav', 'aria-label': 'آیهٔ قبلی', onclick: () => select(selected - 1, true), disabled: selected <= 1 }, icon('arrow-right', 18)),
      b('play', 'پخش', () => playAyah(n, selected), 'primary'),
      b('copy', 'کپی', () => copyText(ayahCopyText({ surah: s.fa, n: selected, ar: arText(selected - 1), tr: trText(selected - 1), readUrl: surahUrl(n, selected) }), 'آیه، ترجمه و لینک کپی شد')),
      b('heart', fav ? 'ذخیره‌شد' : 'ذخیره', () => toggleAyahFav(n, selected).then((on) => toast(on ? 'به گنجینه افزوده شد' : 'از گنجینه حذف شد')), fav ? 'on' : ''),
      b(ayahInPlan(n, selected) ? 'check' : 'brain', ayahInPlan(n, selected) ? 'در حفظ' : 'حفظ', () => { addAyahToMemorize(n, selected); drawAyahBar() }, ayahInPlan(n, selected) ? 'on' : ''),
      b('share-2', 'اشتراک', () => openAyahShare({ surahName: s.fa, s: n, n: selected, ar: arText(selected - 1), tr: trText(selected - 1) })),
      h('button', { type: 'button', class: 'ayah-bar__nav', 'aria-label': 'آیهٔ بعدی', onclick: () => select(selected + 1, true), disabled: selected >= total }, icon('arrow-left', 18)),
      h('button', { type: 'button', class: 'ayah-bar__nav', 'aria-label': 'بستن', onclick: () => select(0) }, icon('x', 18)))
  }
  function select(a, scroll = false) {
    selected = a
    rows.forEach((r, i) => r.classList.toggle('is-selected', i + 1 === a))
    drawAyahBar()
    if (a) cueSoon(a)
    history.replaceState(history.state, '', href(`/quran/${n}`) + (a ? `?ayah=${a}` : ''))
    if (scroll && a) rows[a - 1]?.scrollIntoView({ block: 'center', behavior: reduced() ? 'auto' : 'smooth' })
  }
  // آیهٔ انتخابی در مینی‌پلیر آماده می‌شود (بدون صدا)؛ با «پخش» همان‌جا شروع و ادامهٔ سوره پخش می‌شود
  let cueTmr
  const cueSoon = (a) => { clearTimeout(cueTmr); cueTmr = setTimeout(() => { if (alive) cueAyah(n, a).catch(() => {}) }, 250) }
  offs.push(() => clearTimeout(cueTmr))
  const reduced = () => document.documentElement.dataset.motion === 'reduce'

  // ——— آیه‌ها
  const rows = []
  const markFav = (i) => rows[i - 1]?.classList.toggle('is-fav', isAyahFav(n, i))
  function sync() {
    const len = ar.length
    for (let i = rows.length; i < len; i++) {
      const no = i + 1
      const arEl = h('p', { class: 'ayah__ar', lang: 'ar', dir: 'rtl' }), trEl = h('p', { class: 'ayah__tr' })
      const row = h('article', { class: 'ayah', id: `a-${no}`, dataset: { n: no }, tabindex: 0, onclick: (e) => { if (!window.getSelection()?.toString()) select(selected === no ? 0 : no) }, onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); select(selected === no ? 0 : no) } } }, arEl, trEl)
      row._ar = arEl; row._tr = trEl; rows.push(row); text.append(row); io?.observe(row)
      row.classList.toggle('is-selected', selected === no)
      markFav(no)
    }
    rows.forEach((row, i) => {
      const a = ar[i]; if (!a) return
      const t = arText(i)
      if (row._ar.dataset.done !== '1') { row._ar.replaceChildren(t + ' ', h('span', { class: 'ayah__no' }, fa(i + 1))); row._ar.dataset.done = '1' }
      const tt = trText(i)
      if (tt && row._tr.dataset.done !== '1') { row._tr.textContent = tt; row._tr.dataset.done = '1' }
      else if (!tt && trFailed) row._tr.textContent = ''
    })
    status.hidden = ar.length >= total
    status.textContent = `دریافت آیات: ${fa(ar.length)} از ${fa(total)}`
    if (target && ar.length >= target) { const t = target; target = 0; selected && select(selected); scrollToAyah(t) }
    drawAyahBar(); drawInvite(); applyPlaying(player.playing)
  }
  function scrollToAyah(a) {
    const go = () => rows[a - 1]?.scrollIntoView({ block: 'start' })
    go(); document.fonts?.ready.then(() => alive && go())
  }

  // ——— موقعیت مطالعه
  const visible = new Set(); let tmr
  const io = 'IntersectionObserver' in window ? new IntersectionObserver((es) => {
    for (const e of es) { const k = +e.target.dataset.n; e.isIntersecting ? visible.add(k) : visible.delete(k) }
    clearTimeout(tmr); tmr = setTimeout(() => { if (visible.size && !target) setLast(n, Math.min(...visible)) }, 400)
  }, { rootMargin: '-60px 0px -40% 0px' }) : null
  offs.push(() => io?.disconnect(), () => clearTimeout(tmr))

  // ——— پخش جاری: هایلایت + همگام‌سازی اسکرول با آیهٔ در حال پخش
  let lastFollowed = ''
  function applyPlaying(scroll) {
    rows.forEach((r) => { r.classList.remove('is-playing'); r.removeAttribute('aria-current') })
    const t = player.current
    bism.classList.toggle('is-playing', !!(t?.bism && t.surah === n))
    const row = t?.surah === n && !t.bism ? rows[t.ayah - 1] : null
    if (!row) return
    row.classList.add('is-playing'); row.setAttribute('aria-current', 'true')
    if (scroll && !target && getPrefs().followPlayback && lastFollowed !== t.id) { lastFollowed = t.id; followTo(row) }
  }
  // فقط وقتی آیه از ناحیهٔ دید خارج است (یا نزدیک پخش‌کنندهٔ پایین) اسکرول می‌کند؛ آیهٔ بلند از بالا نمایش داده می‌شود.
  function followTo(row) {
    const r = row.getBoundingClientRect(), vh = innerHeight
    const top = 70, bottom = vh - (document.body.classList.contains('has-player') ? 190 : 90)
    if (r.top >= top && r.bottom <= bottom) return
    row.scrollIntoView({ block: r.height > vh * 0.5 ? 'start' : 'center', behavior: reduced() ? 'auto' : 'smooth' })
  }
  let prevSurah = player.current?.surah
  offs.push(player.on('track', () => {
    const t = player.current, was = prevSurah; prevSurah = t?.surah
    // پخش به سورهٔ بعد رفت و این صفحه سورهٔ در حال پخش را نشان می‌داد → صفحه هم‌زمان به همان سوره می‌رود
    if (alive && t && t.surah !== n && was === n && getPrefs().followPlayback) { navigate(`/quran/${t.surah}` + (t.ayah > 1 ? `?ayah=${t.ayah}` : ''), { replace: true }); return }
    if (t && t.surah === n && !t.bism && player.playing && getPrefs().followPlayback) setLast(n, t.ayah)
    applyPlaying(true)
  }))
  setTimeout(() => applyPlaying(false), 0)
  // ورود به سوره: اگر پلیر بیکار است (یا سورهٔ دیگری آماده/متوقف است) این سوره (آیهٔ انتخابی یا ۱) آماده می‌شود
  if (!player.playing && (!player.current || player.current.surah !== n)) cueSoon(selected || target || 1)

  // ——— دعوت به شنیدن (لینک «شنیدن»: ?ayah=N&play=1) — پخش خودکار بدون لمس کاربر ممکن نیست
  const wantPlay = query.play === '1' && qa >= 1 && qa <= s.count
  let inviteShown = false
  function drawInvite() {
    if (!wantPlay || inviteShown || ar.length < qa) return
    inviteShown = true; invite.hidden = false
    invite.replaceChildren(icon('headphones', 22), h('span', null, `تلاوت آیهٔ ${fa(qa)} را بشنوید`),
      h('button', { type: 'button', class: 'btn small', onclick: async () => { if (await playSingle(n, qa)) invite.hidden = true } }, icon('play', 16), 'پخش'))
  }

  // ——— دریافت
  async function load() {
    errBox.hidden = true; trFailed = false
    const need = target ? target + 4 : 0
    const p = getPrefs()
    const pAr = streamSurah(CONFIG.ARABIC_EDITION, n, { signal: ctl.signal, need, onBatch: (items, t) => { ar = items; total = t || total; if (alive) sync() } })
    const pTr = streamSurah(p.translation, n, { signal: ctl.signal, need, onBatch: (items) => { tr = items; if (alive) sync() } })
      .catch((e) => { if (!e.aborted) { trFailed = true; toast('ترجمه دریافت نشد؛ متن عربی نمایش داده می‌شود', 'warn') } })
    try { await Promise.all([pAr, pTr]) } catch (e) {
      if (e.aborted || !alive) return
      errBox.hidden = false
      errBox.replaceChildren(icon('circle-alert', 18), h('span', null, ar.length ? `دریافت ادامهٔ آیات متوقف شد (${e.message}).` : `دریافت آیات ناموفق بود (${e.message}). اتصال یا CORS را بررسی کنید.`), h('button', { type: 'button', class: 'btn small', onclick: load }, 'تلاش دوباره'))
    }
    if (alive) sync()
  }
  load()

  // ——— شیت‌ها
  function openDisplay() {
    const p = getPrefs()
    const range = (label, key, min, max) => { const out = h('output', null, fa(p[key])); return h('label', { class: 'field' }, h('span', null, label, ' ', out), h('input', { type: 'range', min, max, step: 1, value: p[key], oninput: (e) => { out.textContent = fa(e.target.value); setPrefs({ [key]: +e.target.value }) } })) }
    openSheet('نمایش متن', h('div', { class: 'sheet__body' }, range('اندازهٔ متن عربی', 'arabicSize', 22, 52), range('اندازهٔ ترجمه', 'trSize', 12, 26),
      h('button', { type: 'button', class: 'btn secondary small', onclick: () => { setPrefs({ arabicSize: 30, trSize: 15 }); toast('اندازه‌ها بازنشانی شد') } }, 'بازگشت به پیش‌فرض')))
  }
  function openDownload() {
    const info = h('p', { class: 'note' }), prog = h('progress', { max: 100, value: 0 }), btn = h('button', { type: 'button', class: 'btn' })
    const audioChk = h('input', { type: 'checkbox', checked: true, id: 'dl-audio' })
    const body = h('div', { class: 'sheet__body' }, info, prog, h('label', { class: 'check' }, audioChk, ' ذخیرهٔ صوت قاری هم'), btn,
      h('p', { class: 'note' }, 'متن در دسته‌های کوچک ذخیره می‌شود و مطالعه منتظر کل قرآن نمی‌ماند. اگر مرورگر اجازهٔ ذخیرهٔ صوت ندهد، پخش آنلاین ادامه می‌یابد.'))
    let st = null
    const draw = async () => {
      const j = jobOf(n); st = await surahStatus(n)
      const running = j?.status === 'running'
      prog.hidden = !j || j.status === 'done'; if (j?.total) prog.value = Math.round(j.done / j.total * 100)
      info.textContent = running ? `در حال دریافت… ${fa(Math.round(j.done / j.total * 100))}٪` : j?.status === 'error' ? `خطا: ${errorText(j)}` : j?.status === 'paused' ? 'متوقف شد؛ می‌توانید ادامه دهید.' : `متن: ${st.text ? 'ذخیره‌شده' : 'ذخیره نشده'} · صوت: ${fa(st.audio)} از ${fa(st.total)} آیه`
      btn.textContent = running ? 'توقف' : j?.status === 'paused' ? 'ادامه' : j?.status === 'error' ? 'تلاش دوباره' : st.text && st.audio >= st.total ? 'ذخیره‌شده ✓' : 'شروع ذخیره'
      btn.onclick = () => { requestPersistence(); if (running) pauseDownload(n); else if (j?.status === 'paused') resumeDownload(n); else startDownload(n, { audio: audioChk.checked }) }
    }
    const off = onDownload((k) => k === n && draw()); draw()
    const close = openSheet('ذخیره برای آفلاین', body)
    const mo = new MutationObserver(() => { if (!body.isConnected) { off(); mo.disconnect() } }); mo.observe(document.body, { childList: true, subtree: true })
    return close
  }

  return () => { alive = false; ctl.abort(); offs.forEach((f) => f?.()); root.classList.remove('reader', 'no-tr'); document.body.classList.remove('has-ayahbar') }
}
