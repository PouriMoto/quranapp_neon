// پلیر سراسری، هم‌رفتار با پلیر haramapp: یک Audio، صف، ادامهٔ پخش (resume با src تنبل)، سرعت، تایمر خواب، MediaSession.
// افزوده برای قرآن: تکرار آیه / بازهٔ آیات، پخش پیوسته، حل منبع از کش محلی (بلوب IndexedDB).
import { Emitter } from '../lib/events.js'
import { readJson, writeJson, removeKey } from '../lib/storage.js'
import { sanitizeRate, nextRate } from './rate.js'
import { toast } from '../ui/toast.js'
import { sleep } from './sleep.js'

const RESUME = 'resume'
class Player extends Emitter {
  audio = new Audio()
  queue = []          // آرایهٔ زنده؛ می‌تواند در پس‌زمینه بلندتر شود
  current = null
  playing = false
  error = false
  rate = sanitizeRate(readJson('rate', 1))
  repeat = { mode: 'off', count: 3, from: 1, to: 1 }
  played = 0          // تعداد دفعات پخش‌شدهٔ آیهٔ جاری (برای تکرار)
  resolver = async (t, part = 1) => (part === 2 ? t.src2 : t.src)
  altResolver = () => [] // آدرس‌های جایگزین یک تِرَک (منابع آینه)؛ quran-audio.js مقدار می‌دهد
  onQueueEnd = null   // async () => boolean — ادامهٔ پیوسته (سورهٔ بعد)
  #objUrl = null; #part2 = false; #cands = []; #ci = 0; #foAt = 0; #slowT = 0; #stallT = 0; #pendingSeek = 0; #lastSave = 0; #seq = 0; #lastPos = 0

  constructor() {
    super()
    const a = this.audio
    a.preload = 'metadata'; a.defaultPlaybackRate = this.rate; a.playbackRate = this.rate
    a.addEventListener('play', () => { this.playing = true; this.#msState('playing'); this.emit('state') })
    a.addEventListener('pause', () => { this.playing = false; this.#msState('paused'); this.#save(); this.emit('state') })
    a.addEventListener('ended', () => this.#ended())
    a.addEventListener('timeupdate', () => { this.emit('time'); this.#msPos(); if (Date.now() - this.#lastSave > 5000) { this.#lastSave = Date.now(); this.#save() } })
    a.addEventListener('durationchange', () => this.emit('time'))
    a.addEventListener('loadeddata', () => this.#clearWatch()); a.addEventListener('playing', () => this.#clearWatch())
    a.addEventListener('error', () => { if (!a.getAttribute('src') || Date.now() - this.#foAt < 400) return; if (this.#failover(this.#seq)) return; if (this.current?.bism) { this.#clearWatch(); this.#step(1); return } this.error = true; this.playing = false; this.emit('state'); toast('پخش نشد؛ اتصال را بررسی کنید', 'warn') })
    addEventListener('pagehide', () => this.#save())
    const r = readJson(RESUME, null)
    if (r?.track?.src) { this.current = r.track; this.#pendingSeek = r.time || 0 } // بدون بارگیری فایل تا اولین پخش
    this.#mediaSession(); this.#meta(this.current)
    sleep.on('fire', () => { this.pause(); toast('تایمر خواب: پخش متوقف شد') })
  }
  get time() { return this.audio.currentTime || this.#pendingSeek || 0 }
  get duration() { return Number.isFinite(this.audio.duration) ? this.audio.duration : 0 }
  get index() { return this.queue.findIndex((t) => t.id === this.current?.id) }

  #save() { if (this.current) writeJson(RESUME, { track: this.current, time: this.audio.getAttribute('src') ? this.audio.currentTime : this.#pendingSeek }) }

  async #load(track, { seek = 0, autoplay = true } = {}) {
    const my = ++this.#seq
    this.current = track; this.error = false; this.emit('track'); this.emit('state')
    let url
    this.#part2 = false
    try { url = await this.resolver(track) } catch { url = track.src }
    if (my !== this.#seq) return
    if (this.#objUrl && this.#objUrl !== url) { URL.revokeObjectURL(this.#objUrl); this.#objUrl = null }
    if (url.startsWith('blob:')) this.#objUrl = url
    this.#cands = [url]; this.#ci = 0; this.#clearWatch()
    if (!url.startsWith('blob:')) { try { this.#cands.push(...(this.altResolver(track) || []).filter((u) => u && u !== url)) } catch { /* بدون جایگزین */ } }
    const a = this.audio
    a.src = url
    if (seek > 0) a.addEventListener('loadedmetadata', () => { a.currentTime = seek }, { once: true })
    this.#pendingSeek = 0
    if (autoplay && !url.startsWith('blob:')) this.#watch(my)
    if (autoplay) a.play().catch(() => { if (my !== this.#seq || Date.now() - this.#foAt < 400 || this.#failover(my)) return; this.error = true; this.emit('state'); toast('پخش نشد؛ برای شروع دکمهٔ پخش را لمس کنید', 'warn') })
    this.#save()
    this.#meta(track)
  }
  #clearWatch() { clearTimeout(this.#slowT); clearTimeout(this.#stallT) }
  /** بارگیری کند: بعد از ۵ ثانیه پیام «کمی صبر کنید»؛ بعد از ۱۴ ثانیه (اگر منبع جایگزین هست) رفتن به آن. */
  #watch(my) {
    this.#clearWatch()
    this.#slowT = setTimeout(() => { if (my === this.#seq && this.audio.readyState < 2) toast('اتصال کند است؛ لطفاً کمی صبر کنید…') }, 5000)
    this.#stallT = setTimeout(() => { if (my === this.#seq && this.audio.readyState < 2) this.#failover(my) }, 14000)
  }
  #failover(my) {
    if (my !== this.#seq || this.#part2 || this.#ci + 1 >= this.#cands.length) return false
    this.#clearWatch(); const a = this.audio, t = a.currentTime || 0
    this.#foAt = Date.now(); this.#ci++; if (!this.current?.bism) toast('منبع صوت پاسخ نداد؛ منبع جایگزین امتحان می‌شود. کمی صبر کنید…', 'warn')
    a.src = this.#cands[this.#ci]
    if (t > 1) a.addEventListener('loadedmetadata', () => { a.currentTime = t }, { once: true })
    a.play().catch(() => {}); this.#watch(my); return true
  }
  #meta(track) {
    if (!('mediaSession' in navigator) || !track) return
    try {
      const icon = new URL('assets/icons/icon-512.png', document.baseURI).href
      navigator.mediaSession.metadata = new MediaMetadata({ title: track.title, artist: track.subtitle || '', album: 'قرآن نئون', artwork: [{ src: icon, sizes: '512x512', type: 'image/png' }] })
    } catch { /* ignore */ }
  }
  /** آماده‌سازی یک تِرَک بدون پخش: مینی‌پلیر آن را نشان می‌دهد و با «پخش» از همین‌جا (و ادامهٔ صف) شروع می‌شود. */
  cue(track, queue) {
    ++this.#seq; this.#part2 = false
    const a = this.audio; a.pause(); a.removeAttribute('src'); a.load()
    if (this.#objUrl) { URL.revokeObjectURL(this.#objUrl); this.#objUrl = null }
    this.queue = queue || [track]; this.current = track; this.error = false; this.played = 0; this.#pendingSeek = 0; this.playing = false
    this.#meta(track); this.#save(); this.emit('track'); this.emit('state')
  }

  /** پخش یک تِرَک؛ queue آرایهٔ زنده است (می‌توان بعداً push کرد). */
  play(track, queue) {
    if (queue) this.queue = queue
    else if (!this.queue.some((t) => t.id === track.id)) this.queue = [track]
    this.played = 0
    return this.#load(track)
  }
  async toggle() {
    if (!this.current) return
    if (!this.audio.getAttribute('src')) return this.#load(this.current, { seek: this.#pendingSeek })
    if (this.audio.paused) this.audio.play().catch(() => { this.error = true; this.emit('state') }); else this.audio.pause()
  }
  pause() { this.audio.pause() }
  seek(t) { if (Number.isFinite(t) && this.audio.getAttribute('src')) this.audio.currentTime = Math.max(0, t) }
  async #step(d) {
    if (d === 1 && this.current?.single) { this.audio.pause(); return } // پخش تک‌آیه: بدون ادامه
    const i = this.index, t = this.queue[i + d]
    this.played = 0
    if (i >= 0 && t) return this.#load(t)
    if (d === 1 && this.onQueueEnd && getContinuous()) { if (await this.onQueueEnd()) return }
    if (d === 1) this.audio.pause()
  }
  next() { return this.#step(1) }
  prev() { if (this.audio.currentTime > 3) this.audio.currentTime = 0; else return this.#step(-1) }
  /** آیه‌ای که صوتش دو فایل است (آیهٔ ۷ حمد): بخش دوم را روی همان تِرَک پخش کن، بدون رفتن به آیهٔ بعد. */
  async #playPart2(cur) {
    this.#part2 = true; const my = this.#seq
    let url; try { url = await this.resolver(cur, 2) } catch { url = cur.src2 }
    if (my !== this.#seq || !url) return false
    if (this.#objUrl && this.#objUrl !== url) { URL.revokeObjectURL(this.#objUrl); this.#objUrl = null }
    if (url.startsWith('blob:')) this.#objUrl = url
    this.audio.src = url; this.audio.play().catch(() => {}); return true
  }
  async #ended() {
    const r = this.repeat, cur = this.current
    if (cur?.src2 && !this.#part2 && this.#ci === 0 && await this.#playPart2(cur)) return
    this.#part2 = false
    if (r.mode === 'ayah' && !cur?.bism) {
      this.played++
      if (r.count === Infinity || this.played < r.count) { this.audio.currentTime = 0; this.audio.play().catch(() => {}); this.emit('state'); return }
    } else if (r.mode === 'range' && cur?.ayah != null && cur.ayah >= r.to) {
      const t = this.queue.find((x) => x.ayah === r.from && x.surah === cur.surah)
      if (t) { if (sleep.shouldStop(cur, t)) return sleep.fire(); this.played = 0; return this.#load(t) }
    }
    if (sleep.shouldStop(cur, this.queue[this.index + 1])) return sleep.fire() // «پایان آیه/سوره»
    return this.#step(1)
  }
  stop() {
    this.#seq++
    const a = this.audio; a.pause(); a.removeAttribute('src'); a.load()
    this.current = null; this.queue = []; this.#pendingSeek = 0; this.playing = false
    removeKey(RESUME); this.emit('track'); this.emit('state')
  }
  cycleRate() { return this.setRate(nextRate(this.rate), true) }
  setRate(r, announce = false) {
    this.rate = sanitizeRate(r); this.audio.defaultPlaybackRate = this.rate; this.audio.playbackRate = this.rate
    writeJson('rate', this.rate); this.emit('state'); if (announce) toast(`سرعت پخش ${this.rate.toLocaleString('fa-IR')}×`)
  }
  setRepeat(r) { this.repeat = { ...this.repeat, ...r }; this.played = 0; this.emit('state') }
  #msState(st) { if ('mediaSession' in navigator) try { navigator.mediaSession.playbackState = st } catch { /* ignore */ } }
  #msPos() {
    const now = Date.now(); if (now - (this.#lastPos || 0) < 1000 || !('mediaSession' in navigator) || !this.duration) return
    this.#lastPos = now
    try { navigator.mediaSession.setPositionState({ duration: this.duration, playbackRate: this.rate || 1, position: Math.min(this.audio.currentTime, this.duration) }) } catch { /* ignore */ }
  }
  // کنترل صفحهٔ قفل/اعلان: پخش، توقف، قبلی/بعدی (آیه)، ۱۰ ثانیه جلو/عقب، پرش روی نوار
  #mediaSession() {
    if (!('mediaSession' in navigator)) return
    const ms = navigator.mediaSession
    const skip = (d) => () => { if (this.audio.getAttribute('src')) this.audio.currentTime = Math.max(0, Math.min(this.duration || Infinity, this.audio.currentTime + d)) }
    const acts = [['play', () => { if (!this.playing) this.toggle() }], ['pause', () => { if (this.playing) this.pause() }], ['stop', () => this.pause()],
      ['nexttrack', () => this.next()], ['previoustrack', () => this.prev()], ['seekbackward', skip(-10)], ['seekforward', skip(10)],
      ['seekto', (d) => { if (Number.isFinite(d?.seekTime)) this.seek(d.seekTime) }]]
    for (const [k, f] of acts) { try { ms.setActionHandler(k, f) } catch { /* ignore */ } }
  }
}
let continuous = true
export const getContinuous = () => continuous
export const setContinuous = (v) => { continuous = !!v }
export const player = new Player()
