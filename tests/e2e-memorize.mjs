// S4–S6: مربی حفظ (مسیر، جلسه، مرور، خلاصه، پشتیبان). نیازمند: node tests/serve.mjs . 4173
import { createRequire } from 'node:module'
const { chromium } = createRequire('/home/claude/.npm-global/lib/node_modules/')('playwright')
import { installMock } from './mock-api.mjs'
const U = 'http://localhost:4173'
let pass = 0, fail = 0
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? '✅ ' : '❌ ') + m) }
const b = await chromium.launch()
async function fresh() {
  const ctx = await b.newContext({ viewport: { width: 390, height: 800 }, locale: 'fa-IR', acceptDownloads: true })
  await installMock(ctx)
  const page = await ctx.newPage(); const errs = []
  page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (c) => c.type() === 'error' && !/Failed to load resource/.test(c.text()) && errs.push(c.text()))
  return { ctx, page, errs }
}
const mem = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('qn.mem') || '{}'))
const { page: p, errs, ctx } = await fresh()
await p.goto(U + '/memorize'); await p.waitForSelector('.mem-hero')
ok(await p.locator('[data-act=start]').isDisabled(), 'بدون مسیر: دکمهٔ شروع غیرفعال')
ok(/هنوز سوره/.test(await p.locator('.mem').innerText()), 'پیام مسیر خالی')

// مسیر: سورهٔ ۱۰۸ آیات ۱–۳ (سه آیه)
await p.click('[data-act=add-plan]'); await p.selectOption('.sheet [data-f=s]', '108'); await p.fill('.sheet [data-f=to]', '3'); await p.click('[data-act=plan-add-ok]')
await p.waitForSelector('.plan-item')
ok(await p.locator('.plan-item').count() === 1 && /آیهٔ ۱ تا ۳/.test(await p.locator('.plan-item').innerText()), 'افزودن بازه به مسیر')
await p.click('[data-act=add-plan]'); await p.selectOption('.sheet [data-f=s]', '108'); await p.fill('.sheet [data-f=to]', '9'); await p.click('[data-act=plan-add-ok]')
ok(await p.locator('.plan-item').count() === 1, 'بازهٔ خارج از محدوده رد می‌شود')
await p.keyboard.press('Escape')
await p.click('[data-act=plan-settings]'); await p.fill('.sheet [data-f=newPerDay]', '2'); await p.dispatchEvent('.sheet [data-f=newPerDay]', 'change')
await p.uncheck('.sheet [data-f=autoPlay]'); await p.keyboard.press('Escape')
await p.waitForSelector('.mem-hero')
ok(/۲/.test(await p.locator('[data-role=today]').innerText()), 'سهمیهٔ روزانه ۲ ذخیره شد')

// جلسه ۱: دو آیهٔ تازه
await p.click('[data-act=start]'); await p.waitForSelector('[data-role=card][data-kind=new] [data-act=to-recall]')
ok(await p.locator('[data-role=ar]').count() === 1 && (await p.locator('[data-role=ar]').innerText()).length > 0, 'آیهٔ تازه: متن عربی هنگام شنیدن نمایش داده می‌شود')
ok(/۱ از ۲/.test(await p.locator('[data-role=count]').innerText()), 'شمارندهٔ جلسه')
await p.click('[data-act=to-recall]'); await p.waitForSelector('[data-act=reveal]')
ok(await p.locator('[data-role=ar]').count() === 0, 'مرحلهٔ یادآوری: متن عربی پنهان است')
ok(await p.locator('[data-role=fade]').count() === 0 && /۴ از ۴/.test(await p.locator('[data-role=level]').innerText()), 'شروع از سخت‌ترین سطح: بدون متن (v0.3)')
ok(await p.locator('[data-act=harder]').isDisabled(), 'در سخت‌ترین سطح «سخت‌تر» غیرفعال است')
await p.click('[data-act=easier]'); ok(await p.locator('[data-role=fade]').count() === 1, '«آسان‌تر»: یک پله آسان‌تر (حرف اول)')
await p.click('[data-act=harder]'); ok(await p.locator('[data-role=fade]').count() === 0, 'برگشت به سخت‌ترین')
await p.click('[data-act=hint]'); ok(await p.locator('.mem-ar.is-hint').count() === 1, 'راهنما: چند کلمهٔ اول')
await p.click('[data-act=reveal]'); await p.waitForSelector('[data-rate=good]')
await p.click('[data-rate=again]')
await p.waitForSelector('[data-role=card]')
let m = await mem(p); ok(m['108:1']?.box === 0 && m['108:1'].lapses === 1, '«نتوانستم»: ذخیره با جعبه ۰')
await p.click('[data-act=to-recall]'); await p.click('[data-act=reveal]'); await p.click('[data-rate=good]')
await p.waitForSelector('[data-role=card]')
ok(/۳ از ۳/.test(await p.locator('[data-role=count]').innerText()), 'آیهٔ ناموفق یک‌بار به انتها برگشت (۳ کارت)')
ok((await p.locator('[data-role=card]').getAttribute('data-key')) === '108:1', 'کارت برگشتی همان آیه است')
await p.click('[data-act=to-recall]'); await p.click('[data-act=reveal]'); await p.click('[data-rate=hard]')
await p.waitForSelector('[data-role=summary]')
const sumTxt = await p.locator('[data-role=summary]').innerText()
ok(/آفرین/.test(sumTxt) && await p.locator('[data-role=summary] .forecast__c').count() === 8, 'خلاصهٔ جلسه با پیش‌بینی ۸ ستونه')
m = await mem(p); ok(Object.keys(m).length === 2 && m['108:2'].box === 1 && m['108:1'].reps === 2, 'پیشرفت دو آیه ذخیره شد')
const log = await p.evaluate(() => JSON.parse(localStorage.getItem('qn.memlog')))
ok(Object.values(log)[0].learned === 2, 'گزارش روزانه: دو آیهٔ تازه')
await p.click('[data-act=listen-all]'); await p.waitForTimeout(600)
const pl = await p.evaluate(async () => { const { player } = await import('/js/player/player.js'); return { s: player.current?.surah, a: player.current?.ayah } })
ok(pl.s === 108 && (pl.a === 1 || pl.a === 0), 'شنیدن پشت‌سرهم: پخش از ابتدای سورهٔ ۱۰۸ (بسم‌الله یا آیهٔ ۱)')
ok(await p.locator('[data-act=another]').count() === 1, 'گزینهٔ یک دور دیگر (آیهٔ ۳ باقی است)')
await p.click('[data-act=back]'); await p.waitForSelector('.mem-tiles')
ok(/۲ آیهٔ تازه از ۲/.test(await p.locator('[data-role=today]').innerText()), 'امروز: ۲ از ۲')
ok(await p.locator('[data-act=start]').isDisabled(), 'سهمیهٔ امروز تمام: شروع غیرفعال (هنوز مرور سررسید نشده)')

// مرور: سررسید را به گذشته ببریم
await p.evaluate(() => { const m = JSON.parse(localStorage.getItem('qn.mem')); for (const k in m) m[k].due = Date.now() - 1000; localStorage.setItem('qn.mem', JSON.stringify(m)) })
await p.reload(); await p.waitForSelector('.mem-tiles')
ok(/۲ آیه آمادهٔ مرور/.test(await p.locator('.mem-hero').innerText()) && (await p.locator('[data-stat=review] b').innerText()) === '۲', 'دو آیه آمادهٔ مرور')
await p.click('[data-act=review-only]'); await p.waitForSelector('[data-role=card][data-kind=review] [data-act=reveal]')
ok(await p.locator('[data-act=to-recall]').count() === 0 && await p.locator('[data-act=reveal]').count() === 1, 'مرور: مستقیم مرحلهٔ یادآوری')
await p.click('[data-act=reveal]'); await p.click('[data-rate=good]'); await p.click('[data-act=reveal]'); await p.click('[data-rate=good]')
await p.waitForSelector('[data-role=summary]')
m = await mem(p); ok(m['108:2'].box === 2 && m['108:2'].due > Date.now(), 'مرور موفق: جعبه بالا رفت و سررسید به آینده')
await p.click('[data-act=back]'); await p.waitForSelector('.mem-tiles')
ok((await p.locator('[data-stat=review] b').innerText()) === '۰', 'پس از مرور: هیچ آیه‌ای معوق نیست')

// خروج وسط جلسه
await p.evaluate(() => { const m = JSON.parse(localStorage.getItem('qn.mem')); m['108:1'].due = 1; localStorage.setItem('qn.mem', JSON.stringify(m)) })
await p.reload(); await p.waitForSelector('.mem-tiles'); await p.click('[data-act=review-only]'); await p.waitForSelector('[data-role=card]')
await p.click('[data-act=quit]'); await p.waitForSelector('[data-role=summary]')
ok(true, 'خروج بدون پاسخ بدون پرسش، خلاصه نشان داده می‌شود')

// گنجینه: وضعیت از موتور
await p.goto(U + '/quran/108'); await p.waitForSelector('.ayah')

// پشتیبان
await p.goto(U + '/settings'); await p.waitForSelector('[data-act=export]')
ok(await p.locator('[data-part=memory]').isChecked(), 'گزینهٔ پیشرفت حفظ در خروجی')
const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-act=export]')])
const txt = await (await import('node:fs/promises')).readFile(await dl.path(), 'utf8'); const j = JSON.parse(txt)
ok(j.includes.includes('memory') && Object.keys(j.memory.cards).length === 2 && j.memory.plan.items.length === 1, 'فایل پشتیبان شامل حفظ')
await p.click('[data-act=clear-memory]'); await p.click('[data-confirm="1"]')
await p.waitForTimeout(400)
ok(Object.keys(await mem(p)).length === 0 && !(await p.evaluate(() => localStorage.getItem('qn.memplan'))), 'پاک‌کردن پیشرفت حفظ')
await p.setInputFiles('[data-role=import]', { name: 'b.json', mimeType: 'application/json', buffer: Buffer.from(txt) })
await p.waitForSelector('[data-role=summary]'); ok(/پیشرفت حفظ: ۲ آیه/.test(await p.locator('[data-role=summary]').innerText()), 'ورودی: خلاصهٔ پیشرفت حفظ')
await p.click('[data-act=apply-import]'); await p.waitForTimeout(500)
ok(Object.keys(await mem(p)).length === 2, 'ورودی: پیشرفت بازیابی شد')
ok(errs.length === 0, 'بدون خطای کنسول' + (errs.length ? ': ' + errs.join(' | ') : ''))
await b.close(); console.log(`\n${pass} ✅  ${fail} ❌`); process.exit(fail ? 1 : 0)
