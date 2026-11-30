// برگه‌های «سرعت پخش» و «تایمر خواب» — مشترک بین مینی‌پلیر و تنظیمات.
import { h, icon } from '../lib/dom.js'
import { fa, formatTime } from '../lib/format.js'
import { player } from '../player/player.js'
import { RATES, rateLabel } from '../player/rate.js'
import { sleep, SLEEP_MINUTES } from '../player/sleep.js'
import { setPrefs } from '../state/prefs.js'
import { openSheet } from './sheet.js'
import { toast } from './toast.js'

export function sleepText() {
  if (sleep.mode === 'time') return formatTime(sleep.remaining()).replace(/\d/g, (d) => '۰۱۲۳۴۵۶۷۸۹'[d])
  if (sleep.mode === 'ayah') return 'پایان آیه'
  if (sleep.mode === 'surah') return 'پایان سوره'
  return 'خاموش'
}

export function openSpeedSheet() {
  let close
  const chip = (r) => h('button', { type: 'button', class: 'chip' + (player.rate === r ? ' active' : ''), 'aria-pressed': player.rate === r, onclick: () => { player.setRate(r, true); setPrefs({ rate: r }); close() } }, rateLabel(r))
  close = openSheet('سرعت پخش', h('div', { class: 'sheet__body' },
    h('div', { class: 'filterrow' }, RATES.map(chip)),
    h('p', { class: 'note' }, 'سرعت انتخابی برای همهٔ پخش‌ها حفظ می‌شود. برای حفظ، سرعت کمتر معمولاً مفیدتر است.')))
}

export function openSleepSheet() {
  const status = h('p', { class: 'note sleep-status', role: 'status' })
  const body = h('div', { class: 'sheet__body' })
  let close, off
  const pick = (spec, msg) => { spec ? sleep.arm(spec) : sleep.clear(); toast(msg); close() }
  const chip = (label, active, fn) => h('button', { type: 'button', class: 'chip' + (active ? ' active' : ''), 'aria-pressed': !!active, onclick: fn }, label)
  const draw = () => {
    status.textContent = sleep.mode ? `تایمر فعال است: ${sleepText()}` : 'تایمر خواب خاموش است.'
    body.replaceChildren(status,
      h('div', { class: 'filterrow' }, SLEEP_MINUTES.map((m) => chip(`${fa(m)} دقیقه`, sleep.mode === 'time' && Math.abs(sleep.remaining() - m * 60) < 2, () => pick({ minutes: m }, `پخش بعد از ${fa(m)} دقیقه متوقف می‌شود`)))),
      h('div', { class: 'filterrow' },
        chip('پایان آیهٔ جاری', sleep.mode === 'ayah', () => pick({ mode: 'ayah' }, 'پخش پس از پایان این آیه متوقف می‌شود')),
        chip('پایان سوره', sleep.mode === 'surah', () => pick({ mode: 'surah' }, 'پخش پس از پایان این سوره متوقف می‌شود')),
        chip('خاموش', !sleep.mode, () => pick(null, 'تایمر خواب خاموش شد'))),
      h('p', { class: 'note' }, 'با تمام شدن زمان یا آیه/سوره، پخش به‌آرامی متوقف می‌شود و برنامه چیزی را خاموش نمی‌کند.'))
  }
  draw()
  close = openSheet('تایمر خواب', body, { onClose: () => off?.() })
  off = sleep.on('change', () => { if (body.isConnected && sleep.mode === 'time') status.textContent = `تایمر فعال است: ${sleepText()}` })
}
