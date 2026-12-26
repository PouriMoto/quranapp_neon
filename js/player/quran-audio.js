// چسب بین پلیر و داده: پخش از آیهٔ انتخابی، پخش تک‌آیه، صف زنده (دسته‌ای)، حل منبع از کش، ادامه به سورهٔ بعد.
import { player, setContinuous } from './player.js'
import { streamSurah, ensureAyahs } from '../data/quran.js'
import { getAudioBlob } from '../data/downloads.js'
import { getPrefs, onPrefs } from '../state/prefs.js'
import { surahByN } from '../data/surahs.js'
import { loadEditions } from '../data/editions.js'
import { alignAudioItems, decideShift, loadFatihaOverrides } from '../data/audio-align.js'
import { sampleItems, sampleBismillah } from '../data/sample-audio.js'
import { mirrorUrls, loadMirrorStatus } from '../data/audio-mirrors.js'
import { fa } from '../lib/format.js'
import { toast } from '../ui/toast.js'

let reciterName = ''
const mkTrack = (s, it, reciter, extra = {}) => ({
  id: `${reciter}|${s}|${it.n}`, src: it.audio, surah: s, ayah: it.n, reciter, count: surahByN(s).count,
  title: `سوره ${surahByN(s).fa} · آیه ${fa(it.n)}`, subtitle: reciterName || 'قاری', ...extra,
  ...(it.audio2 ? { src2: it.audio2 } : {}), ...(it.raw != null ? { raw: it.raw } : {}), ...(it.raw2 ? { raw2: it.raw2 } : {}),
})
/** تراز سورهٔ حمد (فقط s=1) با تنظیم و صوت بسم‌الله همراه اپ. */
const fatihaInfo = new Map() // reciter → {shift, bism} (bism: صوت بسم‌الله خود قاری وقتی edition هم‌تراز است)
async function align(reciter, s, items) {
  if (s !== 1) return items
  const shift = decideShift(reciter, items)
  fatihaInfo.set(reciter, { shift, bism: shift ? '' : (items.find((x) => x.n === 1)?.audio || '') })
  if (!getPrefs().fatihaAlign || !shift) return items // خاموش، یا edition خودش هم‌تراز است: دست نمی‌زنیم
  return alignAudioItems(1, items, { enabled: true, shift, bismUrl: (await sampleBismillah(reciter)) || mirrorUrls(reciter, 1, 1)[0] || '' })
}

/** فهرست صوت سوره: اول نمونهٔ همراه اپ (بدون شبکه)، وگرنه API. هم‌امضا با streamSurah/ensureAyahs. */
async function audioSource(reciter, s, opts) {
  const sm = await sampleItems(reciter, s)
  if (sm) { const a = await align(reciter, s, sm); opts?.onBatch?.(a, a.length, true); return { items: a, total: a.length, complete: true } }
  if (s !== 1 || !getPrefs().fatihaAlign) return streamSurah(reciter, s, opts)
  // حمد: برای تراز به هر ۷ مورد نیاز است
  const r = await streamSurah(reciter, s, { ...opts, need: Infinity, onBatch: undefined })
  const a = await align(reciter, s, r.items); opts?.onBatch?.(a, a.length, true); return { ...r, items: a }
}
async function ensureAudio(reciter, s, upTo) {
  const sm = await sampleItems(reciter, s)
  return align(reciter, s, sm ?? await ensureAyahs(reciter, s, s === 1 ? Infinity : upTo))
}

/** ترتیب پخش: دانلودشده → فایل همراه اپ → آینه‌ها (everyayah …) → لینک خود API.
 *  لینک API آخر است چون روی بعضی سرورها timeout می‌شود یا CORS ندارد. */
player.resolver = async (t, part = 1) => {
  const url = part === 2 ? t.src2 : t.src
  if (!t.reciter) return url
  if (!t.bism) {
    // حمدِ دانلودشده از آینه: شمارش هم‌تراز متن و تک‌فایل (کلید m{n})
    const own = t.surah === 1 ? await getAudioBlob(t.reciter, 1, 'm' + t.ayah) : null
    if (own) return part === 2 ? '' : URL.createObjectURL(own)
    const n = part === 2 ? t.raw2 : (t.raw ?? t.ayah)
    const blob = n ? await getAudioBlob(t.reciter, t.surah, n) : null
    if (blob) return URL.createObjectURL(blob)
  }
  if (!/^https?:/.test(url || '')) return url // فایل همراه اپ
  const mirror = mirrorsOf(t)[0]
  if (!mirror) return url
  // آینه آیهٔ ۷ حمد را کامل دارد؛ بخش دوم فقط وقتی لازم است که بخش اول از دانلود قدیمی پخش شده باشد
  if (part === 2) return (await getAudioBlob(t.reciter, t.surah, t.raw)) ? url : ''
  return mirror
}
const mirrorsOf = (t) => (t.bism ? mirrorUrls(t.reciter, 1, 1) : mirrorUrls(t.reciter, t.surah, t.ayah))
player.altResolver = (t) => (t.reciter ? [...mirrorsOf(t), t.src].filter(Boolean) : [])
player.onQueueEnd = async () => {
  const s = player.current?.surah
  if (!s || s >= 114) return false
  await playAyah(s + 1, 1); return true
}
const refreshReciterName = () => loadEditions().then((e) => { reciterName = e.reciters?.find((r) => r.id === getPrefs().reciter)?.name || reciterName }).catch(() => {})
export function initAudio() {
  loadMirrorStatus(); loadFatihaOverrides()
  const apply = (_p, patch) => {
    const p = getPrefs(); setContinuous(p.continuous)
    if (!patch || 'repeat' in patch) player.setRepeat({ ...p.repeat, count: p.repeat.count || Infinity })
    if (patch && 'rate' in patch && p.rate !== player.rate) player.setRate(p.rate)
    if (patch && 'reciter' in patch) refreshReciterName()
  }
  apply(); onPrefs(apply)
  const p = getPrefs(); if (p.rate !== player.rate && !localStorage.getItem('qn.rate')) player.setRate(p.rate)
  refreshReciterName()
}

/** «بسم‌الله» آغاز سوره: صوت آیهٔ ۱ سورهٔ حمد با همان قاری (سوره‌های ۱ و ۹ ندارند). ناموفق = بی‌صدا حذف. */
async function bismTrack(s, reciter) {
  if (s === 1 || s === 9) return null
  try {
    // صوت API سورهٔ حمد گاه بدون بسم‌الله شمرده می‌شود (مورد ۱ = «الحمد»)؛ پس فقط از فایل همراه اپ، یا (با تراز خاموش) مورد ۱
    let src = await sampleBismillah(reciter)
    if (!src) { await ensureAudio(reciter, 1, 1).catch(() => []); src = fatihaInfo.get(reciter)?.bism || '' } // edition هم‌تراز: مورد ۱ حمد همان بسم‌الله است
    if (!src && getPrefs().fatihaAlign) src = mirrorUrls(reciter, 1, 1)[0] || ''
    if (!src && !getPrefs().fatihaAlign) src = (await ensureAudio(reciter, 1, 1)).find((x) => x.n === 1)?.audio || ''
    if (!src) return null
    return { id: `${reciter}|${s}|bism`, src, surah: s, ayah: 0, bism: true, reciter, count: surahByN(s).count, title: `سوره ${surahByN(s).fa} · بسم‌الله`, subtitle: reciterName || 'قاری' }
  } catch { return null }
}

/** پخش از آیهٔ n سورهٔ s تا پایان سوره (و در صورت تنظیم، سورهٔ بعد). شروع از آیهٔ ۱ = با «بسم‌الله» (به‌جز حمد و توبه). */
let cueSeq = 0
export function playAyah(s, n = 1, { cue = false } = {}) {
  const reciter = getPrefs().reciter
  const my = cue ? ++cueSeq : ++cueSeq // هر پخش/آماده‌سازی جدید، آماده‌سازی‌های قدیمیِ در راه را بی‌اثر می‌کند
  const go = (t, q) => { if (!cue) return player.play(t, q); if (my === cueSeq && !player.playing) player.cue(t, q) }
  const queue = []; let started = false
  const bismP = n === 1 ? bismTrack(s, reciter) : Promise.resolve(null)
  return new Promise((resolve) => {
    const finish = (ok) => { if (!started) { started = true; resolve(ok) } }
    audioSource(reciter, s, {
      need: n + 4,
      onBatch: (items) => {
        for (let i = 0; i < items.length; i++) if (items[i].audio && !queue.some((t) => t.ayah === items[i].n)) queue.push(mkTrack(s, items[i], reciter))
        queue.sort((a, b) => a.ayah - b.ayah)
        if (!started) { const t = queue.find((x) => x.ayah === n) || (n === 1 && s === 1 ? queue.find((x) => x.ayah > 1) : null); if (t) { started = true; resolve(true); bismP.then((b) => { if (b) { queue.unshift(b); go(b, queue) } else go(t, queue) }) } }
      },
    }).then(() => { if (!started) { toast('فایل صوتی این آیه در پاسخ API پیدا نشد', 'warn'); finish(false) } })
      .catch((e) => { if (!started) { toast('دریافت صوت ناموفق: ' + (e.message || ''), 'warn'); finish(false) } })
  })
}

/** پخش فقط همان یک آیه (بدون رفتن به آیهٔ بعد). تکرار آیه/بازه همچنان طبق تنظیمات کار می‌کند. */
export async function playSingle(s, n) {
  const reciter = getPrefs().reciter
  try {
    const items = await ensureAudio(reciter, s, n)
    const it = items.find((x) => x.n === n)
    if (!it?.audio) { toast('فایل صوتی این آیه در پاسخ API پیدا نشد', 'warn'); return false }
    const t = mkTrack(s, it, reciter, { single: true })
    player.play(t, [t]); return true
  } catch (e) { if (!e.aborted) toast('دریافت صوت ناموفق: ' + (e.message || ''), 'warn'); return false }
}

/** آماده‌سازی آیه برای پخش (بدون صدا): با لمس آیه در خواننده مینی‌پلیر همان آیه را نشان می‌دهد. اگر پلیر در حال پخش باشد دست نمی‌زند. */
export function cueAyah(s, n = 1) {
  const c = player.current
  if (player.playing) return Promise.resolve(false)
  if (c && c.surah === s && (c.ayah === n || (n === 1 && c.bism))) return Promise.resolve(true) // همین الان آماده است (و موقعیت حفظ شود)
  return playAyah(s, n, { cue: true })
}
