// دریافت تدریجی آیات: دسته‌های کوچک → IndexedDB → شروع نمایش پس از دستهٔ اول.
// ناشناخته‌ها (offset/limit روی /surah/{n}/{edition}) در زمان اجرا تشخیص داده و در meta.caps ذخیره می‌شوند.
import { apiGet, ApiError } from './api.js'
import { ayahsOf, ayahItem, totalOf } from './normalize.js'
import { AYAH_COUNTS } from './surah-static.js'
import { CONFIG } from '../config.js'
import * as idb from '../lib/idb.js'
import { bundledSurah } from './bundle.js'

const key = (edition, s) => `${edition}|${s}`
let caps = null // {offset: true|false|null}
async function getCaps() { return (caps ??= (await idb.get('meta', 'caps')) ?? { offset: null }) }
async function setCaps(patch) { caps = { ...(await getCaps()), ...patch }; await idb.put('meta', 'caps', caps) }

/** رکورد ذخیره‌شده: {items:[پیشوند پیوستهٔ آیات ۱..k], total, complete}. */
/** اول IndexedDB (دانلودشده/خوانده‌شده)، وگرنه متن همراه اپ (data/text-<edition>.json)، وگرنه null. */
export const readStored = async (edition, s) => (await idb.get('text', key(edition, s))) ?? (await bundledSurah(edition, s))

async function fetchRange(edition, s, offset, limit, signal) {
  const c = await getCaps()
  if (limit !== Infinity && c.offset !== false) {
    try {
      const r = await apiGet(`/surah/${s}/${edition}?offset=${offset}&limit=${limit}`, { signal })
      const items = ayahsOf(r).map((a, i) => ayahItem(a, i, offset))
      const total = totalOf(r) || AYAH_COUNTS[s - 1]
      // اگر سرور limit را نادیده گرفته باشد، کل سوره (یا از ابتدا) برمی‌گردد
      if ((items.length > limit && total > limit) || (offset > 0 && items[0]?.n === 1)) {
        await setCaps({ offset: false })
        return { items: items.filter((x) => x.n > offset), total }
      }
      if (c.offset == null && items.length) await setCaps({ offset: true })
      return { items, total }
    } catch (e) {
      if (e instanceof ApiError && !e.network && !e.aborted && [400, 404, 422].includes(e.status)) await setCaps({ offset: false })
      else throw e
    }
  }
  const r = await apiGet(`/surah/${s}/${edition}`, { signal })
  return { items: ayahsOf(r).map((a, i) => ayahItem(a, i)).filter((x) => x.n > offset), total: totalOf(r) || AYAH_COUNTS[s - 1] }
}

const running = new Map() // key → {promise, listeners, ctl, refs, last}
const emit = (run, st) => { for (const fn of run.listeners) fn?.(st.items, st.total, st.complete) }

/**
 * سوره را تدریجی می‌گیرد. onBatch(items, total, complete) با پیشوند پیوستهٔ فعلی صدا زده می‌شود (ابتدا از کش).
 * need: حداقل تعداد آیات لازم برای اولین دسته (لینک مستقیم به آیهٔ دور). need=Infinity → همهٔ سوره در یک درخواست.
 * اگر همین سوره/edition در حال دریافت باشد، به همان دریافت وصل می‌شود (دانلود دوباره نمی‌شود).
 */
export function streamSurah(edition, s, { onBatch, signal, need = 0 } = {}) {
  const k = key(edition, s)
  let run = running.get(k)
  if (!run) {
    const ctl = new AbortController()
    run = { listeners: new Set(), ctl, refs: 0, last: null, need }
    run.promise = (async () => {
      const st = (await readStored(edition, s)) ?? { items: [], total: AYAH_COUNTS[s - 1], complete: false }
      if (st.items.length >= st.total) st.complete = true
      if (st.items.length) { run.last = st; emit(run, st) }
      while (!st.complete) {
        const offset = st.items.length
        const want = offset === 0 ? Math.max(CONFIG.FIRST_BATCH, run.need) : Math.max(CONFIG.BATCH, run.need - offset)
        const { items, total } = await fetchRange(edition, s, offset, want, ctl.signal)
        st.total = total || st.total
        const before = st.items.length
        for (const it of items) if (it.n === st.items.length + 1) st.items.push(it) // فقط ادامهٔ پیوسته
        st.complete = st.items.length >= st.total
        if (st.items.length === before) break // پیشرفتی نبود؛ حلقهٔ بی‌پایان نشود
        await idb.put('text', k, st)
        run.last = st
        emit(run, st)
      }
      return st
    })().finally(() => running.delete(k))
    running.set(k, run)
  }
  run.listeners.add(onBatch); run.refs++
  if (run.last) onBatch?.(run.last.items, run.last.total, run.last.complete)
  const done = () => { run.listeners.delete(onBatch); signal?.removeEventListener('abort', detach) }
  const detach = () => { done(); if (--run.refs <= 0) run.ctl.abort() }
  signal?.addEventListener('abort', detach, { once: true })
  return run.promise.then((r) => { done(); return r }, (e) => { done(); throw e })
}

export async function isComplete(edition, s) { const r = await readStored(edition, s); return !!r?.complete }

/** صبر می‌کند تا حداقل upTo آیهٔ ابتدایی در دسترس باشد (از کش یا دستهٔ اول) و items را برمی‌گرداند؛ دریافت کامل را منتظر نمی‌ماند. */
export function ensureAyahs(edition, s, upTo, signal) {
  return new Promise((resolve, reject) => {
    const ctl = new AbortController(); let done = false
    const finish = (items) => { if (done) return; done = true; resolve(items); queueMicrotask(() => ctl.abort()) }
    signal?.addEventListener('abort', () => { if (!done) { done = true; ctl.abort(); reject(new ApiError('لغو شد', { aborted: true })) } }, { once: true })
    streamSurah(edition, s, { signal: ctl.signal, need: upTo, onBatch: (items) => { if (items.length >= upTo) finish(items) } })
      .then((st) => finish(st.items), (e) => { if (!done) { done = true; reject(e) } })
  })
}
