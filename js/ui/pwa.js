// PWA: ثبت Service Worker، اعلان نسخهٔ جدید، و پاپ‌آپ نصب در بالای اپ.
import { h, icon } from '../lib/dom.js'
import { CONFIG } from '../config.js'
import { toast } from './toast.js'

const DISMISS_KEY = 'qn.installDismissed', DISMISS_DAYS = 7
let deferred = null, banner = null
const listeners = new Set()
const ls = { get: (k) => { try { return localStorage.getItem(k) } catch { return null } }, set: (k, v) => { try { localStorage.setItem(k, v) } catch { /* ignore */ } } }

export const isStandalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true
export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1)
export const canInstall = () => !!deferred && !isStandalone()
export const onInstallState = (fn) => (listeners.add(fn), () => listeners.delete(fn))
const emit = () => listeners.forEach((f) => f())
const recentlyDismissed = () => { const t = Number(ls.get(DISMISS_KEY)); return t && Date.now() - t < DISMISS_DAYS * 864e5 }

function hideBanner() { banner?.classList.remove('show'); const b = banner; banner = null; setTimeout(() => b?.remove(), 300) }
function showBanner(kind) {
  if (banner || isStandalone()) return
  const close = () => { ls.set(DISMISS_KEY, String(Date.now())); hideBanner() }
  const text = kind === 'ios'
    ? h('p', null, 'برای نصب: دکمهٔ ', h('b', null, 'اشتراک'), ' را بزنید و ', h('b', null, 'افزودن به صفحهٔ اصلی'), ' را انتخاب کنید.')
    : h('p', null, 'قرآن نئون را روی دستگاه نصب کنید تا سریع‌تر باز شود و آفلاین هم کار کند.')
  banner = h('div', { class: 'install-banner', role: 'dialog', 'aria-label': 'نصب برنامه', dataset: { kind } },
    h('img', { src: CONFIG.BASE_PATH + '/assets/icons/icon-192.png', alt: '', width: 44, height: 44 }),
    h('div', { class: 'install-banner__txt' }, h('strong', null, 'نصب قرآن نئون'), text),
    kind === 'ios' ? null : h('button', { type: 'button', class: 'btn small', dataset: { act: 'install' }, onclick: install }, icon('download', 16), 'نصب'),
    h('button', { type: 'button', class: 'icon-btn install-banner__x', dataset: { act: 'install-dismiss' }, 'aria-label': 'بستن', onclick: close }, icon('x', 18)))
  document.body.append(banner)
  requestAnimationFrame(() => requestAnimationFrame(() => banner?.classList.add('show')))
}

export async function install() {
  if (!deferred) return false
  const ev = deferred; deferred = null; hideBanner(); emit()
  try { ev.prompt(); const r = await ev.userChoice; if (r?.outcome !== 'accepted') ls.set(DISMISS_KEY, String(Date.now())); return r?.outcome === 'accepted' } catch { return false }
}

let wanted = false // فقط پس از تأیید کاربر بازخوانی شود (نصب اول هم controllerchange می‌دهد)
function watchUpdates(reg) {
  const offer = (w) => toast('نسخهٔ جدید آماده است', '', { label: 'به‌روزرسانی', fn: () => { wanted = true; w.postMessage('SKIP_WAITING') } })
  if (reg.waiting && navigator.serviceWorker.controller) offer(reg.waiting)
  reg.addEventListener('updatefound', () => {
    const w = reg.installing
    w?.addEventListener('statechange', () => { if (w.state === 'installed' && navigator.serviceWorker.controller) offer(w) })
  })
  let reloading = false
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (!wanted || reloading) return; reloading = true; location.reload() })
  // بررسی دوره‌ای نسخهٔ جدید وقتی اپ باز می‌ماند
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') reg.update().catch(() => {}) })
}

export function initPwa() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); deferred = e; emit()
    if (!recentlyDismissed()) setTimeout(() => deferred && showBanner('prompt'), 2500)
  })
  window.addEventListener('appinstalled', () => { deferred = null; hideBanner(); emit(); toast('نصب شد ✓') })
  if (isIOS() && !isStandalone() && !recentlyDismissed()) setTimeout(() => showBanner('ios'), 4000)
  if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost' || location.hostname === '127.0.0.1')) {
    navigator.serviceWorker.register(CONFIG.BASE_PATH + '/sw.js', { scope: CONFIG.BASE_PATH + '/' }).then(watchUpdates).catch((e) => console.warn('SW:', e.message))
  }
}
