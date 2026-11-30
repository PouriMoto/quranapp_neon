// قلب سوره/آیه. حافظهٔ هم‌زمان + ذخیرهٔ IndexedDB (store: fav). S7 روی همین ساخته می‌شود (دسته‌بندی/یادداشت).
import * as idb from '../lib/idb.js'
import { Emitter } from '../lib/events.js'
import { track, isTracking } from '../sync/tracker.js'
import { kFav } from '../sync/records.js'

const ev = new Emitter(); const map = new Map(); let ready
export const onFavs = (fn) => ev.on('change', fn)
export const loadFavs = () => (ready ??= idb.entries('fav').then((es) => { for (const [k, v] of es) map.set(k, v) }))
const kS = (s) => `s:${s}`, kA = (s, n) => `a:${s}:${n}`
export const isSurahFav = (s) => map.has(kS(s))
export const isAyahFav = (s, n) => map.has(kA(s, n))
export const allFavs = () => [...map.entries()].map(([k, v]) => ({ key: k, ...v }))
const val = (r) => (r.type === 's' ? { s: r.s, savedAt: r.savedAt } : { s: r.s, n: r.n, savedAt: r.savedAt, tags: [...(r.tags ?? [])], note: r.note ?? '' })
async function toggle(k, rec) {
  if (map.has(k)) { map.delete(k); await idb.del('fav', k); track(k, null) } else { map.set(k, rec); await idb.put('fav', k, rec); track(k, val(rec)) }
  ev.emit('change'); return map.has(k)
}
export const toggleSurahFav = (s) => toggle(kS(s), { type: 's', s, savedAt: Date.now() })
export const toggleAyahFav = (s, n) => toggle(kA(s, n), { type: 'a', s, n, savedAt: Date.now(), tags: [], note: '' })

/** به‌روزرسانی فیلدهای یک آیهٔ ذخیره‌شده (یادداشت، دسته‌ها). */
export async function updateAyah(s, n, patch) {
  const k = kA(s, n), cur = map.get(k); if (!cur) return null
  const rec = { ...cur, ...patch }; map.set(k, rec); await idb.put('fav', k, rec); track(k, val(rec)); ev.emit('change'); return rec
}
export const getAyahRec = (s, n) => map.get(kA(s, n)) ?? null
/** بازگردانی رکورد حذف‌شده (برای «بازگردانی» پس از حذف با یک لمس). */
export async function restoreFav(rec) {
  const k = rec.type === 's' ? kS(rec.s) : kA(rec.s, rec.n)
  map.set(k, rec); await idb.put('fav', k, rec); track(k, val(rec)); ev.emit('change')
}
/** جایگزینی کل گنجینه با فهرست رکوردها (برای ورودی JSON). */
export async function replaceAllFavs(recs) {
  const entries = recs.map((r) => [r.type === 's' ? kS(r.s) : kA(r.s, r.n), r])
  const before = isTracking() ? new Map(map) : null
  map.clear(); for (const [k, v] of entries) map.set(k, v)
  if (before) { for (const [k, v] of entries) { const o = before.get(k); if (!o || JSON.stringify(val(o)) !== JSON.stringify(val(v))) track(k, val(v)) } for (const k of before.keys()) if (!map.has(k)) track(k, null) }
  await idb.clear('fav'); await idb.putMany('fav', entries); ev.emit('change')
}
/** پاک‌سازی کامل محلی (فقط «حذف همهٔ داده‌ها»؛ عمداً به ابر منتقل نمی‌شود). */
export async function clearFavs() { map.clear(); await idb.clear('fav'); ev.emit('change') }
/** رکوردهای خام برای خروجی (بدون فیلد key). */
export const rawFavs = () => [...map.values()].map((v) => ({ ...v }))

/** اعمال تغییرات دریافتی از ابر (بدون ردیابی). puts: [{key, rec}]، dels: [key]. */
export async function applyRemoteFavs(puts, dels) {
  const entries = []
  for (const { key, rec } of puts) { map.set(key, rec); entries.push([key, rec]) }
  if (entries.length) await idb.putMany('fav', entries)
  for (const k of dels) if (map.delete(k)) await idb.del('fav', k)
  ev.emit('change')
}
export const notifyFavs = () => ev.emit('change')
