let t, el
/** toast(msg, kind?, {label, fn}?) — اقدام اختیاری (مثل «بازگردانی»). */
export function toast(msg, kind = '', action = null) {
  if (!el) { el = document.createElement('div'); el.className = 'toast'; el.setAttribute('role', 'status'); el.setAttribute('aria-live', 'polite'); document.body.append(el) }
  el.replaceChildren(document.createTextNode(msg))
  if (action) { const b = document.createElement('button'); b.type = 'button'; b.className = 'toast__act'; b.textContent = action.label; b.onclick = () => { action.fn(); el.classList.remove('show') }; el.append(b) }
  el.dataset.kind = kind; el.classList.toggle('toast--act', !!action); el.classList.add('show'); el.style.pointerEvents = action ? 'auto' : 'none'
  clearTimeout(t); t = setTimeout(() => el.classList.remove('show'), action ? 5000 : 2600)
}
