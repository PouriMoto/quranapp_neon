import { readJson, writeJson } from '../lib/storage.js'
import { Emitter } from '../lib/events.js'
import { CONFIG } from '../config.js'

const DEFAULTS = {
  theme: 'system',              // system | light | dark
  arabicSize: 30, trSize: 15,   // px
  arabicFont: 'amiri',          // amiri | scheherazade
  showTranslation: true,
  translation: CONFIG.DEFAULT_TRANSLATION,
  reciter: CONFIG.DEFAULT_RECITER,
  rate: 1,
  continuous: true,             // پخش پیوستهٔ سوره و رفتن به سورهٔ بعد
  fatihaAlign: true,            // تراز صوت سورهٔ حمد با متن (صوت API بدون بسم‌الله شمرده شده)
  followPlayback: true,         // همگام‌سازی اسکرول صفحهٔ قرآن با آیهٔ در حال پخش
  repeat: { mode: 'off', count: 3, from: 1, to: 1 },
  reduceMotion: 'system',       // system | on | off
}
const ev = new Emitter()
// شناسهٔ قدیمی قاری (قبل از تأیید API) → شناسهٔ درست
const LEGACY_RECITERS = { 'ar.abdulbasitmurattal': 'ar.abdulbasitmurattal.hafs' }
let prefs = { ...DEFAULTS, ...readJson('prefs', {}) }
if (LEGACY_RECITERS[prefs.reciter]) { prefs.reciter = LEGACY_RECITERS[prefs.reciter]; writeJson('prefs', prefs) }
export const getPrefs = () => prefs
export const defaults = () => ({ ...DEFAULTS, repeat: { ...DEFAULTS.repeat } })
export const onPrefs = (fn) => ev.on('change', fn)
export function setPrefs(patch) {
  prefs = { ...prefs, ...patch }
  writeJson('prefs', prefs); applyPrefs(); ev.emit('change', prefs, patch)
}
const mq = matchMedia('(prefers-color-scheme: dark)')
export function resolvedTheme() { return prefs.theme === 'system' ? (mq.matches ? 'dark' : 'light') : prefs.theme }
export function applyPrefs() {
  const r = document.documentElement
  r.dataset.theme = resolvedTheme()
  r.style.setProperty('--ar-size', prefs.arabicSize + 'px')
  r.style.setProperty('--tr-size', prefs.trSize + 'px')
  r.dataset.arfont = prefs.arabicFont
  r.dataset.motion = prefs.reduceMotion === 'system' ? (matchMedia('(prefers-reduced-motion: reduce)').matches ? 'reduce' : 'full') : prefs.reduceMotion === 'on' ? 'reduce' : 'full'
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', r.dataset.theme === 'dark' ? '#061315' : '#00838f')
}
mq.addEventListener('change', () => { if (prefs.theme === 'system') applyPrefs() })
