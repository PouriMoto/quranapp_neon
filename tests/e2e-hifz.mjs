// S15: محو تدریجی، آیهٔ قبلی، افزودن به حفظ از خواننده/گنجینه. نیازمند: node tests/serve.mjs . 4173
import { createRequire } from 'node:module'
const { chromium } = createRequire('/home/claude/.npm-global/lib/node_modules/')('playwright')
import { installMock } from './mock-api.mjs'
const U = 'http://localhost:4173'
let pass = 0, fail = 0
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? '✅ ' : '❌ ') + m) }
const b = await chromium.launch()
const ctx = await b.newContext({ viewport: { width: 390, height: 800 }, locale: 'fa-IR' })
await installMock(ctx); const p = await ctx.newPage(); const errs = []
p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (c) => c.type() === 'error' && !/Failed to load resource/.test(c.text()) && errs.push(c.text()))
const plan = () => p.evaluate(() => JSON.parse(localStorage.getItem('qn.memplan') || 'null'))

// خواننده: افزودن آیه
await p.goto(U + '/quran/108?ayah=2'); await p.waitForSelector('#a-2.is-selected')
const memBtn = p.locator('.ayah-bar [aria-label="حفظ"]')
ok(await memBtn.count() === 1, 'نوار آیه: دکمهٔ «حفظ»')
await memBtn.click(); await p.waitForSelector('.ayah-bar [aria-label="در حفظ"]')
let pl = await plan()
ok(pl?.items?.some((i) => i.s === 108 && i.from <= 2 && i.to >= 2), 'آیه به مسیر حفظ افزوده و ذخیره شد')
ok(await p.locator('.toast').count() >= 1, 'اعلان با نتیجه')
await p.click('.ayah-bar__nav[aria-label="آیهٔ بعدی"]'); await p.waitForSelector('#a-3.is-selected')
ok(await p.locator('.ayah-bar [aria-label="حفظ"]').count() === 1, 'آیهٔ دیگر هنوز در مسیر نیست')
await p.click('.ayah-bar [aria-label="حفظ"]'); await p.waitForSelector('.ayah-bar [aria-label="در حفظ"]')
pl = await plan(); ok(pl.items.filter((i) => i.s === 108).length === 1 && pl.items[0].from === 2 && pl.items[0].to === 3, 'آیه‌های مجاور ادغام شدند (۲–۳)')
// عرض ۳۹۰: نوار بیرون نمی‌زند
const ov = await p.evaluate(() => { const r = document.querySelector('.ayah-bar').getBoundingClientRect(); return [r.left >= 0, r.right <= innerWidth + 1, document.documentElement.scrollWidth <= innerWidth] })
ok(ov.every(Boolean), 'نوار آیه (۵ دکمه) در ۳۹۰px سرریز نمی‌کند')

// گنجینه
await p.evaluate(async () => { const f = await import('/js/state/favorites.js'); await f.loadFavs(); await f.toggleAyahFav(1, 3); await f.toggleAyahFav(108, 3); await f.toggleAyahFav(112, 1) })
await p.goto(U + '/treasury'); await p.waitForSelector('.tcard')
const cardOf = (k) => p.locator(`.tcard[data-key="${k}"]`)
const anyMem = p.locator('.tcard [data-act=mem]')
ok(await anyMem.count() >= 2, 'گنجینه: دکمهٔ حفظ برای آیه‌ها')
await p.locator('.tcard [data-act=mem]:not(.on)').first().click()
await p.waitForTimeout(150)
ok((await plan()).items.length >= 1 && (await p.locator('.tcard [data-act=mem].on').count()) >= 1, 'گنجینه: افزودن آیه و حالت «در مسیر»')
const sbtn = p.locator('[data-act=mem-surah]')
if (await sbtn.count()) {
  const before = (await plan()).items.length
  await sbtn.first().click(); await p.waitForTimeout(150)
  ok(await sbtn.first().isDisabled(), 'گنجینه: افزودن کل سوره → دکمه غیرفعال')
  const pl2 = await plan(); ok(pl2.items.some((i) => i.from === 1), 'کل سوره (از آیهٔ ۱) در مسیر')
} else ok(true, 'کارت سوره در این داده نیست (رد شد)')

// جلسهٔ حفظ: آیهٔ قبلی + محو
await p.evaluate(() => { localStorage.setItem('qn.memplan', JSON.stringify({ items: [{ s: 108, from: 2, to: 3 }], newPerDay: 5, listen: 1, autoPlay: false, cue: true, fade: true, prev: true })); localStorage.removeItem('qn.mem') })
await p.goto(U + '/memorize'); await p.waitForSelector('[data-act=start]:not([disabled])')
await p.click('[data-act=start]'); await p.waitForSelector('[data-act=to-recall]')
await p.click('[data-act=to-recall]'); await p.waitForSelector('[data-act=easier]')
ok(await p.locator('[data-role=fade]').count() === 0, 'آیهٔ تازه: شروع از سخت‌ترین (بدون متن)')
for (let i = 0; i < 3; i++) await p.click('[data-act=easier]')
await p.waitForSelector('[data-role=fade]')
const lv = await p.locator('[data-role=fade]').getAttribute('data-level')
ok(lv === 'light', 'سه بار آسان‌تر → light')
const hidden = () => p.locator('[data-role=fade] .fw--hidden')
const h0 = await hidden().count(); ok(h0 >= 1, 'حداقل یک کلمه محو')
const shownTxt = await p.locator('[data-role=fade]').innerText()
await hidden().first().click()
ok(await hidden().count() === h0 - 1 && (await p.locator('[data-role=fade]').innerText()).length > shownTxt.length, 'لمس کلمهٔ محو آن را آشکار می‌کند')
await p.click('[data-act=harder]'); ok(await p.locator('[data-role=fade]').getAttribute('data-level') === 'half', 'سخت‌تر: half')
await p.click('[data-act=easier]')
ok(await p.locator('[data-role=fade]').getAttribute('data-level') === 'light' && await p.locator('[data-act=easier]').isDisabled(), 'آسان‌تر تا light؛ دکمه غیرفعال')
ok(await p.locator('[data-role=prev]').count() === 1, 'نشانهٔ آیهٔ قبلی در یادآوری (prev روشن)')
ok(!/null/.test(await p.locator('.mem').innerText()), 'متن «null» در کارت دیده نمی‌شود')
await p.screenshot({ path: '/tmp/claude-0/-home-claude/ce7c1119-e7a2-5387-9029-29aea2ce953f/scratchpad/recall.png' })

// خاموش‌کردن fade → بدون محو، با دکمهٔ راهنما
await p.evaluate(() => { const pl = JSON.parse(localStorage.getItem('qn.memplan')); pl.fade = false; pl.prev = false; localStorage.setItem('qn.memplan', JSON.stringify(pl)) })
await p.goto(U + '/memorize'); await p.waitForSelector('[data-act=start]:not([disabled])')
await p.click('[data-act=start]'); await p.waitForSelector('[data-act=to-recall]'); await p.click('[data-act=to-recall]'); await p.waitForSelector('[data-act=reveal]')
ok(await p.locator('[data-role=fade]').count() === 0 && await p.locator('[data-role=prev]').count() === 0, 'fade/prev خاموش: محو و آیهٔ قبلی نیست')
ok(errs.length === 0, 'بدون خطای کنسول: ' + errs.join('|'))
console.log(`\n${pass} ✅  ${fail} ❌`); await b.close(); process.exit(fail ? 1 : 0)
