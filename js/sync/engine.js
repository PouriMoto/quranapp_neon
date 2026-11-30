// موتور همگام‌سازی (بدون DOM): هم‌ترازی اولیه، ارسال صف، دریافت و اعمال. وابستگی‌ها تزریقی‌اند تا در Node تست شود.
// adapters: { read() → {favs, mem, plan, cats}, apply(changes[]) }   (changes خروجی parseRemote)
import { snapshot, parseRemote } from './records.js'

export const PUSH_BATCH = 200
export function createEngine({ store, client, adapters, now = Date.now }) {
  let running = null

  /** هر رکورد محلیِ بدون ساعت (یا جدیدتر از ساعتش) را در صف می‌گذارد. بعد از فعال‌سازی و در هر شروع اجرا می‌شود. */
  function reconcile() {
    let n = 0
    // عضوهای بی‌زمان (بازه/دسته/تنظیمات) فقط یک‌بار وارد صف می‌شوند
    for (const r of snapshot(adapters.read(), now())) {
      const c = store.clockOf(r.key)
      if (c == null || (r.nat && r.u > c)) { store.touch(r.key, r.v, r.u); n++ }
    }
    return n
  }

  function accept(raws, out) {
    const ch = []
    for (const raw of raws) {
      const p = parseRemote(raw)
      if (!p) { out.invalid++; continue }
      const c = store.clockOf(p.key)
      if (c != null && p.u <= c) continue // نسخهٔ ما جدیدتر یا برابر است
      ch.push(p)
    }
    if (ch.length) { adapters.apply(ch); for (const p of ch) store.accept(p.key, p.u); out.applied += ch.length }
  }

  async function run() {
    const out = { pushed: 0, pulled: 0, applied: 0, rejected: 0, invalid: 0 }
    // ۱) ارسال
    for (;;) {
      const ops = store.batch(PUSH_BATCH); if (!ops.length) break
      const res = await client.push(ops)
      const byKey = new Map((res.results ?? []).map((x) => [x.k, x])), won = []
      for (const op of ops) {
        const r = byKey.get(op.k)
        if (!r) { out.rejected++; store.ack(op.k, op.u); continue }
        if (r.status === 'ok') { if (Number.isFinite(r.u) && r.u < op.u) store.adopt(op.k, op.u, r.u); store.ack(op.k, op.u); out.pushed++ }
        else if (r.status === 'stale' && r.rec) { store.ack(op.k, op.u); won.push(r.rec) } // سرور نسخهٔ جدیدتری دارد
        else { store.ack(op.k, op.u); out.rejected++ }
      }
      if (won.length) {
        // نسخهٔ سرور برنده است؛ حتی اگر ساعت محلی بزرگ‌تر بود
        for (const w of won) { const p = parseRemote(w); if (p) { adapters.apply([p]); store.accept(p.key, p.u); out.applied++ } }
      }
    }
    // ۲) دریافت
    for (let guard = 0; guard < 100; guard++) {
      const r = await client.pull(store.cursor, 1000)
      const recs = r.records ?? []; out.pulled += recs.length
      accept(recs, out)
      if (Number.isFinite(r.next) && r.next >= store.cursor) store.setCursor(r.next)
      if (!r.more) break
    }
    await store.flush()
    return out
  }
  /** یک همگام‌سازی کامل؛ اگر در جریان باشد همان Promise برمی‌گردد. */
  const sync = () => (running ??= run().finally(() => { running = null }))
  return { reconcile, sync, get busy() { return !!running } }
}
