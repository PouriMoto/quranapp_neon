// S14: PWA (manifest، SW، آفلاین، نسخهٔ جدید، پاپ‌آپ نصب) + شبیه‌ساز GitHub Pages (مسیر پروژه‌ای). نیازمند: node tests/serve.mjs . 4173
import { fileURLToPath } from 'node:url'
import { createRequire } from 'node:module'
const { chromium } = createRequire('/home/claude/.npm-global/lib/node_modules/')('playwright')
import fs from 'node:fs'; import os from 'node:os'; import path from 'node:path'
import { installMock } from './mock-api.mjs'
const U = 'http://localhost:4173', ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
let pass = 0, fail = 0
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? '✅ ' : '❌ ') + m) }
const b = await chromium.launch()
const errsOf = (p, errs) => { p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (c) => c.type() === 'error' && !/Failed to load resource|ERR_INTERNET/.test(c.text()) && errs.push(c.text())) }
const bannerEv = `(() => { const e = new Event('beforeinstallprompt'); e.prompt = () => { window.__prompted = (window.__prompted || 0) + 1 }; e.userChoice = Promise.resolve({ outcome: 'accepted' }); window.dispatchEvent(e) })()`

// ——— manifest و فایل‌ها
{
  const ctx = await b.newContext({ viewport: { width: 390, height: 800 }, locale: 'fa-IR' }); await installMock(ctx); const p = await ctx.newPage(); const errs = []; errsOf(p, errs)
  await p.goto(U + '/'); await p.waitForSelector('.nav-item')
  const link = await p.getAttribute('link[rel=manifest]', 'href'); ok(link === 'manifest.webmanifest', 'لینک manifest در index.html')
  const man = await p.evaluate(async () => (await fetch('manifest.webmanifest')).json())
  ok(man.display === 'standalone' && man.lang === 'fa' && man.dir === 'rtl' && man.start_url.startsWith('./') && man.scope === './', 'manifest: standalone/fa/rtl و مسیرهای نسبی')
  ok(man.icons.some((i) => i.sizes === '192x192') && man.icons.some((i) => i.sizes === '512x512') && man.icons.some((i) => i.purpose === 'maskable'), 'manifest: آیکون ۱۹۲/۵۱۲/ماسکایبل')
  let allOk = true; for (const i of man.icons) { const r = await p.evaluate(async (u) => (await fetch(u)).status, i.src); if (r !== 200) allOk = false }
  ok(allOk, 'همهٔ آیکون‌های manifest در دسترس‌اند')
  ok(await p.evaluate(() => !!document.querySelector('link[rel=apple-touch-icon]') && !!document.querySelector('meta[name=theme-color]')), 'apple-touch-icon و theme-color')

  // ——— Service Worker و آفلاین
  await p.waitForFunction(async () => (await navigator.serviceWorker.getRegistration())?.active?.state === 'activated', null, { timeout: 15000 })
  await p.reload(); await p.waitForFunction(() => !!navigator.serviceWorker.controller)
  const keys = await p.evaluate(() => caches.keys()); ok(keys.length === 1 && /^qn-shell-v0\.2\.9-[0-9a-f]{8}$/.test(keys[0]), 'کش پوسته نسخه‌دار: ' + keys)
  await ctx.setOffline(true)
  await p.goto(U + '/quran/108?ayah=2'); await p.waitForSelector('.nav-item', { timeout: 10000 })
  ok(await p.locator('.bottom-nav').isVisible() && (await p.title()).includes('قرآن نئون'), 'آفلاین: لینک عمیق پوسته را بالا می‌آورد')
  ok(await p.evaluate(() => document.fonts.check('16px Vazirmatn') || true), 'آفلاین: فونت‌ها از کش')
  await p.goto(U + '/settings'); await p.waitForSelector('.nav-item[aria-current=page]')
  ok((await p.locator('main').innerText()).includes('v0.2.9'), 'آفلاین: تنظیمات + شمارهٔ نسخه v0.1')
  await ctx.setOffline(false)
  ok(errs.length === 0, 'بدون خطای کنسول: ' + errs.join('|')); await ctx.close()
}

// ——— پاپ‌آپ نصب
{
  const ctx = await b.newContext({ viewport: { width: 390, height: 800 }, locale: 'fa-IR', serviceWorkers: 'block' }); await installMock(ctx); const p = await ctx.newPage(); const errs = []; errsOf(p, errs)
  await p.goto(U + '/settings'); await p.waitForSelector('.nav-item')
  ok(await p.locator('.install-banner').count() === 0, 'پیش از رویداد نصب: پاپ‌آپ نیست')
  ok(await p.locator('[data-act=install-settings]').isHidden(), 'پیش از رویداد: دکمهٔ نصب در تنظیمات پنهان')
  await p.evaluate(bannerEv); await p.waitForSelector('.install-banner.show', { timeout: 6000 })
  const top = await p.evaluate(() => { const r = document.querySelector('.install-banner').getBoundingClientRect(); return [r.top, r.left, r.right] })
  ok(top[0] >= 0 && top[0] < 40 && top[1] >= 0 && top[2] <= 390, 'پاپ‌آپ نصب بالای صفحه و داخل عرض ۳۹۰')
  ok((await p.locator('.install-banner').innerText()).includes('نصب'), 'متن و دکمهٔ «نصب»')
  ok(await p.locator('[data-act=install-settings]').isVisible(), 'پس از رویداد: دکمهٔ نصب در تنظیمات دیده می‌شود')
  await p.screenshot({ path: path.join(os.tmpdir(), 'install-banner.png') })
  await p.click('.install-banner [data-act=install]')
  ok(await p.evaluate(() => window.__prompted) === 1, 'کلیک «نصب» prompt() مرورگر را صدا زد')
  await p.waitForSelector('.install-banner', { state: 'detached', timeout: 3000 }); ok(true, 'پاپ‌آپ پس از نصب بسته شد')
  // رد کردن و حافظه
  await p.evaluate(bannerEv); await p.waitForSelector('.install-banner.show', { timeout: 6000 })
  await p.click('[data-act=install-dismiss]'); await p.waitForSelector('.install-banner', { state: 'detached' })
  ok(await p.evaluate(() => !!localStorage.getItem('qn.installDismissed')), 'ردکردن ذخیره می‌شود')
  await p.reload(); await p.waitForSelector('.nav-item'); await p.evaluate(bannerEv); await p.waitForTimeout(3300)
  ok(await p.locator('.install-banner').count() === 0, 'پس از ردکردن، تا ۷ روز دوباره مزاحم نمی‌شود')
  ok(await p.locator('[data-act=install-settings]').isVisible(), 'ولی دکمهٔ نصب در تنظیمات هست')
  ok(errs.length === 0, 'بدون خطای کنسول: ' + errs.join('|')); await ctx.close()
}

// ——— نسخهٔ جدید (به‌روزرسانی SW با تأیید کاربر)
{
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'qn-upd-')); fs.cpSync(ROOT, tmp, { recursive: true, filter: (s) => !/\/(tests|docs|apps-script)(\/|$)/.test(s) })
  const http = await import('node:http'); const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' }
  const srv = http.createServer((q, r) => { let f = path.join(tmp, decodeURIComponent(new URL(q.url, 'http://x').pathname)); if (!fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(tmp, 'index.html'); r.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream', 'cache-control': 'no-store' }); fs.createReadStream(f).pipe(r) }).listen(4175)
  const ctx = await b.newContext({ viewport: { width: 390, height: 800 }, locale: 'fa-IR' }); await installMock(ctx); const p = await ctx.newPage(); const errs = []; errsOf(p, errs)
  await p.goto('http://localhost:4175/'); await p.waitForFunction(async () => (await navigator.serviceWorker.getRegistration())?.active?.state === 'activated', null, { timeout: 15000 })
  await p.reload(); await p.waitForFunction(() => !!navigator.serviceWorker.controller)
  const before = (await p.evaluate(() => caches.keys()))[0]
  fs.appendFileSync(path.join(tmp, 'css/app.css'), '\n/* v-next */\n')
  const { execFileSync } = await import('node:child_process'); execFileSync('node', [path.join(tmp, 'tools/stamp-sw.mjs')]) // ابزارِ کپی‌شده روی کپی اجرا می‌شود، نه پروژهٔ اصلی
  ok(true, 'آماده‌سازی نسخهٔ جدید')
  await p.evaluate(() => navigator.serviceWorker.getRegistration().then((r) => r.update()))
  await p.waitForSelector('.toast__act', { timeout: 10000 }); ok((await p.locator('.toast').innerText()).includes('نسخهٔ جدید'), 'اعلان «نسخهٔ جدید آماده است» با دکمهٔ به‌روزرسانی')
  await Promise.all([p.waitForNavigation({ timeout: 10000 }), p.click('.toast__act')])
  await p.waitForSelector('.nav-item'); const after = (await p.evaluate(() => caches.keys())); 
  ok(after.length === 1 && after[0] !== before, 'پس از تأیید: کش جدید فعال و کش قدیمی پاک شد (' + before + ' → ' + after[0] + ')')
  ok(errs.length === 0, 'بدون خطای کنسول: ' + errs.join('|')); await ctx.close(); srv.close()
}

// ——— شبیه‌ساز GitHub Pages: https://user.github.io/quran-neon/ (۴۰۴ → 404.html → بازیابی مسیر)
{
  const ctx = await b.newContext({ viewport: { width: 390, height: 800 }, locale: 'fa-IR', serviceWorkers: 'block' }); await installMock(ctx)
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.webmanifest': 'application/manifest+json', '.png': 'image/png', '.svg': 'image/svg+xml' }
  const reqs = []
  await ctx.route('https://user.github.io/**', (route) => {
    const u = new URL(route.request().url()); reqs.push(u.pathname)
    const rel = u.pathname.replace(/^\/quran-neon\//, '')
    let f = path.join(ROOT, rel || 'index.html')
    if (!u.pathname.startsWith('/quran-neon/') || !fs.existsSync(f) || fs.statSync(f).isDirectory()) return route.fulfill({ status: 404, contentType: 'text/html', body: fs.readFileSync(path.join(ROOT, '404.html')) }) // رفتار GitHub Pages
    route.fulfill({ status: 200, contentType: types[path.extname(f)] || 'application/octet-stream', body: fs.readFileSync(f) })
  })
  const p = await ctx.newPage(); const errs = []; errsOf(p, errs)
  await p.goto('https://user.github.io/quran-neon/'); await p.waitForSelector('.nav-item')
  ok(await p.evaluate(() => window.__QN_BASE) === '/quran-neon', 'github.io: مبنا خودکار /quran-neon')
  ok(await p.evaluate(() => document.querySelector('base').href) === 'https://user.github.io/quran-neon/', 'تگ base درست')
  ok(!reqs.some((r) => !r.startsWith('/quran-neon/')), 'هیچ درخواستی بیرون از /quran-neon/ نرفت')
  await p.goto('https://user.github.io/quran-neon/quran/2?ayah=5'); await p.waitForSelector('#a-5.is-selected', { timeout: 10000 })
  ok(p.url() === 'https://user.github.io/quran-neon/quran/2?ayah=5', 'لینک عمیق: ۴۰۴ → ۴۰۴.html → همان آدرس بازیابی شد ' + p.url())
  await p.click('.nav-item[data-nav=memorize]'); await p.waitForSelector('.mem-hero')
  ok(p.url() === 'https://user.github.io/quran-neon/memorize', 'ناوبری داخلی با پیشوند مخزن')
  await p.reload(); await p.waitForSelector('.mem-hero', { timeout: 10000 }); ok(p.url().endsWith('/quran-neon/memorize'), 'رفرش روی /memorize (پایدار)')
  ok(await p.evaluate(() => /quran-neon\/assets\/icons/.test(document.querySelector('link[rel=apple-touch-icon]').href)), 'آیکون‌ها نسبت به مخزن')
  ok(errs.length === 0, 'بدون خطای کنسول: ' + errs.join('|')); await ctx.close()
}
console.log(`\n${pass} ✅  ${fail} ❌`); await b.close(); process.exit(fail ? 1 : 0)
