import { h } from '../lib/dom.js'
import { openSheet } from './sheet.js'
/** برگهٔ تأیید. Promise<boolean>؛ بستن برگه (Esc/لمس بیرون) = انصراف. دکمهٔ انصراف اول است تا فوکوس اولیه روی گزینهٔ امن بیفتد. */
export function confirmDialog({ title, message, confirmLabel = 'تأیید', cancelLabel = 'انصراف', danger = false }) {
  return new Promise((resolve) => {
    let decided = false, close
    const done = (v) => { if (decided) return; decided = true; resolve(v); close() }
    close = openSheet(title, h('div', { class: 'sheet__body' },
      ...(Array.isArray(message) ? message : [message]).map((m) => h('p', { class: 'note' }, m)),
      h('div', { class: 'row-actions' },
        h('button', { type: 'button', class: 'btn secondary', onclick: () => done(false) }, cancelLabel),
        h('button', { type: 'button', class: 'btn' + (danger ? ' danger' : ''), dataset: { confirm: '1' }, onclick: () => done(true) }, confirmLabel))),
    { onClose: () => { if (!decided) { decided = true; resolve(false) } } })
  })
}
