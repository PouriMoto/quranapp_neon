// S9: جستجو. نیازمند: node tests/serve.mjs . 4173
import { createRequire } from 'node:module'
const { chromium } = createRequire('/home/claude/.npm-global/lib/node_modules/')('playwright')
import { installMock } from './mock-api.mjs'
const U = 'http://localhost:4173'
let pass = 0, fail = 0
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? '✅ ' : '❌ ') + m) }
const b = await chromium.launch()
async function fresh(opts) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 800 }, locale: 'fa-IR' })
  const mock = await installMock(ctx, opts)
  const page = await ctx.newPage(); const errs = []
  page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (c) => c.type() === 'error' && !/Failed to load resource/.test(c.text()) && errs.push(c.text()))
  return { ctx, page, errs, ...mock }
}
const searches = (log) => log.filter((x) => x.startsWith('SEARCH:'))
const cards = (p) => p.locator('.rcard')
const favKeys = (p) => p.evaluate(() => new Promise((res) => { const r = indexedDB.open('quranhub-neon'); r.onsuccess = () => { const q = r.result.transaction('fav').objectStore('fav').getAllKeys(); q.onsuccess = () => res(q.result) } }))

// ——— ۱) پوستهٔ صفحه و حالت اولیه
{
  const { page: p, errs } = await fresh()
  await p.goto(U + '/quran'); await p.waitForSelector('.surah')
  await p.click('a[aria-label="جستجو"]'); await p.waitForSelector('.search-input')
  ok(new URL(p.url()).pathname === '/search', 'ذره‌بین هدر → /search')
  ok(!(await p.locator('.stub__icon [data-icon=search]').count() === 0) && /جستجو در قرآن/.test(await p.locator('.search-empty').innerText()), 'حالت اولیه (دیگر stub «S9» نیست)')
  ok(!/S9|نشست/.test(await p.locator('main').innerText()), 'متن stub حذف شده')
  ok(await p.locator('.app-header h1').innerText() === 'جستجو', 'عنوان هدر «جستجو»')
  ok(await p.evaluate(() => document.activeElement?.classList.contains('search-input')), 'فوکوس روی کادر جستجو')
  ok(await p.locator('[data-example]').count() === 5, 'نمونه‌جستجوها')
  ok(await p.locator('.bottom-nav .nav-item').count() === 4, 'ناوبری پایین همچنان ۴ بخش')
  ok(await p.locator('.bottom-nav .active').count() === 0, 'جستجو در ناوبری پایین فعال نیست')
  // اندازهٔ هدف لمسی
  const hs = await p.evaluate(() => [...document.querySelectorAll('.search-input, .seg__b, .chip')].map((e) => e.getBoundingClientRect().height))
  ok(hs.every((x) => x >= 36), 'ارتفاع کنترل‌ها معقول ' + hs.map(Math.round))
  const seg = await p.locator('.seg__b').first().boundingBox(); ok(seg.height >= 44, 'هدف لمسی تب‌ها ≥۴۴')
  // کوتاه
  await p.fill('.search-input', 'ص'); await p.press('.search-input', 'Enter')
  ok(/حداقل ۲ حرف/.test(await p.locator('[data-role=status]').innerText()), 'ورودی کوتاه: راهنما')
  ok(await p.locator('.search-input').getAttribute('aria-label') === 'عبارت جستجو', 'برچسب دسترس‌پذیر ورودی')
  ok(errs.length === 0, 'بدون خطای کنسول ' + errs.join('|'))
}

// ——— ۲) debounce، نتایج، لینک، گنجینه، مسیر حفظ
{
  const { page: p, errs, log, ctx } = await fresh()
  await p.goto(U + '/search'); await p.waitForSelector('.search-input')
  await p.click('.search-input'); await p.keyboard.type('صبر', { delay: 40 })
  await p.waitForSelector('.rcard')
  ok(searches(log).length === 1 && searches(log)[0] === 'SEARCH:صبر', 'debounce: تایپ پشت‌سرهم = یک درخواست ' + searches(log).length)
  ok(await cards(p).count() === 4, 'چهار نتیجهٔ «صبر»')
  const ref = await p.locator('.rcard').first().locator('[data-role=ref]').innerText()
  ok(/سوره البقره · آیه ۱۵۳/.test(ref), 'نام سوره و شمارهٔ آیه: ' + ref)
  ok(/۴ نتیجه برای «صبر»/.test(await p.locator('[data-role=status]').innerText()) && /آیتی/.test(await p.locator('[data-role=status]').innerText()), 'شمار نتایج و نام ترجمه')
  ok(await p.locator('.rcard mark').count() >= 4 && (await p.locator('.rcard mark').first().innerText()) === 'صبر', 'هایلایت عبارت')
  ok(!(await p.locator('.rcard').first().innerText()).includes('ك'), 'متن ترجمه با faText (بدون ك عربی)')
  ok(new URL(p.url()).search === '?q=%D8%B5%D8%A8%D8%B1', 'URL با ?q هماهنگ شد')
  // متن عربی در صورت نیاز
  const c0 = cards(p).first()
  await c0.locator('[data-act=other]').click(); await p.waitForSelector('.rcard [data-role=other]')
  ok((await c0.locator('[data-role=other]').innerText()).includes('آیه 153 از 2'), 'نمایش متن عربی آیه بر حسب نیاز')
  ok(await c0.locator('[data-act=other]').getAttribute('aria-expanded') === 'true', 'aria-expanded')
  // گنجینه
  await c0.locator('[data-act=fav]').click(); await p.waitForTimeout(150)
  ok((await favKeys(p)).includes('a:2:153') && await c0.locator('[data-act=fav]').getAttribute('aria-pressed') === 'true', 'افزودن به گنجینه')
  ok(/در گنجینه/.test(await c0.locator('[data-act=fav]').innerText()), 'برچسب «در گنجینه»')
  // مسیر حفظ
  await c0.locator('[data-act=mem]').click(); await p.waitForTimeout(100)
  let plan = await p.evaluate(() => JSON.parse(localStorage.getItem('qn.memplan')))
  ok(plan.items.length === 1 && plan.items[0].s === 2 && plan.items[0].from === 153 && plan.items[0].to === 153, 'افزودن آیه به مسیر حفظ ' + JSON.stringify(plan.items))
  ok(await c0.locator('[data-act=mem]').isDisabled() && /در مسیر حفظ/.test(await c0.locator('[data-act=mem]').innerText()), 'دکمه پس از افزودن غیرفعال و «در مسیر حفظ»')
  await cards(p).nth(1).locator('[data-act=mem]').click()
  plan = await p.evaluate(() => JSON.parse(localStorage.getItem('qn.memplan')))
  ok(plan.items.length === 2, 'آیهٔ دور = بازهٔ جدید')
  // صفحهٔ حفظ همین مسیر را نشان می‌دهد
  await p.click('.bottom-nav [data-nav=memorize]'); await p.waitForSelector('.plan-item')
  ok(await p.locator('.plan-item').count() === 2 && /آیهٔ ۱۵۳ تا ۱۵۳/.test(await p.locator('.plan-item').first().innerText()), 'مسیر در /memorize دیده می‌شود')
  await p.goBack(); await p.waitForSelector('.rcard')
  ok(await p.locator('.search-input').inputValue() === 'صبر' && await cards(p).count() === 4, 'بازگشت: عبارت و نتایج بازیابی شد')
  ok(await cards(p).first().locator('[data-act=mem]').isDisabled(), 'وضعیت «در مسیر حفظ» پس از بازگشت درست است')
  // لینک به آیه
  await cards(p).nth(2).locator('[data-role=ref]').click(); await p.waitForSelector('.ayah')
  ok(new URL(p.url()).pathname === '/quran/3' && new URL(p.url()).search === '?ayah=200', 'لینک نتیجه → /quran/3?ayah=200')
  await p.goBack(); await p.waitForSelector('.rcard')
  await cards(p).nth(3).locator('[data-act=open]').click(); await p.waitForSelector('.ayah')
  ok(new URL(p.url()).pathname === '/quran/103', 'دکمهٔ «مطالعه»')
  // حذف از گنجینه
  await p.goBack(); await p.waitForSelector('.rcard')
  await cards(p).first().locator('[data-act=fav]').click(); await p.waitForTimeout(150)
  ok(!(await favKeys(p)).includes('a:2:153'), 'حذف از گنجینه با لمس دوباره')
  // هم‌گام با گنجینه
  ok(errs.length === 0, 'بدون خطای کنسول ' + errs.join('|'))
}

// ——— ۳) ی/ک فارسی، بدون نتیجه، پیشنهاد عربی، صفحه‌بندی، ورودی ?q
{
  const { page: p, log } = await fresh()
  await p.goto(U + '/search?q=' + encodeURIComponent('کسانی')); await p.waitForSelector('.rcard')
  ok(await p.locator('.search-input').inputValue() === 'کسانی', 'لینک مستقیم /search?q= مقدار را پر می‌کند')
  ok(searches(log).join() === 'SEARCH:کسانی,SEARCH:كساني', 'بدون نتیجه با «ک» فارسی ← یک بار تکرار با «ك» عربی ' + searches(log))
  ok(await cards(p).count() === 2 && await p.locator('.rcard mark').count() >= 2, 'نتایج و هایلایت با ی/ک یکسان')
  await p.fill('.search-input', 'زززز'); await p.press('.search-input', 'Enter'); await p.waitForSelector('[data-state=search]')
  ok(/نتیجه‌ای پیدا نشد/.test(await p.locator('.search-empty').innerText()), 'بدون نتیجه (۴۰۴ سرور = صفر نتیجه، نه خطا)')
  ok(await p.locator('[data-error]').count() === 0, 'بدون نتیجه خطا نیست')
  ok(await p.locator('[data-act=switch-ar]').count() === 0, 'عبارت فارسی: پیشنهاد جستجوی عربی نیست')
  await p.fill('.search-input', 'الرَّحْمَةِ'); await p.press('.search-input', 'Enter'); await p.waitForSelector('[data-act=switch-ar]')
  ok(true, 'عبارت عربی بدون نتیجه: پیشنهاد «جستجو در متن عربی»')
  await p.click('[data-act=switch-ar]'); await p.waitForSelector('.search-empty')
  await p.waitForFunction(() => !/در حال جستجو/.test(document.querySelector('.search-empty')?.textContent || 'x'), null, { timeout: 15000 }); ok(await p.locator('.seg__b.active').getAttribute('data-mode') === 'ar' && /هنوز متن عربی سوره‌ای/.test(await p.locator('.search-empty').innerText()), 'حالت عربی بدون سورهٔ ذخیره‌شده: راهنما')
  ok(new URL(p.url()).searchParams.get('mode') === 'ar', 'mode در URL')
  await p.click('[data-mode=tr]'); await p.fill('.search-input', 'شکر'); await p.press('.search-input', 'Enter'); await p.waitForSelector('.rcard')
  ok(await cards(p).count() === 20 && /۳۰ نتیجه/.test(await p.locator('[data-role=status]').innerText()), 'صفحه‌بندی: ۲۰ مورد نخست از ۳۰')
  await p.click('[data-act=more]'); ok(await cards(p).count() === 30 && await p.locator('[data-act=more]').count() === 0, '«نمایش بیشتر» بقیه را می‌آورد')
}

// ——— ۴) نتیجهٔ کهنه (race)
{
  const { page: p, log } = await fresh({ searchDelayFor: { 'صبر': 900 } })
  await p.goto(U + '/search'); await p.waitForSelector('.search-input')
  await p.fill('.search-input', 'صبر'); await p.press('.search-input', 'Enter')
  await p.waitForSelector('[aria-busy=true]')
  await p.fill('.search-input', 'رحمان'); await p.press('.search-input', 'Enter'); await p.waitForSelector('.rcard')
  await p.waitForTimeout(1200)
  ok(await cards(p).count() === 1 && await cards(p).first().getAttribute('data-key') === '55:1', 'نتیجهٔ کهنهٔ «صبر» جایگزین جدید نشد')
  ok(searches(log).length === 2, 'دو درخواست')
  // پاک‌کردن
  await p.click('[data-act=clear]'); ok(await p.locator('.search-empty').count() === 1 && await p.locator('.search-input').inputValue() === '' && new URL(p.url()).search === '', 'پاک‌کردن: بازگشت به حالت اولیه و پاک‌شدن ?q')
}

// ——— ۵) خطای سرور و آفلاین
{
  const { page: p, ctx, opts, log } = await fresh({ searchFail: 500 })
  await p.goto(U + '/search'); await p.waitForSelector('.search-input')
  await p.fill('.search-input', 'صبر'); await p.press('.search-input', 'Enter'); await p.waitForSelector('[data-error=server]', { timeout: 10000 })
  ok(/جستجو ناموفق/.test(await p.locator('.search-empty').innerText()), 'خطای سرور: پیام')
  opts.searchFail = null
  await p.click('[data-act=retry]'); await p.waitForSelector('.rcard')
  ok(await cards(p).count() === 4, 'تلاش دوباره موفق')
  // آفلاین
  await ctx.setOffline(true); opts.networkDown = true
  await p.fill('.search-input', 'رحمان'); await p.press('.search-input', 'Enter'); await p.waitForSelector('[data-error=offline]', { timeout: 10000 })
  ok(/آفلاین هستید/.test(await p.locator('.search-empty').innerText()) && await p.locator('[data-act=switch-ar]').count() === 1, 'آفلاین: پیام + پیشنهاد جستجوی عربی محلی')
  await ctx.setOffline(false); opts.networkDown = false; await p.evaluate(() => dispatchEvent(new Event('online')))
  await p.waitForSelector('.rcard', { timeout: 8000 })
  ok(await cards(p).count() === 1, 'برگشتن اینترنت: جستجو خودکار تکرار شد')
}

// ——— ۶) جستجوی عربی محلی (آفلاین‌پذیر)
{
  const { page: p, ctx } = await fresh()
  await p.goto(U + '/quran/108'); await p.waitForSelector('.ayah'); await p.waitForTimeout(500)
  await p.goto(U + '/search?mode=ar'); await p.waitForSelector('.search-input')
  ok(await p.locator('.seg__b.active').getAttribute('data-mode') === 'ar', '?mode=ar فعال')
  await ctx.setOffline(true)
  await p.fill('.search-input', 'آیه 2 از 108'); await p.press('.search-input', 'Enter'); await p.waitForSelector('.rcard')
  ok(await cards(p).count() === 1 && await cards(p).first().getAttribute('data-key') === '108:2', 'جستجوی عربی محلی بدون اینترنت')
  ok(/۱ سورهٔ ذخیره‌شده/.test(await p.locator('[data-role=status]').innerText()) && await p.locator('.rcard .ayah__ar').count() === 1 && await p.locator('.rcard mark').count() === 1, 'عربی: شمار سورهٔ جستجوشده + هایلایت')
  ok(/سوره الکوثر · آیه ۲/.test(await p.locator('[data-role=ref]').innerText()), 'نام سوره و آیه در حالت عربی')
  ctx.setOffline(false)
  await p.fill('.search-input', 'آیه'); await p.press('.search-input', 'Enter'); await p.waitForFunction(() => document.querySelectorAll('.rcard').length === 3)
  ok(true, 'سه آیهٔ سورهٔ کوثر')
  await p.reload(); await p.waitForSelector('.rcard')
  ok(await p.locator('.seg__b.active').getAttribute('data-mode') === 'ar' && await p.locator('.rcard').count() === 3, 'بازخوانی صفحه: ?q و mode حفظ می‌شود')
}
console.log(`\n${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0)
