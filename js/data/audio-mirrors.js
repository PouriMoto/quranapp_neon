// منابع جایگزین صوت آیه: فقط منطق انتخاب + وضعیت سلامت. تعریف منابع در sources.js، قاری‌ها در reciters.js.
// در همهٔ این منابع سورهٔ ۱ با شمارش متن هم‌تراز است (آیهٔ ۱ = بسم‌الله).
import { AUDIO_MIRRORS } from './sources.js'
import { baseId } from './reciters.js'
export const MIRRORS = AUDIO_MIRRORS

let status = null // {ok:{<baseId>:[mirrorId…]}} از data/mirrors-status.json (ساختهٔ tests/probe-mirrors.mjs)
export function setMirrorStatus(j) { status = j && j.v === 1 && j.ok && typeof j.ok === 'object' ? j.ok : null }
export async function loadMirrorStatus(base = globalThis.__QN_BASE ?? '') {
  try { const r = await fetch(`${base}/data/mirrors-status.json`); if (r.ok) setMirrorStatus(await r.json()) } catch { /* اختیاری */ }
}
/** آدرس‌های جایگزین آیهٔ (s,n) به ترتیب اولویت؛ منبعی که probe آن را خراب دیده حذف می‌شود.
 *  forFetch: برای دانلود (fetch در مرورگر) منابع بدون CORS کنار گذاشته می‌شوند؛ برای پخش با <audio> لازم نیست. */
export function mirrorUrls(reciter, s, n, { forFetch = false } = {}) {
  const known = status?.[baseId(reciter)]
  return MIRRORS.filter((m) => (!known || known.includes(m.id)) && !(forFetch && m.cors === false)).map((m) => m.url(reciter, s, n)).filter(Boolean)
}
