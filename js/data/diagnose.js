// تشخیص اتصال داخل خود اپ (روی همان مبدأ/مرورگر/Service Worker کاربر). خروجی: خطوط متنی برای کپی و ارسال.
// پخش (<audio>) و دانلود (fetch/CORS) جدا سنجیده می‌شوند چون شرایطشان فرق دارد.
import { CONFIG } from '../config.js'
import { API_SOURCES, pathFor } from './sources.js'
import { mirrorUrls } from './audio-mirrors.js'

const T = (ms) => (ms / 1000).toFixed(1) + 's'
const withTimeout = (p, ms) => Promise.race([p, new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), ms))])

export function canPlay(url, ms = 12000) {
  return new Promise((resolve) => {
    const a = new Audio(); a.preload = 'metadata'; let done = false
    const end = (ok, why) => { if (done) return; done = true; clearTimeout(t); a.removeAttribute('src'); a.load(); resolve({ ok, why }) }
    const t = setTimeout(() => end(false, 'timeout'), ms)
    a.addEventListener('loadedmetadata', () => end(true), { once: true })
    a.addEventListener('error', () => end(false, 'error ' + (a.error?.code ?? '')), { once: true })
    a.src = url
  })
}
export async function canFetch(url, ms = 20000) {
  try {
    const ctl = new AbortController(), t = setTimeout(() => ctl.abort(), ms)
    const r = await fetch(url, { signal: ctl.signal }); const b = await r.blob(); clearTimeout(t)
    return r.ok && b.size > 1000 ? { ok: true, why: Math.round(b.size / 1024) + 'KB' } : { ok: false, why: 'HTTP ' + r.status }
  } catch (e) { return { ok: false, why: e.name === 'AbortError' ? 'timeout' : 'CORS/شبکه' } }
}

/** onLine(line) را برای هر خط نتیجه صدا می‌زند. */
export async function runDiagnostics(onLine, { reciter = CONFIG.DEFAULT_RECITER } = {}) {
  const L = (s) => onLine(s)
  L(`مبدأ: ${location.origin}  مسیر پایه: "${CONFIG.BASE_PATH}"  آنلاین: ${navigator.onLine}  ServiceWorker: ${navigator.serviceWorker?.controller ? 'فعال' : 'نیست'}`)
  L('— فایل‌های همراه اپ —')
  for (const p of ['data/text-quran-simple.json', 'data/text-fa.fooladvand.json', 'assets/audio/sample/manifest.json', 'data/reciters-status.json', 'data/mirrors-status.json', 'data/fatiha-align.json']) {
    try { const r = await fetch(`${CONFIG.BASE_PATH}/${p}`, { cache: 'no-store' }); const html = /html/i.test(r.headers.get('content-type') || ''); L(`${r.ok && !html ? '✓' : '✗'} ${p} → ${r.status}${r.ok && html ? ' (صفحهٔ HTML؛ فایل منتشر نشده)' : ''}`) } catch { L(`✗ ${p} → شبکه`) }
  }
  L('— API (متن/فهرست) —')
  const audioUrls = []
  for (const src of API_SOURCES) {
    const t0 = performance.now()
    try {
      const r = await withTimeout(fetch(src.base + pathFor(src, `/surah/112/${reciter}`), { headers: { accept: 'application/json' } }), 15000)
      const j = await r.json(); const ay = j?.data?.ayahs ?? []
      L(`${r.ok && ay.length ? '✓' : '✗'} ${src.name}: HTTP ${r.status}، ${ay.length} آیه، ${T(performance.now() - t0)}`)
      if (ay[0]?.audio) audioUrls.push([`لینک صوتِ ${src.name} (${new URL(ay[0].audio).hostname})`, ay[0].audio])
    } catch (e) { L(`✗ ${src.name}: ${e.message === 'timeout' ? 'timeout' : 'CORS/شبکه'} (${T(performance.now() - t0)})`) }
  }
  L('— صوت آیهٔ ۱۱۲:۱ (پخش = <audio>، دانلود = fetch با CORS) —')
  for (const u of mirrorUrls(reciter, 112, 1)) audioUrls.push([new URL(u).hostname, u])
  for (const [name, url] of audioUrls) {
    const t0 = performance.now(), [p, d] = await Promise.all([canPlay(url), canFetch(url)])
    L(`${name}: پخش ${p.ok ? '✓' : '✗ ' + p.why} · دانلود ${d.ok ? '✓ ' + d.why : '✗ ' + d.why} · ${T(performance.now() - t0)}`)
  }
  L('پایان.')
}
