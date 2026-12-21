import { h, icon, $ } from '../lib/dom.js'
import { player } from '../player/player.js'
import { rateLabel } from '../player/rate.js'
import { formatTime, fa } from '../lib/format.js'
import { openSpeedSheet, openSleepSheet, sleepText } from './player-sheets.js'
import { sleep } from '../player/sleep.js'
import { navigate } from '../app/router.js'
import { openSheet } from './sheet.js'
import { getPrefs, setPrefs } from '../state/prefs.js'
import { surahByN } from '../data/surahs.js'
import { toast } from './toast.js'

export function mountMiniPlayer(host) {
  const title = h('strong'), sub = h('span')
  const playBtn = h('button', { type: 'button', class: 'mini-player__play', onclick: () => player.toggle() })
  const rateBtn = h('button', { type: 'button', class: 'mini-chip' })
  const sleepBtn = h('button', { type: 'button', class: 'mini-chip', 'aria-label': 'تایمر خواب' })
  const repBtn = h('button', { type: 'button', class: 'mini-chip', 'aria-label': 'تکرار' })
  const cur = h('span'), dur = h('span')
  const bar = h('input', { type: 'range', min: 0, max: 1, step: 1, value: 0, 'aria-label': 'موقعیت پخش', oninput: (e) => player.seek(+e.target.value) })
  const el = h('section', { class: 'mini-player', 'aria-label': 'پخش‌کننده', hidden: true },
    h('div', { class: 'mini-player__top' },
      h('button', { type: 'button', class: 'mini-player__info', 'aria-label': 'رفتن به آیهٔ در حال پخش', onclick: goToAyah }, title, sub),
      h('div', { class: 'mini-player__controls' },
        h('button', { type: 'button', 'aria-label': 'قبلی', onclick: () => player.prev() }, icon('skip-forward', 20)), // در RTL «قبلی» به راست
        playBtn,
        h('button', { type: 'button', 'aria-label': 'بعدی', onclick: () => player.next() }, icon('skip-back', 20)),
        h('button', { type: 'button', 'aria-label': 'بستن پخش‌کننده', onclick: () => player.stop() }, icon('x', 18)))),
    h('div', { class: 'mini-player__bar', dir: 'ltr' }, cur, bar, dur),
    h('div', { class: 'mini-player__extra' }, rateBtn, repBtn, sleepBtn))
  host.append(el)

  // ——— کنترل‌های سریع: هر لمس مقدار بعدی را می‌چرخاند (با toast)؛ لمس طولانی = برگهٔ تنظیم دقیق
  const holdable = (btn, tap, hold) => {
    let tmr = null, held = false
    const clear = () => { clearTimeout(tmr); tmr = null }
    btn.addEventListener('pointerdown', () => { held = false; clear(); tmr = setTimeout(() => { held = true; hold() }, 550) })
    for (const ev of ['pointerup', 'pointerleave', 'pointercancel']) btn.addEventListener(ev, clear)
    btn.addEventListener('click', () => { if (held) { held = false; return } tap() })
    btn.addEventListener('contextmenu', (e) => e.preventDefault())
  }
  const SLEEP_STEPS = [null, { minutes: 15 }, { minutes: 30 }, { minutes: 60 }, { mode: 'surah' }]
  let sleepIdx = 0
  const cycleSleep = () => {
    if (!sleep.mode) sleepIdx = 0
    sleepIdx = (sleepIdx + 1) % SLEEP_STEPS.length
    const sp = SLEEP_STEPS[sleepIdx]; sp ? sleep.arm(sp) : sleep.clear()
    toast(!sp ? 'تایمر خواب خاموش شد' : sp.minutes ? `پخش بعد از ${fa(sp.minutes)} دقیقه متوقف می‌شود` : 'پخش در پایان این سوره متوقف می‌شود')
  }
  const REP_STEPS = [0, 2, 3, 5, Infinity]
  const setRep = (patch) => { player.setRepeat(patch); setPrefs({ repeat: { mode: patch.mode, count: patch.count === Infinity || !patch.count ? 0 : patch.count, from: patch.from ?? player.repeat.from, to: patch.to ?? player.repeat.to } }) }
  const cycleRepeat = () => {
    const r = player.repeat
    const i = r.mode === 'ayah' ? Math.max(1, REP_STEPS.indexOf(r.count || Infinity)) : 0 // خاموش/بازه → ×۲
    const nx = REP_STEPS[(i + 1) % REP_STEPS.length]
    if (nx === 0) { setRep({ mode: 'off' }); toast('تکرار خاموش شد') } else { setRep({ mode: 'ayah', count: nx }); toast(nx === Infinity ? 'هر آیه بی‌پایان تکرار می‌شود' : `هر آیه ${fa(nx)} بار تکرار می‌شود`) }
  }
  holdable(rateBtn, () => { player.cycleRate(); setPrefs({ rate: player.rate }) }, openSpeedSheet)
  holdable(sleepBtn, cycleSleep, openSleepSheet)
  holdable(repBtn, cycleRepeat, openRepeat)

  function goToAyah() { const t = player.current; if (t?.surah) navigate(`/quran/${t.surah}?ayah=${t.ayah}`) }
  function repLabel() { const r = player.repeat; return r.mode === 'ayah' ? `تکرار آیه ${r.count === Infinity ? '∞' : '×' + fa(r.count)}` : r.mode === 'range' ? `بازه ${fa(r.from)}–${fa(r.to)}` : 'تکرار: خاموش' }
  function drawExtra() {
    rateBtn.textContent = rateLabel(player.rate); rateBtn.setAttribute('aria-label', `سرعت پخش ${rateLabel(player.rate)}؛ برای تغییر لمس کنید`)
    rateBtn.classList.toggle('on', player.rate !== 1)
    repBtn.replaceChildren(icon(player.repeat.mode === 'ayah' ? 'repeat-1' : 'repeat', 16), ' ', repLabel()); repBtn.classList.toggle('on', player.repeat.mode !== 'off')
    sleepBtn.replaceChildren(icon('timer', 16), sleep.mode ? ' ' + sleepText() : ''); sleepBtn.classList.toggle('on', !!sleep.mode)
    sleepBtn.setAttribute('aria-label', sleep.mode ? `تایمر خواب: ${sleepText()}` : 'تایمر خواب')
  }
  function drawState() {
    const t = player.current
    el.hidden = !t; document.body.classList.toggle('has-player', !!t)
    if (!t) return
    title.textContent = t.title; sub.textContent = player.error ? 'پخش نشد؛ اتصال را بررسی کنید' : t.subtitle
    playBtn.replaceChildren(icon(player.playing ? 'pause' : 'play', 22)); playBtn.setAttribute('aria-label', player.playing ? 'توقف' : 'پخش')
    drawExtra()
  }
  function drawTime() {
    const d = player.duration; bar.max = d || 1; bar.value = Math.min(player.time, d || 1); bar.disabled = !d
    cur.textContent = formatTime(player.time); dur.textContent = formatTime(d)
  }
  function openRepeat() {
    const s = player.current?.surah ?? 1, max = surahByN(s).count
    let mode = player.repeat.mode, count = player.repeat.count || Infinity, from = player.current?.ayah ?? 1, to = Math.min(max, from + 2)
    if (mode === 'range') { from = player.repeat.from; to = player.repeat.to }
    const chip = (label, active, on) => h('button', { type: 'button', class: 'chip' + (active() ? ' active' : ''), onclick: (e) => { on(); body.querySelectorAll('.chip').forEach(() => {}); apply(); render() } }, label)
    const body = h('div', { class: 'sheet__body' })
    const apply = () => {
      const patch = { mode, count, from, to }; player.setRepeat(patch)
      setPrefs({ repeat: { mode, count: count === Infinity ? 0 : count, from, to } })
    }
    const select = (val, set) => h('select', { onchange: (e) => { set(+e.target.value); apply(); render() }, 'aria-label': 'آیه' }, Array.from({ length: max }, (_, i) => h('option', { value: i + 1, selected: i + 1 === val }, fa(i + 1))))
    function render() {
      body.replaceChildren(
        h('div', { class: 'filterrow' }, chip('خاموش', () => mode === 'off', () => { mode = 'off' }), chip('تکرار آیه', () => mode === 'ayah', () => { mode = 'ayah' }), chip('تکرار بازه', () => mode === 'range', () => { mode = 'range' })),
        mode === 'ayah' ? h('div', { class: 'filterrow' }, [2, 3, 5, 10, Infinity].map((c) => chip(c === Infinity ? '∞' : '×' + fa(c), () => count === c, () => { count = c }))) : null,
        mode === 'range' ? h('div', { class: 'range-pick' }, h('label', null, 'از آیه ', select(from, (v) => { from = v; if (to < v) to = v })), h('label', null, 'تا آیه ', select(to, (v) => { to = Math.max(v, from) }))) : null,
        h('p', { class: 'note' }, mode === 'range' ? 'بازه به‌صورت پیوسته تکرار می‌شود تا متوقفش کنید.' : mode === 'ayah' ? 'هر آیه به تعداد انتخابی تکرار می‌شود، سپس آیهٔ بعد.' : 'پخش پیوسته بدون تکرار.'))
    }
    render(); openSheet('تکرار پخش', body)
  }
  player.on('state', drawState); player.on('track', drawState); player.on('time', drawTime); sleep.on('change', drawExtra)
  drawState(); drawTime()
}
