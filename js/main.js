import { h, icon, $ } from './lib/dom.js'
import { applyPrefs, getPrefs, setPrefs, resolvedTheme, onPrefs } from './state/prefs.js'
import { route, startRouter, navigate, goBack, href } from './app/router.js'
import { runBoot } from './app/boot.js'
import { loadSurahs } from './data/surahs.js'
import { loadFavs } from './state/favorites.js'
import { mountMiniPlayer } from './ui/miniplayer.js'
import { initAudio } from './player/quran-audio.js'
import { initSync } from './sync/service.js'
import { CONFIG } from './config.js'
import { initPwa } from './ui/pwa.js'
import { initDownloadIndicator } from './ui/dl-indicator.js'

applyPrefs()
const NAV = [['quran', 'قرآن', 'book-open'], ['memorize', 'حفظ', 'brain'], ['treasury', 'گنجینه', 'gem'], ['settings', 'تنظیمات', 'settings']]
route(/^\/?$/, () => import('./views/quran.js'), 'quran')
route(/^\/quran$/, () => import('./views/quran.js'), 'quran')
route(/^\/quran\/(\d+)$/, () => import('./views/reader.js'), 'quran')
route(/^\/memorize$/, () => import('./views/memorize.js'), 'memorize')
route(/^\/treasury$/, () => import('./views/treasury.js'), 'treasury')
route(/^\/settings$/, () => import('./views/settings.js'), 'settings')
route(/^\/search$/, () => import('./views/search.js'), 'search')
route(/.*/, () => import('./views/notfound.js'), '404')

// ——— پوسته: سربرگ + محتوا + مینی‌پلیر + ناوبری ۴تایی
const titleEl = h('h1'), subEl = h('small'), backSlot = h('span'), actionSlot = h('div', { class: 'app-header__tools' })
const searchLink = h('a', { class: 'icon-btn', href: href('/search'), 'data-link': '/search', 'aria-label': 'جستجو' }, icon('search', 22))
const themeBtn = h('button', { type: 'button', class: 'icon-btn', onclick: () => setPrefs({ theme: resolvedTheme() === 'dark' ? 'light' : 'dark' }) })
const drawTheme = () => { const dark = resolvedTheme() === 'dark'; themeBtn.replaceChildren(icon(dark ? 'sun' : 'moon', 22)); themeBtn.setAttribute('aria-label', dark ? 'تم روشن' : 'تم تاریک') }
drawTheme(); onPrefs(drawTheme)
const header = h('header', { class: 'app-header' }, backSlot, h('div', { class: 'app-header__title' }, titleEl, subEl), actionSlot)
const main = h('main', { class: 'app-main', id: 'main' })
const playerHost = h('div', { class: 'player-host' })
const navLinks = NAV.map(([k, label, ic]) => h('a', { class: 'nav-item', href: href('/' + k), 'data-link': '/' + k, dataset: { nav: k } }, icon(ic, 24), h('span', null, label)))
const nav = h('nav', { class: 'bottom-nav', 'aria-label': 'ناوبری اصلی' }, navLinks)
$('#app').replaceChildren(header, main, playerHost, nav)
mountMiniPlayer(playerHost); initAudio()

function headerHook(hit, cfg) {
  for (const a of navLinks) { const on = a.dataset.nav === hit?.nav; a.classList.toggle('active', on); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current') }
  backSlot.replaceChildren()
  const sub = hit?.nav === 'search' ? 'جستجو' : null
  if (cfg?.back) backSlot.append(h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'بازگشت', onclick: () => goBack('/quran') }, icon('arrow-right', 22)))
  titleEl.textContent = cfg?.title ?? (sub || CONFIG.SITE_NAME); subEl.textContent = cfg?.subtitle ?? ''
  actionSlot.replaceChildren(...(cfg?.actions ?? []), ...(cfg?.back ? [] : [hit?.nav === 'search' ? '' : searchLink, themeBtn]))
  document.title = (cfg?.title ? cfg.title + ' · ' : '') + CONFIG.SITE_NAME
}

const ready = Promise.all([loadSurahs(), loadFavs()])
ready.then(() => initSync()).catch((e) => console.error(e))
runBoot(ready)
initPwa()
initDownloadIndicator().catch((e) => console.warn('dl:', e.message))
// قفل زوم (iOS مقدار user-scalable را نادیده می‌گیرد): اندازهٔ متن را کاربر از «Aa اندازه» عوض می‌کند
for (const ev of ['gesturestart', 'gesturechange', 'gestureend']) document.addEventListener(ev, (e) => e.preventDefault())
document.addEventListener('touchmove', (e) => { if (e.touches.length > 1) e.preventDefault() }, { passive: false })
startRouter(main, headerHook)
