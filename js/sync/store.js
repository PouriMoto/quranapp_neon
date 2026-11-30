// وضعیت پایدار همگام‌سازی: ساعت هر کلید (clock)، صف خروجی (outbox)، نشانگر دریافت (cursor).
// ذخیره‌سازی تزریقی است (IndexedDB در مرورگر، حافظه در تست). صف «ادغام‌شونده» است: برای هر کلید فقط آخرین حالت می‌ماند.
export class SyncStore {
  constructor({ load, save, now = Date.now } = {}) { this.loadFn = load; this.saveFn = save; this.now = now; this.clock = {}; this.outbox = {}; this.cursor = 0; this._t = null }
  async init() {
    const s = (await this.loadFn?.()) ?? {}
    this.clock = s.clock && typeof s.clock === 'object' ? s.clock : {}
    this.outbox = s.outbox && typeof s.outbox === 'object' ? s.outbox : {}
    this.cursor = Number.isFinite(s.cursor) ? s.cursor : 0
    return this
  }
  _dirty() { clearTimeout(this._t); this._t = setTimeout(() => this.flush(), 250) }
  async flush() { clearTimeout(this._t); this._t = null; await this.saveFn?.({ clock: this.clock, outbox: this.outbox, cursor: this.cursor }) }
  clockOf(key) { return this.clock[key] ?? null }
  get pendingCount() { return Object.keys(this.outbox).length }
  has(key) { return key in this.outbox }
  /** تغییر محلی: u همیشه از ساعت قبلی همان کلید بزرگ‌تر است (ساعت دستگاهِ عقب/جلو نظم را بهم نمی‌زند). value=null یعنی حذف. */
  touch(key, value, u = null) {
    const now = this.now(), c = this.clock[key] ?? 0
    const uu = u == null ? Math.max(now, c + 1) : Math.max(u, c + 1)
    this.clock[key] = uu
    this.outbox[key] = value == null ? { u: uu, d: true } : { u: uu, v: value }
    this._dirty(); return uu
  }
  /** نسخهٔ دریافتی پذیرفته شد (بدون صف). اگر تغییر محلیِ منتظر قدیمی‌تر باشد، دور ریخته می‌شود. */
  accept(key, u) { this.clock[key] = u; delete this.outbox[key]; this._dirty() }
  /** n تغییر از صف (قدیمی‌ترین ابتدا). */
  batch(n) { return Object.entries(this.outbox).sort((a, b) => a[1].u - b[1].u).slice(0, n).map(([k, o]) => ({ k, u: o.u, ...(o.d ? { d: true } : { v: o.v }) })) }
  /** تأیید ارسال: فقط اگر در این فاصله دوباره تغییر نکرده باشد از صف برداشته می‌شود. */
  /** سرور ممکن است u را (برای ساعت جلوافتاده) کوتاه کرده باشد؛ ساعت محلی با همان همسان می‌شود تا برای همیشه «stale» نشود. */
  adopt(key, from, to) { if (this.clock[key] === from) { this.clock[key] = to; this._dirty() } }
  ack(key, u) { if (this.outbox[key]?.u === u) { delete this.outbox[key]; this._dirty() } }
  setCursor(c) { this.cursor = c; this._dirty() }
  /** بدون ذخیرهٔ بیشتر (برای «حذف همهٔ داده‌ها»). */
  discard() { clearTimeout(this._t); this._t = null; this.saveFn = null }
  reset() { this.clock = {}; this.outbox = {}; this.cursor = 0; return this.flush() }
}
