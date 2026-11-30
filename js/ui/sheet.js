import { h } from '../lib/dom.js'
/** برگهٔ پایین (Bottom sheet). content: Node. برمی‌گرداند close(). */
export function openSheet(title, content, { onClose } = {}) {
  const prev = document.activeElement
  let closed = false
  const close = () => { if (closed) return; closed = true; wrap.remove(); document.removeEventListener('keydown', onKey); prev?.focus?.(); onClose?.() }
  const onKey = (e) => { if (e.key === 'Escape') close() }
  const wrap = h('div', { class: 'sheet-wrap', onclick: (e) => { if (e.target === wrap) close() } },
    h('div', { class: 'sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': title },
      h('div', { class: 'sheet__grip' }), h('h3', { class: 'sheet__title' }, title), content))
  document.body.append(wrap); document.addEventListener('keydown', onKey)
  wrap.querySelector('button, select, input')?.focus()
  return close
}
