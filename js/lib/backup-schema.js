// فرمت پشتیبان JSON: ساخت، اعتبارسنجی سخت‌گیرانه و برنامهٔ ادغام/جایگزینی. بدون وابستگی به DOM (قابل تست در Node).
// فایل ورودی «دادهٔ غیرقابل‌اعتماد» است: هر فیلد بازبینی می‌شود؛ شناسهٔ edition وارد مسیر API می‌شود پس الگوی سخت دارد.
import { AYAH_COUNTS } from '../data/surah-static.js'
import { RATES } from '../player/rate.js'
import { sanitizeMem, sanitizePlan, DEFAULT_PLAN } from '../memorize/engine.js'
const countOf = (s) => AYAH_COUNTS[s - 1] ?? 0

export const APP_ID = 'quranhub-neon'
export const FORMAT = 1
export const MAX_BYTES = 5 * 1024 * 1024
const ID_RE = /^[A-Za-z0-9_.\-]{1,80}$/
const TAG_RE = /^[A-Za-z0-9_\-]{1,32}$/
const int = (v) => (Number.isInteger(v) ? v : NaN)
const inRange = (v, a, b) => Number.isInteger(v) && v >= a && v <= b
const clampInt = (v, a, b) => Math.min(b, Math.max(a, Math.round(v)))
const time = (v, fallback) => (Number.isFinite(v) && v > 0 && v < 4e12 ? v : fallback)

/** parts: {treasury, categories, notes, prefs} (بولی). src: {favs: رکوردهای خام, customCats, prefs} */
export function buildBackup(src, parts, now = Date.now()) {
  const out = { app: APP_ID, format: FORMAT, exportedAt: new Date(now).toISOString(), includes: [] }
  if (parts.treasury) {
    out.includes.push('treasury')
    out.treasury = {
      surahs: src.favs.filter((f) => f.type === 's').map((f) => ({ s: f.s, savedAt: f.savedAt })),
      ayahs: src.favs.filter((f) => f.type === 'a').map((f) => {
        const r = { s: f.s, n: f.n, savedAt: f.savedAt }
        if (parts.categories && f.tags?.length) r.tags = [...f.tags]
        if (parts.notes && f.note) r.note = f.note
        return r
      }),
    }
    if (parts.notes) out.includes.push('notes')
  }
  if (parts.categories) { out.includes.push('categories'); out.categories = { custom: src.customCats.map((c) => ({ id: c.id, name: c.name })) } }
  if (parts.prefs) { out.includes.push('prefs'); out.prefs = { ...src.prefs } }
  if (parts.memory && src.memory) { out.includes.push('memory'); out.memory = { cards: src.memory.cards, plan: src.memory.plan } }
  return out
}

export function sanitizePrefs(p) {
  const o = {}
  if (!p || typeof p !== 'object') return o
  if (['system', 'light', 'dark'].includes(p.theme)) o.theme = p.theme
  if (Number.isFinite(p.arabicSize)) o.arabicSize = clampInt(p.arabicSize, 22, 52)
  if (Number.isFinite(p.trSize)) o.trSize = clampInt(p.trSize, 12, 26)
  if (['amiri', 'scheherazade'].includes(p.arabicFont)) o.arabicFont = p.arabicFont
  for (const k of ['showTranslation', 'continuous', 'followPlayback']) if (typeof p[k] === 'boolean') o[k] = p[k]
  for (const k of ['translation', 'reciter']) if (typeof p[k] === 'string' && ID_RE.test(p[k])) o[k] = p[k]
  if (RATES.includes(p.rate)) o.rate = p.rate
  if (['system', 'on', 'off'].includes(p.reduceMotion)) o.reduceMotion = p.reduceMotion
  if (p.repeat && typeof p.repeat === 'object') {
    const r = p.repeat
    if (['off', 'ayah', 'range'].includes(r.mode)) {
      const from = inRange(r.from, 1, 286) ? r.from : 1
      o.repeat = { mode: r.mode, count: inRange(r.count, 0, 99) ? r.count : 3, from, to: inRange(r.to, from, 286) ? r.to : from }
    }
  }
  return o
}

/** → {ok:true, data, counts} | {ok:false, error} */
export function parseBackup(text, { now = Date.now(), defaultCatIds = [] } = {}) {
  if (typeof text !== 'string' || !text.trim()) return { ok: false, error: 'فایل خالی است' }
  if (text.length > MAX_BYTES) return { ok: false, error: 'فایل بیش از حد بزرگ است' }
  let j
  try { j = JSON.parse(text) } catch { return { ok: false, error: 'فایل JSON معتبر نیست' } }
  if (!j || typeof j !== 'object' || Array.isArray(j) || j.app !== APP_ID) return { ok: false, error: 'این فایل، پشتیبان قرآن نئون نیست' }
  if (!Number.isInteger(j.format) || j.format < 1) return { ok: false, error: 'نسخهٔ فایل نامشخص است' }
  if (j.format > FORMAT) return { ok: false, error: 'این فایل با نسخهٔ جدیدتری ساخته شده؛ برنامه را به‌روز کنید' }

  const data = { surahs: [], ayahs: [], cats: [], prefs: {}, hasTreasury: false, hasCats: false, hasNotes: false, hasPrefs: false, hasMemory: false, memory: { cards: {}, plan: { ...DEFAULT_PLAN, items: [] } } }
  const skipped = { ayahs: 0, surahs: 0, cats: 0 }

  if (j.treasury != null) {
    const t = j.treasury
    if (typeof t !== 'object' || Array.isArray(t)) return { ok: false, error: 'بخش گنجینه نامعتبر است' }
    if ((t.surahs != null && !Array.isArray(t.surahs)) || (t.ayahs != null && !Array.isArray(t.ayahs))) return { ok: false, error: 'بخش گنجینه نامعتبر است' }
    if ((t.surahs?.length ?? 0) > 114 || (t.ayahs?.length ?? 0) > 6236) return { ok: false, error: 'گنجینه بیش از حد بزرگ است' }
    data.hasTreasury = true
    const seenS = new Set()
    for (const x of t.surahs ?? []) {
      if (!x || !inRange(x.s, 1, 114) || seenS.has(x.s)) { skipped.surahs++; continue }
      seenS.add(x.s); data.surahs.push({ type: 's', s: x.s, savedAt: time(x.savedAt, now) })
    }
    const seenA = new Set()
    for (const x of t.ayahs ?? []) {
      if (!x || !inRange(x.s, 1, 114) || !inRange(x.n, 1, AYAH_COUNTS[x.s - 1]) || seenA.has(`${x.s}:${x.n}`)) { skipped.ayahs++; continue }
      seenA.add(`${x.s}:${x.n}`)
      const tags = Array.isArray(x.tags) ? [...new Set(x.tags.filter((g) => typeof g === 'string' && TAG_RE.test(g)))].slice(0, 20) : []
      const note = typeof x.note === 'string' ? x.note.trim().slice(0, 1000) : ''
      if (note) data.hasNotes = true
      data.ayahs.push({ type: 'a', s: x.s, n: x.n, savedAt: time(x.savedAt, now), tags, note })
    }
  }
  if (j.categories != null) {
    const c = j.categories
    if (typeof c !== 'object' || Array.isArray(c) || (c.custom != null && !Array.isArray(c.custom))) return { ok: false, error: 'بخش دسته‌ها نامعتبر است' }
    if ((c.custom?.length ?? 0) > 200) return { ok: false, error: 'تعداد دسته‌ها بیش از حد است' }
    data.hasCats = true
    const ids = new Set(defaultCatIds)
    for (const x of c.custom ?? []) {
      const name = typeof x?.name === 'string' ? x.name.trim().slice(0, 24) : ''
      if (!x || typeof x.id !== 'string' || !TAG_RE.test(x.id) || ids.has(x.id) || !name) { skipped.cats++; continue }
      ids.add(x.id); data.cats.push({ id: x.id, name })
    }
  }
  if (j.prefs != null) {
    if (typeof j.prefs !== 'object' || Array.isArray(j.prefs)) return { ok: false, error: 'بخش تنظیمات نامعتبر است' }
    data.hasPrefs = true; data.prefs = sanitizePrefs(j.prefs)
  }
  if (j.memory != null) {
    if (typeof j.memory !== 'object' || Array.isArray(j.memory)) return { ok: false, error: 'بخش حفظ نامعتبر است' }
    data.hasMemory = true
    data.memory = { cards: sanitizeMem(j.memory.cards, countOf), plan: sanitizePlan(j.memory.plan, countOf) }
  }
  if (!data.hasTreasury && !data.hasCats && !data.hasPrefs && !data.hasMemory) return { ok: false, error: 'فایل هیچ داده‌ای برای ورود ندارد' }
  return { ok: true, data, skipped, counts: { surahs: data.surahs.length, ayahs: data.ayahs.length, cats: data.cats.length, notes: data.ayahs.filter((a) => a.note).length, prefs: Object.keys(data.prefs).length, memory: Object.keys(data.memory.cards).length } }
}

/**
 * برنامهٔ ورود (خالص). existing: {favs: رکوردهای خام, customCats}. mode: 'merge' | 'replace'.
 * فقط بخش‌هایی که در فایل بوده‌اند اثر می‌گذارند. → {favs, customCats}
 */
export function planImport(existing, data, mode, defaultCatIds) {
  let cats = existing.customCats.map((c) => ({ ...c }))
  const idMap = new Map()
  if (data.hasCats) {
    if (mode === 'replace') cats = []
    for (const c of data.cats) {
      const byId = cats.find((x) => x.id === c.id), byName = cats.find((x) => x.name === c.name)
      if (byId) idMap.set(c.id, byId.id)
      else if (byName) idMap.set(c.id, byName.id)
      else { cats.push({ ...c }); idMap.set(c.id, c.id) }
    }
  }
  const known = new Set([...defaultCatIds, ...cats.map((c) => c.id)])
  const mapTags = (tags) => [...new Set(tags.map((t) => idMap.get(t) ?? t).filter((t) => known.has(t)))]

  let favs = existing.favs.map((f) => ({ ...f, tags: f.tags ? [...f.tags] : f.tags }))
  if (data.hasTreasury) {
    if (mode === 'replace') favs = []
    const idx = new Map(favs.map((f, i) => [f.type === 's' ? `s:${f.s}` : `a:${f.s}:${f.n}`, i]))
    for (const s of data.surahs) { if (!idx.has(`s:${s.s}`)) { idx.set(`s:${s.s}`, favs.length); favs.push({ ...s }) } }
    for (const a of data.ayahs) {
      const k = `a:${a.s}:${a.n}`, i = idx.get(k)
      if (i == null) { idx.set(k, favs.length); favs.push({ ...a, tags: mapTags(a.tags) }) }
      else { const cur = favs[i]; favs[i] = { ...cur, tags: mapTags([...(cur.tags ?? []), ...a.tags]), note: cur.note || a.note || '' } }
    }
  }
  // حذف برچسب دسته‌هایی که دیگر وجود ندارند (مثلاً پس از جایگزینی دسته‌ها)
  favs = favs.map((f) => (f.type === 'a' ? { ...f, tags: (f.tags ?? []).filter((t) => known.has(t)) } : f))
  return { favs, customCats: cats }
}
