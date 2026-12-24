import { createRequire } from 'node:module'
const { chromium } = createRequire('/home/claude/.npm-global/lib/node_modules/')('playwright')
import { installMock } from './mock-api.mjs'
const U = 'http://localhost:4173'; let pass = 0, fail = 0
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? '✅ ' : '❌ ') + m) }
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 800 }, locale: 'fa-IR', serviceWorkers: 'block' }); await installMock(ctx)
const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message))
await p.goto(U + '/treasury'); await p.waitForSelector('[data-role=rnd-ar]', { timeout: 10000 })
ok((await p.locator('[data-role=rnd-ar]').innerText()).length > 0, 'گنجینه: آیهٔ تصادفی با متن عربی')
ok((await p.locator('[data-role=rnd-tr]').innerText()).length > 0, 'گنجینه: ترجمه هم هست')
const ref1 = await p.locator('.rnd__ref b').innerText()
let changed = false; for (let i = 0; i < 6 && !changed; i++) { await p.click('[data-act=rnd-next]'); await p.waitForSelector('[data-role=rnd-ar]'); await p.waitForTimeout(300); changed = (await p.locator('.rnd__ref b').innerText()) !== ref1 }
ok(changed, '«آیهٔ دیگر» آیهٔ متفاوتی می‌آورد')
const hr = await p.locator('.rnd a[data-link]').getAttribute('data-link'); ok(/^\/quran\/\d+\?ayah=\d+$/.test(hr), 'لینک خواندن: ' + hr)
ok(await p.locator('.nav-item').count() === 4, 'نوار پایین هنوز ۴ تب (تب پنجم برای Reels رزرو است)')
// ——— S19: قاری عربی + ناپایدار + بخش پیشرفتهٔ بسته
{
  const c2 = await b.newContext({ viewport: { width: 390, height: 800 }, locale: 'fa-IR', serviceWorkers: 'block' }); await installMock(c2, { advClosed: true })
  await c2.route(U + '/data/reciters-status.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ v: 1, checked: 'x', status: { 'ar.alafasy.hafs': 'bad', 'ar.abdulbasitmurattal.hafs': 'ok' } }) }))
  const q = await c2.newPage(); await q.goto(U + '/settings'); await q.waitForSelector('[data-role=rec-list] [data-id]')
  ok(/عبد الباسط/.test(await q.locator('[data-role=rec-list] [data-id="ar.abdulbasitmurattal.hafs"]').innerText()), 'قاری با رسم‌الخط عربی نمایش داده می‌شود')
  ok(/ناپایدار/.test(await q.locator('[data-role=rec-list] [data-id="ar.alafasy.hafs"]').innerText()), 'قاری ناسالم برچسب «ناپایدار» دارد')
  ok(await q.locator('[data-role=rec-list] [data-id="ar.abdulbasitmurattal.hafs"] .tag-bad').count() === 0, 'قاری سالم برچسب ندارد')
  const ids = await q.locator('[data-role=rec-list] [data-id]').evaluateAll((e) => e.map((x) => x.dataset.id)); ok(ids.at(-1) === 'ar.alafasy.hafs', 'ناپایدارها ته فهرست‌اند')
  ok(await q.locator('details.adv').evaluate((d) => !d.open) && !(await q.locator('[data-act=export]').isVisible()), 'بخش پیشرفته به‌صورت پیش‌فرض بسته است')
  await q.click('details.adv summary'); ok(await q.locator('[data-act=export]').isVisible(), 'با باز کردن، پشتیبان‌گیری دیده می‌شود')
  await q.reload(); await q.waitForSelector('details.adv'); ok(await q.locator('details.adv').evaluate((d) => d.open), 'وضعیت باز بودن به یاد سپرده می‌شود')
  await c2.close()
}
ok(errs.length === 0, 'بدون خطا ' + errs.join('|'))
console.log(`\n${pass} ✅ ${fail} ❌`); await b.close(); process.exit(fail ? 1 : 0)
