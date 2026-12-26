// مدیر دانلود سوره‌ها: متن (عربی + ترجمه) و صوت (بلوب در IndexedDB). توقف/ادامه، بدون دانلود دوباره، تلاش مجدد.
// صوت ممکن است به‌دلیل CORS قابل ذخیره نباشد؛ در این صورت پخش آنلاین ادامه می‌یابد (audioCache='blocked').
import { streamSurah, isComplete } from './quran.js'
import { CONFIG } from '../config.js'
import { getPrefs } from '../state/prefs.js'
import { Emitter } from '../lib/events.js'
import * as idb from '../lib/idb.js'
import { AYAH_COUNTS } from './surah-static.js'
import { sampleItems } from './sample-audio.js'
import { mirrorUrls } from './audio-mirrors.js'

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
/** خطای شبکه/فیلتر؟ → پیام VPN نشان داده شود. */
export function vpnLikely(e) {
  if (!e) return false
  if (e.network) return true
  if ([0, 403, 451, 408].includes(e.status)) return true
  return e.name === 'TypeError' || /Failed to fetch|NetworkError|network|Load failed|timeout|زمان|اتصال/i.test(e.message || '')
}
export const VPN_HINT = 'اگر دانلود انجام نمی‌شود، لطفاً VPN خود را روشن کنید و «تلاش دوباره» را بزنید.'
export const errorText = (j) => (j?.error ? j.error + (j.vpn ? ' — ' + VPN_HINT : '') : '')
function set(s, patch) { const j = { ...(jobs.get(s) ?? {}), ...patch }; jobs.set(s, j); ev.emit('change', s, j); return j }

export function startDownload(s, { audio = true } = {}) {
  const cur = jobs.get(s)
  if (cur?.status === 'running') return cur
  const ctl = new AbortController(), my = gen
  const p = getPrefs(); const total = AYAH_COUNTS[s - 1]
  const put = (patch) => { if (my === gen) set(s, patch) }
  set(s, { status: 'running', done: 0, total: audio ? total * 2 : total, ctl, error: null, vpn: false, audio })
  ;(async () => {
    try {
      let tdone = 0
      const upd = (a) => put({ done: tdone + a })
      const [ar, tr] = await Promise.all([
        streamSurah(CONFIG.ARABIC_EDITION, s, { signal: ctl.signal, need: Infinity }),
        streamSurah(p.translation, s, { signal: ctl.signal, need: Infinity }),
      ])
      tdone = Math.min(ar.items.length, tr.items.length); upd(0)
      if (audio && !(await sampleItems(p.reciter, s))) { // سورهٔ نمونهٔ همراه اپ از قبل بدون شبکه پخش می‌شود
        const au = await streamSurah(p.reciter, s, { signal: ctl.signal, need: Infinity })
        let done = 0, next = 0
        const one = async (it) => {
          // حمد: آینه‌ها هم‌تراز متن‌اند ولی فهرست API شاید نه؛ پس با کلید جدا (m{n}) ذخیره می‌شوند
          const mirrors = mirrorUrls(p.reciter, s, it.n, { forFetch: true })
          const have = (await idb.get('audio', audioKey(p.reciter, s, it.n))) || (s === 1 && await idb.get('audio', audioKey(p.reciter, s, 'm' + it.n)))
          if (it.audio && !have) {
            if (await lowSpace()) throw new Error('فضای ذخیره‌سازی کم است')
            let blob
            // اول آینه‌ها (CORS دارند)، آخر لینک خود API
            const urls = [...mirrors, it.audio]
            let from
            for (let t = 0; t < 3 && !blob; t++) {
              for (const u of urls) {
                try { const r = await fetch(u, { signal: ctl.signal }); if (!r.ok) throw Object.assign(new Error('HTTP ' + r.status), { status: r.status }); blob = await r.blob(); from = u; break }
                catch (e) { if (ctl.signal.aborted) throw e; if (t === 2 && u === urls.at(-1)) throw e }
              }
              if (!blob) await new Promise((r) => setTimeout(r, 500 * (t + 1)))
            }
            await idb.put('audio', audioKey(p.reciter, s, s === 1 && from !== it.audio ? 'm' + it.n : it.n), { blob, stored: Date.now() })
          }
          done++; if (done % 2 === 0 || done === au.items.length) upd(done)
        }
        // سه دریافت هم‌زمان؛ آیه‌ها تقریباً به ترتیب می‌آیند تا ابتدای سوره زودتر قابل‌پخش شود
        await Promise.all(Array.from({ length: 3 }, async () => { while (next < au.items.length) { if (ctl.signal.aborted) throw Object.assign(new Error('paused'), { aborted: true }); await one(au.items[next++]) } }))
      }
      put({ status: 'done', done: total * (audio ? 2 : 1), ctl: null })
    } catch (e) {
      if (e?.aborted || ctl.signal.aborted) put({ status: 'paused', ctl: null })
      else put({ status: 'error', error: e.message || 'خطا', vpn: vpnLikely(e), ctl: null })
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

// ——————— صف دانلود پایدار (S18) ———————
// سوره‌ها یکی‌یکی؛ صف در IndexedDB (meta:dlqueue) ذخیره می‌شود و پس از بستن/باز کردن اپ یا برگشت اینترنت، از همان‌جا (آیهٔ بعدی) ادامه می‌یابد.
// ⚠️ دانلود فقط وقتی اپ باز است ادامه دارد (iOS با بستن اپ متوقف می‌شود؛ دفعهٔ بعد خودکار ادامه می‌یابد).
const Q_KEY = 'dlqueue'
let Q = { list: [], audio: true, paused: false, error: null } // error: {s, msg, vpn}
let qLoaded = false, qBusy = false
const qev = new Emitter()
export const onQueue = (fn) => qev.on('change', fn)
export const onQueueDone = (fn) => qev.on('done', fn)
const qsave = () => { idb.put('meta', Q_KEY, Q); qev.emit('change', queueState()) }
/** وضعیت برای UI: {list, current, done, total, pct, paused, error, active} — done/total بر پایهٔ آیه‌های سورهٔ جاری. */
export function queueState() {
  const cur = Q.list[0], j = cur ? jobs.get(cur) : null
  return { list: [...Q.list], audio: Q.audio, current: cur ?? null, done: j?.done ?? 0, total: j?.total ?? 0, pct: j?.total ? Math.min(100, Math.round(j.done / j.total * 100)) : 0, paused: Q.paused, error: Q.error, active: !!cur && !Q.paused && !Q.error }
}
async function qload() { if (qLoaded) return; qLoaded = true; const st = await idb.get('meta', Q_KEY); if (st && Array.isArray(st.list)) Q = { list: st.list.filter((x) => Number.isInteger(x) && x >= 1 && x <= 114), audio: st.audio !== false, paused: !!st.paused, error: null } }
async function qpump() {
  if (qBusy) return; qBusy = true
  try {
    while (Q.list.length && !Q.paused && !Q.error) {
      const s = Q.list[0]
      const st = await surahStatus(s)
      if (!(st.text && (!Q.audio || st.audio >= st.total || await sampleItems(getPrefs().reciter, s)))) {
        await new Promise((res) => {
          const off = ev.on('change', (k, j) => { if (k === s && j && j.status !== 'running') { off(); res() } })
          const cur = jobs.get(s); if (cur?.status === 'running') return // به کار در حال اجرا وصل می‌شود
          startDownload(s, { audio: Q.audio })
        })
        const j = jobs.get(s)
        if (j?.status === 'error') { Q.error = { s, msg: j.error, vpn: !!j.vpn }; qsave(); break }
        if (j?.status === 'paused') { Q.paused = true; qsave(); break }
      }
      Q.list.shift(); qsave(); qev.emit('done', s)
    }
  } finally { qBusy = false }
}
export async function queueAdd(list, { audio = true } = {}) {
  await qload(); requestPersistence()
  const add = [...new Set(list)].filter((x) => Number.isInteger(x) && x >= 1 && x <= 114 && !Q.list.includes(x))
  if (!add.length) return 0
  Q.audio = Q.list.length ? Q.audio && audio : audio; Q.list.push(...add); Q.paused = false; Q.error = null; qsave(); qpump(); return add.length
}
export async function queueResume() { await qload(); Q.paused = false; Q.error = null; qsave(); qpump() }
export async function queuePause() { await qload(); Q.paused = true; qsave(); const cur = Q.list[0]; if (cur) pauseDownload(cur) }
export async function queueClear() { await qload(); const cur = Q.list[0]; Q.list = []; Q.error = null; Q.paused = false; qsave(); if (cur) pauseDownload(cur) }
/** هنگام شروع اپ و برگشت اینترنت: اگر صف مانده و کاربر متوقفش نکرده ادامه بده. */
export async function initQueue() {
  await qload(); qev.emit('change', queueState())
  if (Q.list.length && !Q.paused) qpump()
  addEventListener('online', () => { if (Q.list.length && Q.error?.vpn && !Q.paused) queueResume() })
  ev.on('change', () => qev.emit('change', queueState()))
}
/** تست/پاک‌سازی کامل: صف را فراموش کن. */
export async function queueReset() { Q = { list: [], audio: true, paused: false, error: null }; qLoaded = true; await idb.del('meta', Q_KEY); qev.emit('change', queueState()) }
