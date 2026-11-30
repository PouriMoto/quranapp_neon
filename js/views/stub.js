import { h, icon } from '../lib/dom.js'
export const stub = (iconName, title, text) => (root) => {
  root.append(h('div', { class: 'stub' }, h('span', { class: 'stub__icon' }, icon(iconName, 34)), h('h2', null, title), h('p', null, text)))
}
