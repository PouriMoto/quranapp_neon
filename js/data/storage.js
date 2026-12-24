// مدیریت داده‌های ذخیره‌شده روی دستگاه: گزارش حجم، حذف متن/صوت هر سوره، پاک‌سازی دانلودها و حذف همهٔ داده‌ها.
import * as idb from '../lib/idb.js'
import { AYAH_COUNTS } from './surah-static.js'
import { pauseAllDownloads, forgetDownloads, queueReset } from './downloads.js'
import { clearFavs } from '../state/favorites.js'
import { haltSyncForWipe } from '../sync/service.js'

/** {usage, quota, persisted} — مقدارها در مرورگرهای بدون پشتیبانی null هستند. */
export async function usageEstimate() {
  try {
    const e = await navigator.storage?.estimate?.()
    const persisted = await navigator.storage?.persisted?.()
    return { usage: e?.usage ?? null, quota: e?.quota ?? null, persisted: !!persisted }
  } catch { return { usage: null, quota: null, persisted: false } }
}

const parseKey = (k) => { const [ed, sn] = String(k).split('|'); return { ed, s: Number(sn) } }
const validS = (s) => Number.isInteger(s) && s >= 1 && s <= 114

/**
 * فهرست سوره‌های دارای داده:
 * rows: [{s, text:[{edition,count,total,complete,bytes}], audio:[{edition,count,bytes}], textBytes, audioBytes}]
 */
export async function savedReport() {
  const [texts, audios] = await Promise.all([idb.entries('text'), idb.entries('audio')])
  const by = new Map()
  const row = (s) => by.get(s) ?? by.set(s, { s, text: [], audio: [], textBytes: 0, audioBytes: 0 }).get(s)
  let textBytes = 0, audioBytes = 0
  for (const [k, v] of texts) {
    const { ed, s } = parseKey(k); if (!validS(s)) continue
    const items = Array.isArray(v?.items) ? v.items : []
    const bytes = new Blob([JSON.stringify(items)]).size
    const r = row(s)
    r.text.push({ edition: ed, count: items.length, total: v?.total || AYAH_COUNTS[s - 1], complete: !!v?.complete, bytes })
    r.textBytes += bytes; textBytes += bytes
  }
  for (const [k, v] of audios) {
    const { ed, s } = parseKey(k); if (!validS(s)) continue
    const r = row(s)
    let a = r.audio.find((x) => x.edition === ed)
    if (!a) r.audio.push(a = { edition: ed, count: 0, bytes: 0 })
    const b = v?.blob?.size ?? 0
    a.count++; a.bytes += b; r.audioBytes += b; audioBytes += b
  }
  return { rows: [...by.values()].sort((a, b) => a.s - b.s), textBytes, audioBytes }
}

async function deleteWhere(store, s) {
  for (const k of await idb.keys(store)) if (parseKey(k).s === s) await idb.del(store, k)
}
/** حذف متن (همهٔ editionها) یک سوره. */
export const deleteSurahText = (s) => deleteWhere('text', s)
/** حذف صوت (همهٔ قاری‌ها) یک سوره. */
export const deleteSurahAudioAll = (s) => deleteWhere('audio', s)

// ——— حذف با «بازگردانی» (toast): قبل از حذف، ورودی‌ها (Blobها ارجاعی‌اند، نه کپی) نگه داشته می‌شوند
const snap = async (store, pred) => (await idb.entries(store)).filter(([k]) => pred(k))
const restore = async (store, list) => { for (const [k, v] of list) await idb.put(store, k, v) }
/** حذف و برگرداندن تابع بازگردانی. */
export async function deleteSurahTextUndo(s) { const a = await snap('text', (k) => parseKey(k).s === s); await deleteSurahText(s); return () => restore('text', a) }
export async function deleteSurahAudioUndo(s) { const a = await snap('audio', (k) => parseKey(k).s === s); await deleteSurahAudioAll(s); return () => restore('audio', a) }
export async function clearDownloadsUndo() {
  const [t, a] = await Promise.all([snap('text', () => true), snap('audio', () => true)])
  await clearDownloads(); return async () => { await restore('text', t); await restore('audio', a) }
}

/** پاک‌سازی دانلودها: متن و صوت. علاقه‌مندی‌ها، یادداشت‌ها و تنظیمات دست‌نخورده می‌مانند. */
export async function clearDownloads() {
  pauseAllDownloads(); await queueReset()
  await idb.clear('text'); await idb.clear('audio')
  forgetDownloads()
}

/** حذف همهٔ داده‌های برنامه روی این دستگاه (IndexedDB + localStorage با پیشوند qn.). */
export async function wipeEverything() {
  haltSyncForWipe() // حذف محلی نباید به ابر منتقل شود
  await clearDownloads()
  await clearFavs(); await idb.clear('meta')
  try { for (const k of Object.keys(localStorage)) if (k.startsWith('qn.')) localStorage.removeItem(k) } catch { /* ignore */ }
  try { sessionStorage.removeItem('qn.redirect') } catch { /* ignore */ }
}

export function formatBytes(n) {
  if (n == null || !Number.isFinite(n)) return '—'
  const u = ['بایت', 'کیلوبایت', 'مگابایت', 'گیگابایت']; let i = 0, v = n
  while (v >= 1024 && i < u.length - 1) { v /= 1024; i++ }
  return `${v.toLocaleString('fa-IR', { maximumFractionDigits: i > 1 ? 1 : 0 })} ${u[i]}`
}
