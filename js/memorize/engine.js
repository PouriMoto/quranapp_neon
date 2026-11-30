// هستهٔ خالص الگوریتم حفظ و مرور فاصله‌دار (بدون DOM/ذخیره‌سازی؛ در Node تست می‌شود).
// اصول: خودارزیابی سه‌حالته، جعبه‌های لایتنر با فاصلهٔ ملایم، «بدون استریک و بدون ذنب‌آفرینی» —
// عقب‌افتادن مرور هرگز جریمه نمی‌شود؛ فقط آماده‌ی مرور می‌شود. رکورد هر آیه کلید `s:n` در `qn.mem`:
// { box:0..5, due:ms, last:ms, reps, lapses }  (آیهٔ بدون رکورد = «تازه»)
export const MIN = 60000, DAY = 86400000
export const BOX_DAYS = [10 / 1440, 1, 3, 7, 14, 30] // فاصلهٔ هر جعبه (روز): ۱۰ دقیقه، ۱، ۳، ۷، ۱۴، ۳۰
export const MAX_BOX = BOX_DAYS.length - 1
export const RATINGS = ['again', 'hard', 'good']
export const SOLID_BOX = 4 // از این جعبه به بالا (فاصلهٔ ≥ ۱۴ روز) «تثبیت‌شده» است

export const keyOf = (s, n) => `${s}:${n}`
export function parseKey(k) {
  const m = /^(\d{1,3}):(\d{1,3})$/.exec(String(k)); if (!m) return null
  return { s: +m[1], n: +m[2] }
}
const newRec = (now) => ({ box: 0, due: now, last: 0, reps: 0, lapses: 0 })

/** 'new' | 'learning' | 'review'(آمادهٔ مرور) | 'solid' */
export function statusOf(rec, now) {
  if (!rec || !rec.reps) return 'new'
  if (rec.due <= now) return 'review'
  return rec.box >= SOLID_BOX ? 'solid' : 'learning'
}

/** rating: 'again' (نتوانستم) | 'hard' (سخت بود) | 'good' (یاد دارم). رکورد تازه برمی‌گرداند. */
export function applyRating(rec, rating, now) {
  if (!RATINGS.includes(rating)) throw new Error('rating نامعتبر: ' + rating)
  const r = { ...(rec?.reps ? rec : newRec(now)) }
  r.reps++; r.last = now
  if (rating === 'again') { r.lapses++; r.box = Math.max(0, r.box - 2); r.due = now + BOX_DAYS[0] * DAY } // افت ملایم، تلاش دوباره کمی بعد
  else if (rating === 'hard') { r.box = Math.min(MAX_BOX, Math.max(1, r.box)); r.due = now + Math.max(BOX_DAYS[0], BOX_DAYS[r.box] * 0.5) * DAY }
  else { r.box = Math.min(MAX_BOX, r.box + 1); r.due = now + BOX_DAYS[r.box] * DAY }
  return r
}

/** کلیدهای آمادهٔ مرور؛ قدیمی‌ترین سررسید اول. */
export function dueKeys(mem, now) {
  return Object.entries(mem).filter(([, r]) => r?.reps && r.due <= now).sort((a, b) => a[1].due - b[1].due).map(([k]) => k)
}

/** شمارش آیه‌های سررسیدشونده: [آماده‌اکنون، تا ۱ روز، تا ۲ روز، …، تا days روز] */
export function forecast(mem, now, days = 7) {
  const out = Array(days + 1).fill(0)
  for (const r of Object.values(mem)) {
    if (!r?.reps) continue
    const d = r.due <= now ? 0 : Math.min(days, Math.ceil((r.due - now) / DAY))
    out[d]++
  }
  return out
}

export function counts(mem, now) {
  const c = { new: 0, learning: 0, review: 0, solid: 0 }
  for (const r of Object.values(mem)) if (r?.reps) c[statusOf(r, now)]++
  return c
}
/** پیشرفت هر سوره: {s: {learning, review, solid, started}} */
export function bySurah(mem, now) {
  const out = {}
  for (const [k, r] of Object.entries(mem)) {
    const p = parseKey(k); if (!p || !r?.reps) continue
    const o = out[p.s] ??= { learning: 0, review: 0, solid: 0, started: 0 }
    o[statusOf(r, now)]++; o.started++
  }
  return out
}

// ——— مسیر حفظ (plan): { items:[{s,from,to}], newPerDay, listen, autoPlay, cue }
export const DEFAULT_PLAN = { items: [], newPerDay: 5, listen: 3, autoPlay: true, cue: true, fade: true, prev: true } // fade: محو تدریجی در یادآوری · prev: نمایش آیهٔ قبل به‌عنوان سرنخ
export const PLAN_LIMITS = { newPerDay: [1, 30], listen: [1, 20] }
export function totalInPlan(plan) { return plan.items.reduce((a, it) => a + (it.to - it.from + 1), 0) }
/** آیه‌های تازهٔ بعدی به ترتیب مسیر (هنوز شروع‌نشده). */
export function nextNew(plan, mem, limit) {
  const out = [], seen = new Set()
  for (const it of plan.items) for (let n = it.from; n <= it.to && out.length < limit; n++) {
    const k = keyOf(it.s, n)
    if (!mem[k]?.reps && !seen.has(k)) { seen.add(k); out.push({ s: it.s, n }) }
  }
  return out
}
export function planProgress(it, mem, now) {
  let started = 0, solid = 0
  for (let n = it.from; n <= it.to; n++) { const r = mem[keyOf(it.s, n)]; if (r?.reps) { started++; if (statusOf(r, now) === 'solid') solid++ } }
  return { started, solid, total: it.to - it.from + 1 }
}

// ——— جلسه
/** ساخت جلسه: ابتدا مرورهای آماده، سپس آیه‌های تازه (به اندازهٔ سهمیهٔ باقی‌ماندهٔ امروز). */
export function buildSession({ mem, plan, now, newBudget = plan.newPerDay, maxReview = 15, only = null }) {
  const review = only === 'new' ? [] : dueKeys(mem, now).slice(0, maxReview).map((k) => ({ ...parseKey(k), kind: 'review' }))
  const fresh = only === 'review' ? [] : nextNew(plan, mem, Math.max(0, newBudget)).map((x) => ({ ...x, kind: 'new' }))
  return { cards: [...review, ...fresh].map((c) => ({ ...c, key: keyOf(c.s, c.n) })), i: 0, results: [], retried: {}, startedAt: now }
}
export const currentCard = (session) => session.cards[session.i] ?? null
export const isDone = (session) => session.i >= session.cards.length

/** ثبت پاسخ کارت جاری. {session, mem} جدید برمی‌گرداند. «نتوانستم» یک‌بار کارت را به انتهای جلسه برمی‌گرداند (نه بیشتر). */
export function answer(session, mem, rating, now) {
  const card = currentCard(session); if (!card) return { session, mem }
  const nextMem = { ...mem, [card.key]: applyRating(mem[card.key], rating, now) }
  const cards = [...session.cards], retried = { ...session.retried }
  if (rating === 'again' && !retried[card.key]) { retried[card.key] = 1; cards.push({ ...card, retry: true }) }
  return { session: { ...session, cards, retried, i: session.i + 1, results: [...session.results, { key: card.key, kind: card.kind, rating, retry: !!card.retry }] }, mem: nextMem }
}

/** خلاصهٔ جلسه بر پایهٔ آخرین پاسخ هر آیه. */
export function summarize(session, mem, now) {
  const last = new Map(), kind = new Map()
  for (const r of session.results) { last.set(r.key, r.rating); if (!kind.has(r.key)) kind.set(r.key, r.kind) }
  const keys = [...last.keys()]
  const newKeys = keys.filter((k) => kind.get(k) === 'new' && last.get(k) !== 'again')
  return {
    total: keys.length, answers: session.results.length,
    learned: newKeys.length, learnedKeys: newKeys,
    reviewed: keys.filter((k) => kind.get(k) === 'review').length,
    good: keys.filter((k) => last.get(k) === 'good').length,
    hard: keys.filter((k) => last.get(k) === 'hard').length,
    again: keys.filter((k) => last.get(k) === 'again').length,
    forecast: forecast(mem, now, 7), counts: counts(mem, now),
  }
}

// ——— گزارش روزانه (فقط شمارش؛ هیچ استریکی محاسبه نمی‌شود)
export function dayKey(now) { const d = new Date(now); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
export function addToLog(log, now, sum) {
  const k = dayKey(now), cur = log[k] ?? { learned: 0, reviewed: 0, again: 0 }
  const next = { ...log, [k]: { learned: cur.learned + sum.learned, reviewed: cur.reviewed + sum.reviewed, again: cur.again + sum.again } }
  const keys = Object.keys(next).sort(); return Object.fromEntries(keys.slice(-60).map((d) => [d, next[d]]))
}
export const learnedToday = (log, now) => log[dayKey(now)]?.learned ?? 0

// ——— اعتبارسنجی (ورودی JSON و ذخیرهٔ محلی)
const num = (v, a, b, d) => (Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : d)
export function sanitizeMem(obj, countOf = () => 286) {
  const out = {}
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return out
  let n = 0
  for (const [k, r] of Object.entries(obj)) {
    const p = parseKey(k)
    if (!p || p.s < 1 || p.s > 114 || p.n < 1 || p.n > countOf(p.s) || !r || typeof r !== 'object' || !(r.reps >= 1)) continue
    if (++n > 6236) break
    out[k] = { box: Math.round(num(r.box, 0, MAX_BOX, 0)), due: num(r.due, 0, 4e12, 0), last: num(r.last, 0, 4e12, 0), reps: Math.round(num(r.reps, 1, 1e5, 1)), lapses: Math.round(num(r.lapses, 0, 1e5, 0)) }
  }
  return out
}
export function sanitizePlan(p, countOf = () => 286) {
  const o = { ...DEFAULT_PLAN, items: [] }
  if (!p || typeof p !== 'object') return o
  o.newPerDay = Math.round(num(p.newPerDay, ...PLAN_LIMITS.newPerDay, DEFAULT_PLAN.newPerDay))
  o.listen = Math.round(num(p.listen, ...PLAN_LIMITS.listen, DEFAULT_PLAN.listen))
  if (typeof p.autoPlay === 'boolean') o.autoPlay = p.autoPlay
  if (typeof p.cue === 'boolean') o.cue = p.cue
  if (typeof p.fade === 'boolean') o.fade = p.fade
  if (typeof p.prev === 'boolean') o.prev = p.prev
  for (const it of Array.isArray(p.items) ? p.items.slice(0, 114) : []) {
    if (!it || !Number.isInteger(it.s) || it.s < 1 || it.s > 114) continue
    const c = countOf(it.s)
    if (!Number.isInteger(it.from) || !Number.isInteger(it.to) || it.from < 1 || it.to > c || it.from > it.to) continue
    o.items.push({ s: it.s, from: it.from, to: it.to })
  }
  return o
}
/** ادغام پیشرفت: برای هر آیه رکوردِ تازه‌تر (last بزرگ‌تر) می‌ماند. */
export function mergeMem(a, b) {
  const out = { ...a }
  for (const [k, r] of Object.entries(b)) if (!out[k] || (r.last ?? 0) > (out[k].last ?? 0)) out[k] = r
  return out
}
export function mergePlan(a, b) {
  const items = [...a.items]
  for (const it of b?.items ?? []) if (!items.some((x) => x.s === it.s && x.from === it.from && x.to === it.to)) items.push(it)
  return { ...a, items }
}

// ——— افزودن یک آیه به مسیر (از جستجو/گنجینه). خالص؛ plan ورودی تغییر نمی‌کند.
export const PLAN_MAX_ITEMS = 114
/** آیا آیهٔ (s,n) داخل یکی از بازه‌های مسیر هست؟ */
export const inPlan = (plan, s, n) => plan.items.some((it) => it.s === s && n >= it.from && n <= it.to)
/**
 * آیه را به مسیر می‌افزاید. اگر کنار/روی بازه‌ای از همان سوره باشد، همان بازه بزرگ می‌شود (و بازه‌های به‌هم‌رسیده یکی می‌شوند).
 * → {plan, status:'exists'|'extended'|'added'|'full'|'invalid'}
 */
export function addAyahToPlan(plan, s, n, countOf = () => 286) {
  if (!Number.isInteger(s) || s < 1 || s > 114 || !Number.isInteger(n) || n < 1 || n > countOf(s)) return { plan, status: 'invalid' }
  if (inPlan(plan, s, n)) return { plan, status: 'exists' }
  const items = plan.items.map((it) => ({ ...it }))
  const near = items.find((it) => it.s === s && (n === it.from - 1 || n === it.to + 1))
  if (near) {
    near.from = Math.min(near.from, n); near.to = Math.max(near.to, n)
    // ادغام با بازهٔ دیگری که اکنون به آن رسیده
    for (let i = items.length - 1; i >= 0; i--) {
      const o = items[i]
      if (o !== near && o.s === s && o.from <= near.to + 1 && o.to >= near.from - 1) { near.from = Math.min(near.from, o.from); near.to = Math.max(near.to, o.to); items.splice(i, 1) }
    }
    return { plan: { ...plan, items }, status: 'extended' }
  }
  if (items.length >= PLAN_MAX_ITEMS) return { plan, status: 'full' }
  items.push({ s, from: n, to: n })
  return { plan: { ...plan, items }, status: 'added' }
}

/** افزودن بازهٔ آیات (مثلاً کل یک سوره). بازه‌های هم‌پوشان/مجاور همان سوره ادغام می‌شوند. → {plan, status:'added'|'exists'|'full'|'invalid'} */
export function addRangeToPlan(plan, s, from, to, countOf = () => 286) {
  if (!Number.isInteger(s) || s < 1 || s > 114 || !Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from || to > countOf(s)) return { plan, status: 'invalid' }
  let covered = true
  for (let n = from; n <= to && covered; n++) if (!inPlan(plan, s, n)) covered = false
  if (covered) return { plan, status: 'exists' }
  const items = plan.items.map((it) => ({ ...it })); let lo = from, hi = to
  for (let i = items.length - 1; i >= 0; i--) { const it = items[i]; if (it.s === s && it.from <= hi + 1 && it.to >= lo - 1) { lo = Math.min(lo, it.from); hi = Math.max(hi, it.to); items.splice(i, 1) } }
  if (items.length >= PLAN_MAX_ITEMS) return { plan, status: 'full' }
  items.push({ s, from: lo, to: hi })
  return { plan: { ...plan, items }, status: 'added' }
}
