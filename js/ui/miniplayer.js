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

export function mountMiniPlayer(host) {
  const title = h('strong'), sub = h('span')
  const playBtn = h('button', { type: 'button', class: 'mini-player__play', onclick: () => player.toggle() })
  const rateBtn = h('button', { type: 'button', class: 'mini-chip', onclick: openSpeedSheet })
  const sleepBtn = h('button', { type: 'button', class: 'mini-chip', 'aria-label': 'تایمر خواب', onclick: openSleepSheet })
  const repBtn = h('button', { type: 'button', class: 'mini-chip', 'aria-label': 'تکرار', onclick: openRepeat })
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
