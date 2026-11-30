// تایمر خواب سراسری: بر پایهٔ زمان (دقیقه) یا «پایان آیهٔ جاری» / «پایان سوره». بدون وابستگی به پلیر (پلیر به رویداد fire گوش می‌دهد).
import { Emitter } from '../lib/events.js'

export const SLEEP_MINUTES = [5, 10, 15, 30, 45, 60]
class Sleep extends Emitter {
  mode = null        // null | 'time' | 'ayah' | 'surah'
  endsAt = 0
  #t = null; #tick = null
  /** spec: {minutes} | {mode:'ayah'|'surah'} */
  arm(spec) {
    this.#stop()
    if (spec?.minutes > 0) {
      this.mode = 'time'; this.endsAt = Date.now() + spec.minutes * 60000
      this.#t = setTimeout(() => this.fire(), spec.minutes * 60000)
      this.#tick = setInterval(() => { if (Date.now() >= this.endsAt) this.fire(); else this.emit('change') }, 1000)
    } else if (spec?.mode === 'ayah' || spec?.mode === 'surah') this.mode = spec.mode
    this.emit('change')
  }
  clear() { this.#stop(); this.emit('change') }
  #stop() { clearTimeout(this.#t); clearInterval(this.#tick); this.#t = this.#tick = null; this.mode = null; this.endsAt = 0 }
  /** ثانیه‌های باقی‌مانده (فقط حالت زمانی). */
  remaining() { return this.mode === 'time' ? Math.max(0, Math.ceil((this.endsAt - Date.now()) / 1000)) : 0 }
  fire() { this.#stop(); this.emit('fire'); this.emit('change') }
  /** آیا بعد از پایان cur باید ایستاد؟ (next = ترک بعدی صف یا null) */
  shouldStop(cur, next) {
    if (this.mode === 'ayah') return true
    if (this.mode === 'surah') return !cur || (cur.count ? cur.ayah >= cur.count : !next || next.surah !== cur.surah)
    return false
  }
}
export const sleep = new Sleep()
