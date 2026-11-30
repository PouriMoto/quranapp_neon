// مدیر دانلود سوره‌ها: متن (عربی + ترجمه) و صوت (بلوب در IndexedDB). توقف/ادامه، بدون دانلود دوباره، تلاش مجدد.
// صوت ممکن است به‌دلیل CORS قابل ذخیره نباشد؛ در این صورت پخش آنلاین ادامه می‌یابد (audioCache='blocked').
import { streamSurah, isComplete } from './quran.js'
import { CONFIG } from '../config.js'
import { getPrefs } from '../state/prefs.js'
import { Emitter } from '../lib/events.js'
import * as idb from '../lib/idb.js'
import { AYAH_COUNTS } from './surah-static.js'

const ev = new Emitter()
const jobs = new Map() // s → {status, done, total, ctl, error, audio}
let gen = 0 // با پاک‌سازی کامل بالا می‌رود؛ کارهای قدیمی دیگر وضعیت را تغییر نمی‌دهند
export const onDownload = (fn) => ev.on('change', fn)
export const jobOf = (s) => jobs.get(s) ?? null
const audioKey = (ed, s, n) => `${ed}|${s}|${n}`
export const getAudioBlob = async (ed, s, n) => (await idb.get('audio', audioKey(ed, s, n)))?.blob ?? null
export async function audioCount(ed, s) {
  const ks = await idb.keys('audio'); const pre = `${ed}|${s}|`
  return ks.filter((k) => String(k).startsWith(pre)).length
}
/** وضعیت ذخیرهٔ یک سوره: {text:boolean, audio:number, total} */
export async function surahStatus(s) {
  const p = getPrefs()
  const [t1, t2, a] = await Promise.all([isComplete(CONFIG.ARABIC_EDITION, s), isComplete(p.translation, s), audioCount(p.reciter, s)])
  return { text: t1 && t2, audio: a, total: AYAH_COUNTS[s - 1] }
}
async function lowSpace() {
  try { const e = await navigator.storage?.estimate?.(); return !!e?.quota && e.usage / e.quota > 0.9 } catch { return false }
}
function set(s, patch) { const j = { ...(jobs.get(s) ?? {}), ...patch }; jobs.set(s, j); ev.emit('change', s, j); return j }

export function startDownload(s, { audio = true } = {}) {
  const cur = jobs.get(s)
  if (cur?.status === 'running') return cur
  const ctl = new AbortController(), my = gen
  const p = getPrefs(); const total = AYAH_COUNTS[s - 1]
  const put = (patch) => { if (my === gen) set(s, patch) }
  set(s, { status: 'running', done: 0, total: audio ? total * 2 : total, ctl, error: null, audio })
  ;(async () => {
    try {
      let tdone = 0
      const upd = (a) => put({ done: tdone + a })
      const [ar, tr] = await Promise.all([
        streamSurah(CONFIG.ARABIC_EDITION, s, { signal: ctl.signal, need: Infinity }),
        streamSurah(p.translation, s, { signal: ctl.signal, need: Infinity }),
      ])
      tdone = Math.min(ar.items.length, tr.items.length); upd(0)
      if (audio) {
        const au = await streamSurah(p.reciter, s, { signal: ctl.signal, need: Infinity })
        let done = 0
        for (const it of au.items) {
          if (ctl.signal.aborted) throw Object.assign(new Error('paused'), { aborted: true })
          if (!it.audio) { done++; continue }
          if (!(await idb.get('audio', audioKey(p.reciter, s, it.n)))) {
            if (await lowSpace()) throw new Error('فضای ذخیره‌سازی کم است')
            let blob
            for (let t = 0; t < 3 && !blob; t++) {
              try { const r = await fetch(it.audio, { signal: ctl.signal }); if (!r.ok) throw new Error('HTTP ' + r.status); blob = await r.blob() }
              catch (e) { if (ctl.signal.aborted) throw e; if (t === 2) throw e; await new Promise((r) => setTimeout(r, 500 * (t + 1))) }
            }
            await idb.put('audio', audioKey(p.reciter, s, it.n), { blob, stored: Date.now() })
          }
          done++; if (done % 2 === 0 || done === au.items.length) upd(done)
        }
      }
      put({ status: 'done', done: total * (audio ? 2 : 1), ctl: null })
    } catch (e) {
      if (e?.aborted || ctl.signal.aborted) put({ status: 'paused', ctl: null })
      else put({ status: 'error', error: e.message || 'خطا', ctl: null })
    }
  })()
  return jobs.get(s)
}
export const pauseDownload = (s) => { jobs.get(s)?.ctl?.abort() }
export const resumeDownload = (s) => startDownload(s, { audio: jobs.get(s)?.audio ?? true })
export async function deleteSurahAudio(s) {
  const p = getPrefs(); const pre = `${p.reciter}|${s}|`
  for (const k of await idb.keys('audio')) if (String(k).startsWith(pre)) await idb.del('audio', k)
  jobs.delete(s); ev.emit('change', s, null)
}
export async function requestPersistence() { try { return await navigator.storage?.persist?.() } catch { return false } }
/** توقف همهٔ دانلودهای جاری (قبل از پاک‌سازی). */
export function pauseAllDownloads() { for (const j of jobs.values()) j.ctl?.abort() }
/** فراموش‌کردن وضعیت همهٔ کارها (پس از پاک‌سازی). */
export function forgetDownloads() { gen++; jobs.clear(); ev.emit('change', 0, null) }
