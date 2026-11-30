// S10 e2e: دو «دستگاه» (دو context) با یک سرور همگام‌سازی (Core.gs واقعی در vm). نیازمند: node tests/serve.mjs . 4173
import { createRequire } from 'node:module'
const { chromium } = createRequire('/home/claude/.npm-global/lib/node_modules/')('playwright')
import { installMock } from './mock-api.mjs'
import { createSyncServer, SERVICE_URL } from './sync-server.mjs'
const U = 'http://localhost:4173'
let pass = 0, fail = 0
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? '✅ ' : '❌ ') + m) }
const b = await chromium.launch()
const server = createSyncServer()
async function device() {
  const ctx = await b.newContext({ viewport: { width: 390, height: 800 }, locale: 'fa-IR' })
  await installMock(ctx); await server.install(ctx)
  const page = await ctx.newPage(); const errs = []
  page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (c) => c.type() === 'error' && !/Failed to load resource/.test(c.text()) && errs.push(c.text()))
  return { ctx, page, errs }
}
const status = (p) => p.locator('[data-role=sync-status]').getAttribute('data-status')

const A = await device(), B = await device()
// ——— A: داده می‌سازد (گنجینه + مسیر حفظ) و همگام‌سازی را روشن می‌کند
const pa = A.page
await pa.goto(U + '/search?q=' + encodeURIComponent('صبر')); await pa.waitForSelector('.rcard')
await pa.locator('.rcard').first().locator('[data-act=fav]').click(); await pa.locator('.rcard').first().locator('[data-act=mem]').click(); await pa.waitForTimeout(200)
await pa.goto(U + '/settings'); await pa.waitForSelector('[data-role=sync]')
ok(await status(pa) === 'off' && /اختیاری/.test(await pa.locator('[data-role=sync]').innerText()), 'تنظیمات: بخش همگام‌سازی، حالت خاموش')
await pa.fill('[data-f=url]', 'https://evil.example/exec'); await pa.click('[data-act=sync-on]')
await pa.waitForFunction(() => /آدرس سرویس معتبر نیست/.test(document.querySelector('[data-role=sync-msg]').textContent))
ok(server.log.length === 0, 'آدرس نامعتبر: هیچ درخواستی ارسال نشد')
server.state.html = true
await pa.fill('[data-f=url]', SERVICE_URL); await pa.click('[data-act=sync-on]')
await pa.waitForFunction(() => /JSON نیست/.test(document.querySelector('[data-role=sync-msg]').textContent))
ok(await status(pa) === 'off', 'پاسخ HTML (دسترسی Anyone نیست): پیام راهنما و روشن نشد')
server.state.html = false
await pa.click('[data-act=sync-on]')
await pa.waitForFunction(() => document.querySelector('[data-role=sync-status]')?.dataset.status === 'idle', null, { timeout: 8000 })
const key = await pa.evaluate(() => JSON.parse(localStorage.getItem('qn.sync')).id)
ok(/^[A-Za-z0-9_-]{24}$/.test(key), 'کلید تصادفی ۲۴ نویسه ساخته شد')
ok(/^•+$/.test(await pa.locator('[data-role=sync-key]').innerText()) || (await pa.locator('[data-role=sync-key]').innerText()) === key, 'کلید پیش‌فرض مخفی/نمایش درست')
const rows = server.rows(key).map((r) => r.k).sort()
ok(rows.includes('a:2:153') && rows.includes('p:2:153:153'), 'داده‌های موجود پس از روشن‌شدن به سرور رفت ' + rows)
ok(server.log.every((x) => !x || /^(POST text\/plain|ping|push|pull)/.test(x)), 'همهٔ درخواست‌ها POST ساده (text/plain)')

// ——— B: با همان کلید وصل می‌شود
const pb = B.page
await pb.goto(U + '/settings'); await pb.waitForSelector('[data-role=sync]')
await pb.fill('[data-f=url]', SERVICE_URL); await pb.fill('[data-f=key]', key); await pb.click('[data-act=sync-on]')
await pb.waitForFunction(() => document.querySelector('[data-role=sync-status]')?.dataset.status === 'idle', null, { timeout: 8000 })
await pb.goto(U + '/treasury'); await pb.waitForSelector('.tcard')
ok(await pb.locator('.tcard[data-key="2:153"]').count() === 1, 'B: آیهٔ گنجینهٔ A دریافت شد')
await pb.goto(U + '/memorize'); await pb.waitForSelector('.plan-item')
ok(/۱۵۳/.test(await pb.locator('.plan-item').first().innerText()), 'B: مسیر حفظ A دریافت شد')

// ——— B تغییر می‌دهد (افزودن آیهٔ دوم به گنجینه و مسیر) → A با «همگام‌سازی اکنون» می‌گیرد
await pb.goto(U + '/search?q=' + encodeURIComponent('صبر')); await pb.waitForSelector('.rcard')
await pb.locator('.rcard').nth(1).locator('[data-act=fav]').click(); await pb.locator('.rcard').nth(1).locator('[data-act=mem]').click()
await pb.waitForTimeout(300)
await pb.goto(U + '/settings'); await pb.waitForSelector('[data-role=sync]')
await pb.click('[data-act=sync-now]'); await pb.waitForFunction(() => /انجام شد/.test(document.querySelector('[data-role=sync-msg]').textContent), null, { timeout: 8000 })
ok(server.rows(key).some((r) => r.k === 'a:2:155' && !r.d), 'تغییر B به سرور رسید')
await pa.reload(); await pa.waitForSelector('[data-role=sync]'); await pa.click('[data-act=sync-now]')
await pa.waitForFunction(() => /انجام شد/.test(document.querySelector('[data-role=sync-msg]').textContent), null, { timeout: 8000 })
await pa.goto(U + '/treasury'); await pa.waitForSelector('.tcard')
ok(await pa.locator('.tcard').count() === 2, 'A: آیهٔ B دریافت شد (۲ آیه در گنجینه)')

// ——— حذف از A → B (tombstone)
await pa.locator('.tcard[data-key="2:155"] [data-act=remove], .tcard[data-key="2:155"] [data-act=fav]').first().click().catch(() => {})
await pa.goto(U + '/search?q=' + encodeURIComponent('صبر')); await pa.waitForSelector('.rcard')
if (await pa.locator('.rcard').nth(1).locator('[data-act=fav]').getAttribute('aria-pressed') === 'true') await pa.locator('.rcard').nth(1).locator('[data-act=fav]').click()
await pa.waitForFunction(() => true); await pa.waitForTimeout(300)
await pa.goto(U + '/settings'); await pa.click('[data-act=sync-now]'); await pa.waitForFunction(() => /انجام شد/.test(document.querySelector('[data-role=sync-msg]').textContent), null, { timeout: 8000 })
ok(server.rows(key).find((r) => r.k === 'a:2:155')?.d === true, 'حذف A به‌صورت tombstone در سرور')
await pb.goto(U + '/settings'); await pb.click('[data-act=sync-now]'); await pb.waitForFunction(() => /انجام شد/.test(document.querySelector('[data-role=sync-msg]').textContent), null, { timeout: 8000 })
await pb.goto(U + '/treasury'); await pb.waitForSelector('.tcard')
ok(await pb.locator('.tcard').count() === 1, 'B: حذف به B رسید')

// ——— آفلاین/سرور خراب: خطای قابل‌فهم، صف می‌ماند، بعد خودکار بازیابی
await pa.goto(U + '/search?q=' + encodeURIComponent('رحمان')); await pa.waitForSelector('.rcard')
server.state.down = true
await pa.locator('.rcard').first().locator('[data-act=fav]').click(); await pa.waitForTimeout(200)
await pa.goto(U + '/settings'); await pa.waitForSelector('[data-role=sync]')
await pa.click('[data-act=sync-now]'); await pa.waitForFunction(() => document.querySelector('[data-role=sync-status]')?.dataset.status === 'error', null, { timeout: 8000 })
ok(/اتصال برقرار نیست/.test(await pa.locator('[data-role=sync-status]').innerText()) && /در صف ارسال: ۱/.test(await pa.locator('[data-role=sync-detail]').innerText()), 'قطع سرویس: خطا و تغییر در صف (local-first: برنامه کار می‌کند)')
server.state.down = false
await pa.click('[data-act=sync-now]'); await pa.waitForFunction(() => document.querySelector('[data-role=sync-status]')?.dataset.status === 'idle' && /در صف ارسال: ۰/.test(document.querySelector('[data-role=sync-detail]')?.textContent ?? ''), null, { timeout: 8000 })
ok(server.rows(key).some((r) => r.k === 'a:55:1' && !r.d), 'پس از وصل‌شدن، صف ارسال شد')

// ——— پایداری پس از بازخوانی و کلید/ویژگی‌ها
await pa.reload(); await pa.waitForSelector('[data-role=sync]')
ok(await status(pa) === 'idle' || await status(pa) === 'syncing', 'پس از بازخوانی همگام‌سازی روشن می‌ماند')
await pa.click('[data-act=reveal]'); ok((await pa.locator('[data-role=sync-key]').innerText()) === key, 'نمایش کلید')
await pa.click('[data-act=sync-off]'); await pa.waitForTimeout(300); ok(await status(pa) === 'off' && await pa.locator('[data-act=sync-resume]').count() === 1, 'خاموش‌کردن: کلید می‌ماند، «روشن‌کردن دوباره»')
const before = server.rows(key).length
await pa.goto(U + '/search?q=' + encodeURIComponent('شکر')); await pa.waitForSelector('.rcard'); await pa.locator('.rcard').first().locator('[data-act=fav]').click(); await pa.waitForTimeout(500)
ok(server.rows(key).length === before, 'خاموش: تغییرات به ابر نمی‌رود')
// حذف همهٔ داده‌ها = بدون پاک‌کردن ابر
await pb.goto(U + '/settings'); await pb.waitForSelector('[data-act=wipe]'); const n0 = server.rows(key).length
await pb.click('[data-act=wipe]'); await pb.click('[data-confirm]'); await pb.waitForTimeout(1500)
ok(server.rows(key).length === n0 && server.rows(key).every((r) => !r.d || r.k === 'a:2:155'), '«حذف همهٔ داده‌ها» روی دستگاه، ابر را پاک/tombstone نمی‌کند')
// فراموش‌کردن + پاک‌کردن ابر
await pa.goto(U + '/settings'); await pa.click('[data-act=sync-forget]'); await pa.click('[data-confirm]')
await pa.waitForFunction(() => !localStorage.getItem('qn.sync'), null, { timeout: 8000 })
ok(server.rows(key).length === 0 && await pa.locator('[data-f=url]').count() === 1, 'حذف کلید + داده‌های ابری')
ok(A.errs.length === 0 && B.errs.length === 0, 'بدون خطای کنسول ' + [...A.errs, ...B.errs].join('|'))
console.log(`\n${pass} passed, ${fail} failed`); await b.close(); process.exit(fail ? 1 : 0)
