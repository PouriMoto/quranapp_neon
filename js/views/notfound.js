import { h } from '../lib/dom.js'
import { href } from '../app/router.js'
export const mount = (root) => root.append(h('div', { class: 'stub' }, h('h2', null, 'صفحه پیدا نشد'), h('a', { class: 'btn', href: href('/quran'), 'data-link': '/quran' }, 'رفتن به قرآن')))
