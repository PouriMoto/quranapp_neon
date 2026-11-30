import { CONFIG } from '../config.js'
const routes = []
let current = null, outlet = null, onChange = () => {}, idx = 0
const scrollMap = new Map()
export const route = (pattern, loader, nav) => routes.push({ pattern, loader, nav })
const strip = (p) => (CONFIG.BASE_PATH && p.startsWith(CONFIG.BASE_PATH) ? p.slice(CONFIG.BASE_PATH.length) : p) || '/'
export const href = (path) => CONFIG.BASE_PATH + path

async function render(navType) {
  const path = strip(location.pathname).replace(/\/+$/, '') || '/'
  if (current) { scrollMap.set(current.key, scrollY); try { current.cleanup?.() } catch (e) { console.error(e) } current = null }
  let hit = null, params = []
  for (const r of routes) { const m = path.match(r.pattern); if (m) { hit = r; params = m.slice(1); break } }
  hit ??= routes.find((r) => r.nav === '404')
  const query = Object.fromEntries(new URLSearchParams(location.search))
  const key = location.pathname + location.search
  outlet.replaceChildren()
  onChange(hit, null)
  const ctx = { params, query, navType, header: (cfg) => onChange(hit, cfg) }
  const mod = await hit.loader()
  const entry = { key, cleanup: null }; current = entry
  entry.cleanup = await mod.mount(outlet, ctx)
  scrollTo(0, navType === 'pop' ? (scrollMap.get(key) ?? 0) : 0)
}
export function navigate(path, { replace = false } = {}) {
  const url = href(path)
  if (url === location.pathname + location.search) return
  idx = replace ? idx : idx + 1
  history[replace ? 'replaceState' : 'pushState']({ idx }, '', url)
  return render(replace ? 'replace' : 'push')
}
/** بازگشت به موقعیت قبلی؛ اگر تاریخچهٔ اپ نبود (لینک مستقیم)، به مسیر جایگزین. */
export function goBack(fallback = '/quran') { if (history.state?.idx > 0) history.back(); else navigate(fallback, { replace: true }) }
export function startRouter(el, headerHook) {
  outlet = el; onChange = headerHook
  addEventListener('popstate', () => { idx = history.state?.idx ?? 0; render('pop') })
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[data-link]')
    if (!a || e.defaultPrevented || e.metaKey || e.ctrlKey || e.shiftKey || e.button) return
    e.preventDefault(); navigate(a.getAttribute('data-link'))
  })
  let saved = null
  try { saved = sessionStorage.getItem('qn.redirect'); sessionStorage.removeItem('qn.redirect') } catch { /* ignore */ }
  history.replaceState({ idx: 0 }, '', saved || location.pathname + location.search)
  return render('initial')
}
