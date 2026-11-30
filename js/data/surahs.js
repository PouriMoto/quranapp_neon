import { apiGet, ApiError } from './api.js'
import { listOf, surahMeta } from './normalize.js'
import { FA_NAMES, AYAH_COUNTS, MEDINAN } from './surah-static.js'
import * as idb from '../lib/idb.js'

let cache = null
export const staticList = () => FA_NAMES.map((fa, i) => ({ n: i + 1, fa, ar: '', en: '', count: AYAH_COUNTS[i], type: MEDINAN.has(i + 1) ? 'medinan' : 'meccan', builtin: true }))

function merge(apiList) {
  const byN = new Map(apiList.map((s) => [s.n, s]))
  return FA_NAMES.map((fa, i) => {
    const n = i + 1, a = byN.get(n) ?? {}
    return { n, fa, ar: a.ar || '', en: a.en || '', count: a.count || AYAH_COUNTS[i], type: a.type || (MEDINAN.has(n) ? 'medinan' : 'meccan'), builtin: !a.ar }
  })
}

/** فهرست ۱۱۴ سوره. اول کش محلی؛ بدون کش → API؛ ناموفق → فهرست داخلی (نام فارسی + تعداد آیات) با source='builtin'. */
export async function loadSurahs({ force = false } = {}) {
  if (cache && !force) return cache
  const cached = force ? null : await idb.get('meta', 'surahs')
  if (cached?.list?.length === 114) {
    cache = { list: cached.list, source: 'cache' }
    revalidate()
    return cache
  }
  try {
    const r = await apiGet('/surah/', { retries: 1 })
    const list = merge(listOf(r).map(surahMeta).filter((s) => s.n >= 1 && s.n <= 114))
    if (list.every((s) => s.ar)) await idb.put('meta', 'surahs', { list, stored: Date.now() })
    cache = { list, source: 'api' }
  } catch (e) {
    cache = { list: merge([]), source: 'builtin', error: e instanceof ApiError ? e : null }
  }
  return cache
}
async function revalidate() {
  if (!navigator.onLine) return
  try {
    const r = await apiGet('/surah/', { retries: 0 })
    const list = merge(listOf(r).map(surahMeta).filter((s) => s.n >= 1 && s.n <= 114))
    if (list.every((s) => s.ar)) { await idb.put('meta', 'surahs', { list, stored: Date.now() }); cache = { list, source: 'api' } }
  } catch { /* کش قدیمی کافی است */ }
}
export const surahByN = (n) => cache?.list?.[n - 1] ?? staticList()[n - 1]
