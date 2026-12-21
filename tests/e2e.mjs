import { createRequire } from 'node:module'
const { chromium } = createRequire('/home/claude/.npm-global/lib/node_modules/')('playwright')
import { installMock } from './mock-api.mjs'
const URL0 = 'http://localhost:4173'
let pass = 0, fail = 0
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? '✅ ' : '❌ ') + m) }
const browser = await chromium.launch()

async function newPage(opts, mock = {}) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 800 }, deviceScaleFactor: 1, locale: 'fa-IR', ...opts })
  const m = await installMock(ctx, mock)
  const page = await ctx.newPage(); const errs = []
  page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (c) => c.type() === 'error' && !/Failed to load resource/.test(c.text()) && errs.push(c.text()))
  return { ctx, page, m, errs }
}

// 1) بوت + لیست + ناوبری
{
  const { page, m, errs } = await newPage()
  await page.goto(URL0 + '/quran'); await page.waitForSelector('.surah', { timeout: 8000 })
  await page.waitForFunction(() => !document.getElementById('boot'), null, { timeout: 8000 })
  ok(await page.locator('.surah').count() === 114, '۱۱۴ سوره در فهرست')
  ok(await page.locator('.bottom-nav .nav-item').count() === 4, 'Bottom Navigation دقیقاً ۴ بخش')
  ok(await page.locator('.bottom-nav [data-nav=search]').count() === 0 && await page.locator('.app-header a[aria-label=جستجو]').count() === 1, 'جستجو فقط در Header')
  // فیلتر
  await page.fill('input[type=search]', 'بقره'); ok(await page.locator('.surah').count() === 1, 'فیلتر نام سوره')
  await page.fill('input[type=search]', ''); 
  // قلب سوره
  await page.locator('.surah .heart').nth(1).click(); await page.waitForSelector('.surah .heart.on'); ok(await page.locator('.surah .heart.on').count() === 1, 'قلب سوره')
  // تم
  await page.screenshot({ path: '/tmp/s-list-light.png' })
  await page.click('.app-header .icon-btn[aria-label="تم تاریک"]'); ok(await page.evaluate(() => document.documentElement.dataset.theme) === 'dark', 'تم تاریک اعمال شد')
  await page.screenshot({ path: '/tmp/s-list-dark.png' })
  await page.reload(); await page.waitForSelector('.surah')
  ok(await page.evaluate(() => document.documentElement.dataset.theme) === 'dark', 'تم پس از بارگذاری دوباره حفظ شد')
  ok(await page.locator('.surah .heart.on').count() === 1, 'قلب سوره پس از بارگذاری دوباره حفظ شد (IndexedDB)')
  ok(errs.length === 0, 'بدون خطای کنسول (لیست) ' + errs.join('|'))
}

// 2) لینک مستقیم + دسته‌ای + کش
{
  const { page, m, errs, ctx } = await newPage()
  await page.goto(URL0 + '/quran/2?ayah=255'); await page.waitForSelector('#a-255', { timeout: 10000 })
  await page.waitForFunction(() => document.querySelectorAll('.ayah').length === 286, null, { timeout: 10000 })
  const top = await page.evaluate(() => document.getElementById('a-255').getBoundingClientRect().top)
  ok(top > 40 && top < 200, `لینک مستقیم: آیهٔ ۲۵۵ در بالای صفحه است (top=${Math.round(top)})`)
  ok(await page.locator('#a-255.is-selected').count() === 1, 'آیهٔ لینک انتخاب شده')
  const reqs = m.log.filter((x) => x.startsWith('/surah/2/quran-simple'))
  ok(reqs.length >= 2 && reqs[0].includes('limit=259'), `دریافت دسته‌ای: اولین درخواست تا آیهٔ ۲۵۹ (${reqs.join(' , ')})`)
  ok(await page.locator('.bismillah').isVisible(), 'بسم‌الله بالای سوره بقره')
  ok(!(await page.locator('#a-1 .ayah__ar').innerText()).includes('بِسْمِ'), 'بسم‌الله از متن آیهٔ ۱ حذف شد')
  await page.screenshot({ path: '/tmp/s-reader.png' })
  // بازگشت و کش
  const before = m.log.length
  await page.goto(URL0 + '/quran/2'); await page.waitForSelector('.ayah')
  await page.waitForTimeout(800)
  ok(m.log.slice(before).filter((x) => x.includes('/surah/2/') && !x.includes('abdulbasit')).length === 0, 'متن پس از بازکردن دوباره از IndexedDB آمد (بدون درخواست شبکه؛ فهرست صوتِ آمادهٔ پخش مستثناست)')
  ok(errs.length === 0, 'بدون خطای کنسول (خواننده) ' + errs.join('|'))
  // آخرین موقعیت
  await page.evaluate(() => document.getElementById('a-100').scrollIntoView({ block: 'start' })); await page.waitForTimeout(900)
  const last = await page.evaluate(() => JSON.parse(localStorage.getItem('qn.last')))
  ok(last?.s === 2 && last.n >= 98 && last.n <= 101, 'آخرین موقعیت مطالعه ذخیره شد ' + JSON.stringify(last))
  // ناوبری آیه و اشتراک
  await page.click('#a-100'); await page.click('.ayah-bar [aria-label="آیهٔ بعدی"]')
  ok(await page.locator('#a-101.is-selected').count() === 1, 'آیهٔ بعدی')
  ok((await page.evaluate(() => location.search)) === '?ayah=101', 'URL با آیهٔ انتخابی هماهنگ شد')
  await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: URL0 })
  await page.evaluate(() => { Object.defineProperty(navigator, 'share', { value: undefined, configurable: true }) })
  await page.click('.ayah-bar [aria-label="کپی"]'); await page.waitForSelector('.toast.show')
  const clip = await page.evaluate(() => navigator.clipboard.readText())
  ok(clip.includes('﴿ آیه 101 از 2 ﴾') && clip.includes('ترجمه 2:101 که') && clip.includes('سوره ' ) && clip.trim().endsWith('/quran/2?ayah=101'), 'کپی آیه: متن عربی + ترجمه (ک فارسی) + مرجع + لینک')
  ok(await page.locator('.ayah-bar .ayah-bar__btn[aria-label="پخش"] svg[data-icon=play]').count() === 1, 'نوار آیه: دکمهٔ «پخش» برای همین آیه هست')
  await page.click('.ayah-bar [aria-label="پخش"]'); await page.waitForSelector('#a-101.is-playing', { timeout: 8000 }).catch(() => {})
  ok(await page.locator('#a-101.is-playing').count() === 1, 'لمس «پخش»: همین آیه (۱۰۱) پخش می‌شود')
  ok(await page.locator('.mini-player').isVisible(), 'مینی‌پلیر نمایان شد (ادامهٔ سوره در صف)')
  await page.click('.ayah-bar [aria-label="اشتراک"]'); await page.waitForSelector('.share-preview')
  const prev = await page.locator('.share-preview').innerText()
  ok(prev.includes('﴿ آیه 101 از 2 ﴾') && prev.includes('🌿 ترجمه') && prev.includes('/quran/2?ayah=101&play=1') && /\/quran\/2\?ayah=101\s*$/.test(prev.trim()), 'اشتراک: متن جذاب با عربی/فارسی جدا + لینک خواندن و شنیدن')
  await page.keyboard.press('Escape')
  await page.click('.ayah-bar [aria-label="ذخیره"]'); await page.waitForTimeout(200)
  ok(await page.locator('#a-101.is-fav').count() === 1, 'قلب آیه')
  // فونت: موقعیت حفظ می‌شود
  await page.screenshot({ path: '/tmp/s-reader-bar.png' })
}

// 3) صوت
{
  const { page, errs } = await newPage()
  await page.goto(URL0 + '/quran/1'); await page.waitForSelector('.ayah')
  await page.click('#a-3'); await page.waitForSelector('.mini-player:not([hidden])'); await page.waitForFunction(() => document.querySelector('.mini-player strong')?.textContent.includes('آیه ۳')); ok(true, 'لمس آیه ۳: مینی‌پلیر همان آیه را آماده نشان می‌دهد'); await page.click('.mini-player__play')
  await page.waitForFunction(() => document.querySelector('.mini-player') && !document.querySelector('.mini-player').hidden, null, { timeout: 8000 })
  ok((await page.locator('.mini-player__info strong').innerText()).includes('آیه ۳'), 'پخش از آیهٔ انتخابی (۳)')
  await page.waitForFunction(() => document.querySelector('.mini-player__info strong').textContent.includes('۴'), null, { timeout: 8000 })
  ok(true, 'ادامهٔ پیوسته به آیهٔ بعد')
  await page.waitForTimeout(200); ok(await page.locator('#a-4.is-playing, #a-5.is-playing').count() === 1, 'هایلایت آیهٔ در حال پخش')
  // سرعت
  const hold = async (sel) => { await page.locator(sel).hover(); await page.mouse.down(); await page.waitForTimeout(700); await page.mouse.up() }
  await page.click('.mini-chip:has-text("×")'); ok((await page.locator('.mini-chip').first().innerText()).includes('۱٫۲۵'), 'لمس سرعت: یک پله جلو (۱٫۲۵×) بدون برگه'); ok(await page.locator('.sheet').count() === 0, 'برای تغییر سریع برگه باز نمی‌شود')
  await hold('.mini-chip:has-text("×")'); await page.waitForSelector('.sheet .chip'); await page.click('.sheet .chip:has-text("۰٫۷۵")'); ok((await page.locator('.mini-chip').first().innerText()).includes('۰٫۷۵'), 'نگه‌داشتن سرعت: برگهٔ تنظیم دقیق'); await page.click('.mini-chip:has-text("×")'); await page.click('.mini-chip:has-text("×")'); await page.click('.mini-chip:has-text("×")')
  // تکرار آیه
  await page.click('.mini-chip[aria-label="تکرار"]')
  ok(await page.evaluate(async () => { const { player } = await import('/js/player/player.js'); return player.repeat.mode === 'ayah' && player.repeat.count === 2 }), 'تکرار آیه ×۲')
  await page.keyboard.press('Escape')
  // ناوبری بین بخش‌ها: پلیر ادامه دارد
  await page.click('.nav-item[data-nav=settings]'); await page.waitForSelector('.setting')
  ok(await page.locator('.mini-player:not([hidden])').count() === 1, 'پلیر هنگام جابه‌جایی بین بخش‌ها می‌ماند')
  await page.screenshot({ path: '/tmp/s-settings.png' })
  // resume
  await page.reload(); await page.waitForSelector('.setting')
  ok(await page.locator('.mini-player:not([hidden])').count() === 1, 'پس از بازگشایی، پلیر آخرین آیه را برای ادامه نشان می‌دهد')
  ok(errs.length === 0, 'بدون خطای کنسول (صوت/تنظیمات) ' + errs.join('|'))
}

// 4) API بدون پشتیبانی offset/limit
{
  const { page, m, errs } = await newPage({}, { supportsOffset: false })
  await page.goto(URL0 + '/quran/36'); await page.waitForFunction(() => document.querySelectorAll('.ayah').length === 83, null, { timeout: 10000 })
  ok(true, 'سرور بدون offset/limit: کل سوره بدون خطا نمایش داده شد')
  ok(errs.length === 0, 'بدون خطای کنسول (بدون offset) ' + errs.join('|'))
}

// 5) خطای API + تلاش مجدد
{
  const { page, m } = await newPage({}, { failSurah: 18 })
  await page.goto(URL0 + '/quran/18'); await page.waitForSelector('.banner:not([hidden]) button', { timeout: 15000 })
  ok(true, 'خطای API: پیام و دکمهٔ «تلاش دوباره»')
  m.opts.failSurah = null; await page.click('.banner button'); await page.waitForFunction(() => document.querySelectorAll('.ayah').length === 110, null, { timeout: 10000 })
  ok(true, 'تلاش دوباره موفق')
}

// 6) دانلود سوره (متن + صوت)
{
  const { page, m } = await newPage()
  await page.goto(URL0 + '/quran/108'); await page.waitForSelector('.ayah')
  await page.click('.app-header [aria-label="ذخیره برای آفلاین"]'); await page.click('.sheet .btn')
  await page.waitForFunction(() => /ذخیره‌شده/.test(document.querySelector('.sheet .btn')?.textContent || ''), null, { timeout: 10000 })
  const cnt = await page.evaluate(async () => (await import('/js/data/downloads.js')).audioCount('ar.abdulbasitmurattal.hafs', 108))
  ok(cnt === 3, 'دانلود: ۳ آیهٔ صوت سورهٔ کوثر در IndexedDB ' + cnt)
}

// 7) دسکتاپ
{
  const { page } = await newPage({ viewport: { width: 1280, height: 800 } })
  await page.goto(URL0 + '/quran'); await page.waitForSelector('.surah'); await page.screenshot({ path: '/tmp/s-desktop.png' })
}
await browser.close()
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
