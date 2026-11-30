// لایهٔ ذخیره‌سازی پیشرفت حفظ (localStorage: qn.mem / qn.memplan / qn.memlog). منطق در memorize/engine.js.
import { readJson, writeJson, removeKey } from '../lib/storage.js'
import { AYAH_COUNTS } from '../data/surah-static.js'
import * as E from '../memorize/engine.js'
import { track, trackAll, isTracking } from '../sync/tracker.js'
import { diffMem, diffPlan, kMem } from '../sync/records.js'

export const STATUS = { new: 'تازه', learning: 'در حال یادگیری', review: 'نیازمند مرور', solid: 'تثبیت‌شده' }
const countOf = (s) => AYAH_COUNTS[s - 1] ?? 0

export const getMem = () => E.sanitizeMem(readJson('mem', {}), countOf)
export const setMem = (m) => { const prev = isTracking() ? readJson('mem', {}) : null; const ok = writeJson('mem', m); if (prev) trackAll(diffMem(prev, m)); return ok }
export const getPlan = () => E.sanitizePlan(readJson('memplan', null), countOf)
export const setPlan = (p) => { const prev = isTracking() ? E.sanitizePlan(readJson('memplan', null), countOf) : null, next = E.sanitizePlan(p, countOf); const ok = writeJson('memplan', next); if (prev) trackAll(diffPlan(prev, next)); return ok }
export const getLog = () => { const l = readJson('memlog', {}); return l && typeof l === 'object' && !Array.isArray(l) ? l : {} }
export const setLog = (l) => writeJson('memlog', l)
export const clearMemory = () => {
  if (isTracking()) { const m = readJson('mem', {}); for (const k of Object.keys(m)) track(kMem(k), null); trackAll(diffPlan(E.sanitizePlan(readJson('memplan', null), countOf), E.sanitizePlan(null, countOf))) }
  removeKey('mem'); removeKey('memplan'); removeKey('memlog')
}
/** اعمال تغییرات دریافتی از ابر (بدون ردیابی). */
export function applyRemoteMem(put, del) {
  const m = readJson('mem', {}); Object.assign(m, put); for (const k of del) delete m[k]; writeJson('mem', m)
}
export function applyRemotePlan({ rangePut, rangeDel, settings }) {
  const cur = E.sanitizePlan(readJson('memplan', null), countOf), has = (it) => cur.items.some((x) => x.s === it.s && x.from === it.from && x.to === it.to)
  cur.items = cur.items.filter((it) => !rangeDel.some((d) => d.s === it.s && d.from === it.from && d.to === it.to))
  for (const it of rangePut) if (!has(it) && cur.items.length < E.PLAN_MAX_ITEMS) cur.items.push(it)
  writeJson('memplan', E.sanitizePlan(settings ? { ...cur, ...settings } : cur, countOf))
}
export const memoryCount = () => Object.keys(getMem()).length
export const getStatus = (s, n, now = Date.now()) => E.statusOf(getMem()[E.keyOf(s, n)], now)
