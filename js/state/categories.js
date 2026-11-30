// دسته‌بندی شخصی گنجینه: چهار دستهٔ پیش‌فرض + دسته‌های سفارشی (فقط محلی).
import { readJson, writeJson } from '../lib/storage.js'
import { trackAll, isTracking } from '../sync/tracker.js'
import { diffCats } from '../sync/records.js'
export const DEFAULT_CATS = [{ id: 'hope', name: 'امید' }, { id: 'patience', name: 'صبر' }, { id: 'calm', name: 'آرامش' }, { id: 'family', name: 'خانواده' }]
export const getCustomCats = () => readJson('cats', [])
export const allCats = () => [...DEFAULT_CATS, ...getCustomCats()]
export const catName = (id) => allCats().find((c) => c.id === id)?.name ?? ''
export function addCat(name) {
  name = name.trim().slice(0, 24); if (!name) return null
  const ex = allCats().find((c) => c.name === name); if (ex) return ex
  const c = { id: 'c' + Date.now().toString(36), name }; setCustomCats([...getCustomCats(), c]); return c
}
export const removeCat = (id) => setCustomCats(getCustomCats().filter((c) => c.id !== id))
export const setCustomCats = (list) => { const prev = isTracking() ? getCustomCats() : null; const ok = writeJson('cats', list); if (prev) trackAll(diffCats(prev, list)); return ok }
/** اعمال تغییرات دریافتی از ابر (بدون ردیابی). */
export function applyRemoteCats(put, delIds) {
  const cur = getCustomCats().filter((c) => !delIds.includes(c.id))
  for (const c of put) { const i = cur.findIndex((x) => x.id === c.id); i >= 0 ? (cur[i] = { id: c.id, name: c.name }) : cur.push({ id: c.id, name: c.name }) }
  writeJson('cats', cur)
}
