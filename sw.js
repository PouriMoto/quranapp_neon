// Service Worker پوستهٔ اپ — فقط فایل‌های همین اپ. API و صوت (cross-origin) هرگز اینجا کش نمی‌شوند (صوت در IndexedDB).
// فهرست و نام کش را نزن دستی: node tools/stamp-sw.mjs
/* STAMP:BEGIN */
const VERSION = '0.2.9'
const HASH = 'eb3dc8e8'
const FILES = [
  "assets/icons/apple-touch-icon.png",
  "assets/icons/icon-192.png",
  "assets/icons/icon-512.png",
  "assets/icons/icon-maskable-512.png",
  "assets/icons/icon-maskable.svg",
  "assets/icons/icon.svg",
  "css/app.css",
  "css/base.css",
  "css/tokens.css",
  "data/fatiha-align.json",
  "data/mirrors-status.json",
  "data/reciters-status.json",
  "data/text-fa.fooladvand.json",
  "data/text-quran-simple.json",
  "fonts/amiri-quran-arabic-400-normal.woff2",
  "fonts/scheherazade-new-arabic-400-normal.woff2",
  "fonts/scheherazade-new-arabic-700-normal.woff2",
  "fonts/vazirmatn-arabic-wght-normal.woff2",
  "fonts/vazirmatn-latin-wght-normal.woff2",
  "index.html",
  "js/app/boot.js",
  "js/app/router.js",
  "js/config.js",
  "js/data/api.js",
  "js/data/audio-align.js",
  "js/data/audio-mirrors.js",
  "js/data/bundle.js",
  "js/data/diagnose.js",
  "js/data/downloads.js",
  "js/data/editions.js",
  "js/data/normalize.js",
  "js/data/quran.js",
  "js/data/random-ayah.js",
  "js/data/reciter-status.js",
  "js/data/reciters.js",
  "js/data/sample-audio.js",
  "js/data/search.js",
  "js/data/sources.js",
  "js/data/storage.js",
  "js/data/surah-static.js",
  "js/data/surahs.js",
  "js/lib/ayah-text.js",
  "js/lib/backup-schema.js",
  "js/lib/dom.js",
  "js/lib/events.js",
  "js/lib/format.js",
  "js/lib/icons-data.js",
  "js/lib/idb.js",
  "js/lib/search-utils.js",
  "js/lib/share.js",
  "js/lib/storage.js",
  "js/main.js",
  "js/memorize/engine.js",
  "js/memorize/fade.js",
  "js/player/player.js",
  "js/player/quran-audio.js",
  "js/player/rate.js",
  "js/player/sleep.js",
  "js/state/categories.js",
  "js/state/favorites.js",
  "js/state/memory.js",
  "js/state/prefs.js",
  "js/state/progress.js",
  "js/sync/client.js",
  "js/sync/engine.js",
  "js/sync/records.js",
  "js/sync/service.js",
  "js/sync/store.js",
  "js/sync/tracker.js",
  "js/ui/ayah-share.js",
  "js/ui/confirm.js",
  "js/ui/dl-indicator.js",
  "js/ui/miniplayer.js",
  "js/ui/plan-add.js",
  "js/ui/player-sheets.js",
  "js/ui/pwa.js",
  "js/ui/sheet.js",
  "js/ui/toast.js",
  "js/version.js",
  "js/views/memorize.js",
  "js/views/notfound.js",
  "js/views/quran.js",
  "js/views/reader.js",
  "js/views/search.js",
  "js/views/settings-sync.js",
  "js/views/settings.js",
  "js/views/stub.js",
  "js/views/treasury.js",
  "manifest.webmanifest"
]
/* STAMP:END */
const CACHE = `qn-shell-v${VERSION}-${HASH}`
const scope = self.registration.scope
const abs = (p) => new URL(p, scope).href

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((p) => new Request(abs(p), { cache: 'reload' })))))
  // skipWaiting عمداً نیست: نسخهٔ جدید با تأیید کاربر («به‌روزرسانی») فعال می‌شود.
})
self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k.startsWith('qn-shell-') && k !== CACHE) await caches.delete(k)
    await self.clients.claim()
  })())
})
self.addEventListener('message', (e) => { if (e.data === 'SKIP_WAITING') self.skipWaiting() })

self.addEventListener('fetch', (e) => {
  const req = e.request
  if (req.method !== 'GET') return
  const url = new URL(req.url)
  if (url.origin !== self.location.origin || !url.href.startsWith(scope)) return
  if (url.pathname.endsWith('/audio-test.html')) return // صفحهٔ مستقل تست صوت؛ مستقیم از شبکه
  if (req.mode === 'navigate') {
    // هر مسیر درون اپ (لینک عمیق) = پوسته؛ آفلاین هم کار می‌کند. روتر کلاینت مسیر را می‌خواند.
    e.respondWith(caches.open(CACHE).then(async (c) => (await c.match(abs('index.html'))) || fetch(req)))
    return
  }
  e.respondWith(caches.open(CACHE).then(async (c) => {
    const hit = await c.match(req, { ignoreSearch: true })
    if (hit) return hit
    const res = await fetch(req)
    if (res.ok && res.type === 'basic') c.put(req, res.clone())
    return res
  }))
})
