export class Emitter {
  #m = new Map()
  on(ev, fn) { (this.#m.get(ev) ?? this.#m.set(ev, new Set()).get(ev)).add(fn); return () => this.off(ev, fn) }
  off(ev, fn) { this.#m.get(ev)?.delete(fn) }
  emit(ev, ...a) { for (const fn of [...(this.#m.get(ev) ?? [])]) { try { fn(...a) } catch (e) { console.error(e) } } }
}
