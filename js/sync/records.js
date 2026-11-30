// رکوردهای همگام‌سازی (S10) — خالص، بدون DOM/شبکه، قابل تست در Node.
// هر چیز همگام‌شدنی یک «رکورد» با کلید ثابت است؛ تضاد = آخرین نوشتن برنده (LWW بر پایهٔ u). حذف = رکورد با d:true (tombstone).
//   a:{s}:{n}   آیهٔ گنجینه {s,n,savedAt,tags,note}      s:{s}   سورهٔ گنجینه {s,savedAt}
//   m:{s}:{n}   کارت حفظ {box,due,last,reps,lapses}      p:{s}:{from}:{to}  بازهٔ مسیر حفظ {s,from,to}   (عضو مجموعه → ادغام اجتماعی)
//   c:{id}      دستهٔ سفارشی {id,name}                    ps      تنظیمات مسیر {newPerDay,listen,autoPlay,cue}
import { AYAH_COUNTS } from '../data/surah-static.js'
import { sanitizeMem, sanitizePlan, DEFAULT_PLAN } from '../memorize/engine.js'

export const KEY_RE = /^(a:\d{1,3}:\d{1,3}|s:\d{1,3}|m:\d{1,3}:\d{1,3}|p:\d{1,3}:\d{1,3}:\d{1,3}|c:[A-Za-z0-9_-]{1,32}|ps)$/
export const ID_RE = /^[A-Za-z0-9_-]{16,64}$/
export const MAX_JSON = 3000
const TAG_RE = /^[A-Za-z0-9_-]{1,32}$/
const DEFAULT_CAT_IDS = ['hope', 'patience', 'calm', 'family']
const countOf = (s) => AYAH_COUNTS[s - 1] ?? 0
const time = (v, d) => (Number.isFinite(v) && v > 0 && v < 4e12 ? v : d)
const inRange = (v, a, b) => Number.isInteger(v) && v >= a && v <= b

export const kFav = (f) => (f.type === 's' ? `s:${f.s}` : `a:${f.s}:${f.n}`)
export const kMem = (k) => `m:${k}`
export const kRange = (it) => `p:${it.s}:${it.from}:${it.to}`
export const kCat = (c) => `c:${c.id}`
export const PLAN_SETTING_KEYS = ['newPerDay', 'listen', 'autoPlay', 'cue', 'fade', 'prev']
export const planSettings = (p) => Object.fromEntries(PLAN_SETTING_KEYS.map((k) => [k, p[k]]))
const sameJson = (a, b) => JSON.stringify(a) === JSON.stringify(b)

/** وضعیت محلی → [{key, v, u}] (u = زمان طبیعی رکورد؛ برای عضوهای بدون زمان، now). فقط برای هم‌ترازی اولیه/بازیابی. */
export function snapshot({ favs, mem, plan, cats }, now) {
  const out = []
  for (const f of favs) {
    if (f.type === 's') out.push({ key: kFav(f), v: { s: f.s, savedAt: f.savedAt }, u: time(f.savedAt, now), nat: true })
    else out.push({ key: kFav(f), v: { s: f.s, n: f.n, savedAt: f.savedAt, tags: [...(f.tags ?? [])], note: f.note ?? '' }, u: time(f.savedAt, now), nat: true })
  }
  for (const [k, r] of Object.entries(mem)) out.push({ key: kMem(k), v: { ...r }, u: time(r.last, 1), nat: true })
  for (const it of plan.items) out.push({ key: kRange(it), v: { s: it.s, from: it.from, to: it.to }, u: now })
  if (!sameJson(planSettings(plan), planSettings(DEFAULT_PLAN))) out.push({ key: 'ps', v: planSettings(plan), u: now })
  for (const c of cats) out.push({ key: kCat(c), v: { id: c.id, name: c.name }, u: now })
  return out
}

/** تغییرات حافظه: [{key, value|null}]. */
export function diffMem(prev, next) {
  const out = []
  for (const [k, r] of Object.entries(next)) if (!prev[k] || !sameJson(prev[k], r)) out.push({ key: kMem(k), value: { ...r } })
  for (const k of Object.keys(prev)) if (!(k in next)) out.push({ key: kMem(k), value: null })
  return out
}
export function diffPlan(prev, next) {
  const out = [], has = (p, it) => p.items.some((x) => x.s === it.s && x.from === it.from && x.to === it.to)
  for (const it of next.items) if (!has(prev, it)) out.push({ key: kRange(it), value: { s: it.s, from: it.from, to: it.to } })
  for (const it of prev.items) if (!has(next, it)) out.push({ key: kRange(it), value: null })
  if (!sameJson(planSettings(prev), planSettings(next))) out.push({ key: 'ps', value: planSettings(next) })
  return out
}
export function diffCats(prev, next) {
  const out = [], by = (l) => new Map(l.map((c) => [c.id, c]))
  const p = by(prev), n = by(next)
  for (const [id, c] of n) if (!p.has(id) || p.get(id).name !== c.name) out.push({ key: kCat(c), value: { id, name: c.name } })
  for (const id of p.keys()) if (!n.has(id)) out.push({ key: `c:${id}`, value: null })
  return out
}

/**
 * رکورد دریافتی از سرور (غیرقابل‌اعتماد) → {key,u,del,kind,value} یا null.
 * rec: {k,u,d,v}. هر مقدار با همان پاک‌سازهای ورودی JSON بازبینی می‌شود.
 */
export function parseRemote(rec) {
  if (!rec || typeof rec.k !== 'string' || !KEY_RE.test(rec.k) || !Number.isFinite(rec.u) || rec.u <= 0 || rec.u >= 4e12) return null
  const key = rec.k, kind = key === 'ps' ? 'ps' : key[0], u = Math.round(rec.u)
  if (rec.d) return { key, u, del: true, kind, value: null }
  const v = rec.v; if (!v || typeof v !== 'object' || Array.isArray(v)) return null
  const p = key.split(':')
  if (kind === 'a') {
    const s = +p[1], n = +p[2]
    if (!inRange(s, 1, 114) || !inRange(n, 1, countOf(s))) return null
    const tags = Array.isArray(v.tags) ? [...new Set(v.tags.filter((g) => typeof g === 'string' && TAG_RE.test(g)))].slice(0, 20) : []
    return { key, u, del: false, kind, value: { type: 'a', s, n, savedAt: time(v.savedAt, u), tags, note: typeof v.note === 'string' ? v.note.trim().slice(0, 1000) : '' } }
  }
  if (kind === 's') {
    const s = +p[1]; if (!inRange(s, 1, 114)) return null
    return { key, u, del: false, kind, value: { type: 's', s, savedAt: time(v.savedAt, u) } }
  }
  if (kind === 'm') {
    const mk = `${p[1]}:${p[2]}`, r = sanitizeMem({ [mk]: v }, countOf)[mk]
    return r ? { key, u, del: false, kind, value: { mk, rec: r } } : null
  }
  if (kind === 'p') {
    const it = sanitizePlan({ items: [{ s: +p[1], from: +p[2], to: +p[3] }] }, countOf).items[0]
    return it ? { key, u, del: false, kind, value: it } : null
  }
  if (kind === 'c') {
    const id = p[1], name = typeof v.name === 'string' ? v.name.trim().slice(0, 24) : ''
    if (!name || DEFAULT_CAT_IDS.includes(id)) return null
    return { key, u, del: false, kind, value: { id, name } }
  }
  if (kind === 'ps') { const s = sanitizePlan({ ...v, items: [] }, countOf); return { key, u, del: false, kind, value: planSettings(s) } }
  return null
}

/** تغییرات پذیرفته‌شده را گروه‌بندی می‌کند تا هر لایهٔ state یک‌بار به‌روز شود. */
export function groupChanges(changes) {
  const g = { favPut: [], favDel: [], memPut: {}, memDel: [], rangePut: [], rangeDel: [], catPut: [], catDel: [], settings: null }
  for (const c of changes) {
    const p = c.key.split(':')
    if (c.kind === 'a' || c.kind === 's') c.del ? g.favDel.push(c.key) : g.favPut.push({ key: c.key, rec: c.value })
    else if (c.kind === 'm') c.del ? g.memDel.push(`${p[1]}:${p[2]}`) : (g.memPut[c.value.mk] = c.value.rec)
    else if (c.kind === 'p') c.del ? g.rangeDel.push({ s: +p[1], from: +p[2], to: +p[3] }) : g.rangePut.push(c.value)
    else if (c.kind === 'c') c.del ? g.catDel.push(p[1]) : g.catPut.push(c.value)
    else if (c.kind === 'ps' && !c.del) g.settings = c.value
  }
  return g
}
