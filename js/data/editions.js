import { apiGet } from './api.js'
import { listOf } from './normalize.js'
import * as idb from '../lib/idb.js'
import { CONFIG } from '../config.js'
import { arabicName } from './reciters.js'
import { canonicalAudioId } from './sources.js'

let cache = null
/** فهرست editionها {translations:[{id,name}], reciters:[{id,name}]} — از /edition/ (همان endpoint POC). */
export async function loadEditions() {
  if (cache) return cache
  const stored = await idb.get('meta', 'editions')
  if (stored?.translations?.length || stored?.reciters?.length) { cache = { ...stored, reciters: (stored.reciters || []).map((r) => ({ ...r, name: arabicName(r.id, r.en || r.name) })) }; refresh(); return cache }
  return (cache = await refresh())
}
async function refresh() {
  try {
    const all = listOf(await apiGet('/edition/', { retries: 1 }))
    // API شناسه‌های تکراری هم برمی‌گرداند (مثلاً دو بار ar.abdulbasitmurattal.hafs) → یکتا می‌کنیم
    const uniq = (arr) => [...new Map(arr.filter((x) => x.id).map((x) => [x.id, x])).values()]
    const translations = uniq(all.filter((e) => e.format === 'text' && e.language === 'fa' && String(e.type).includes('translation'))
      .map((e) => ({ id: e.identifier, name: e.name || e.englishName || e.identifier })))
    const reciters = uniq(all.filter((e) => e.format === 'audio' && (!e.language || e.language === 'ar'))
      .map((e) => ({ id: canonicalAudioId(e.identifier), name: arabicName(e.identifier, e.englishName || e.name), en: e.englishName || '' })))
    cache = { translations, reciters, stored: Date.now() }
    if (translations.length || reciters.length) await idb.put('meta', 'editions', cache)
  } catch { /* بدون شبکه: پیش‌فرض‌های داخلی */ }
  return cache ?? fallbackEditions()
}
export const fallbackEditions = () => ({
  translations: [{ id: CONFIG.DEFAULT_TRANSLATION, name: 'فولادوند' }],
  reciters: [{ id: CONFIG.DEFAULT_RECITER, name: arabicName(CONFIG.DEFAULT_RECITER, 'Abdul Basit (Murattal)') }],
})
