import { createRequire } from 'node:module'
const { chromium } = createRequire('/home/claude/.npm-global/lib/node_modules/')('playwright')
import { installMock } from './mock-api.mjs'
const U = 'http://localhost:4173'
let pass = 0, fail = 0
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? '✅ ' : '❌ ') + m) }
const b = await chromium.launch()
const ctx = await b.newContext({ viewport: { width: 390, height: 800 }, locale: 'fa-IR', colorScheme: 'light' })
const m = await installMock(ctx); const p = await ctx.newPage(); const errs = []
p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (c) => c.type() === 'error' && !/Failed to load resource/.test(c.text()) && errs.push(c.text()))
const cards = () => p.locator('.tcard')
const fav = (s, n) => p.evaluate(async ([s, n]) => { const f = await import('/js/state/favorites.js'); await f.loadFavs(); await f.toggleAyahFav(s, n) }, [s, n])

// خالی
await p.goto(U + '/treasury'); await p.waitForSelector('.treasury-head')
ok(await p.locator('.stub h2').innerText() === 'گنجینهٔ شما خالی است', 'حالت خالی گنجینه')

// ذخیره از خواننده
await p.goto(U + '/quran/2?ayah=255'); await p.waitForSelector('#a-255.is-selected')
await p.click('.ayah-bar [aria-label="ذخیره"]'); await p.waitForSelector('#a-255.is-fav')
await fav(1, 3); await p.waitForTimeout(50); await fav(94, 5)
await p.click('.nav-item[data-nav=treasury]'); await p.waitForSelector('.tcard')
ok(await cards().count() === 3, 'سه آیه در گنجینه')
await p.waitForFunction(() => [...document.querySelectorAll('.tcard .ayah__ar')].every((e) => e.textContent.includes('آیه')), null, { timeout: 8000 })
ok((await cards().first().innerText()).includes('۵') && (await cards().first().locator('.ayah__ar').innerText()).includes('آیه 5 از 94'), 'جدیدترین اول؛ متن عربی از کش/API بارگذاری شد')
ok(await cards().first().locator('.tcard__body').isHidden() === false && await cards().first().locator('.ayah__tr').isHidden(), 'کارت به‌صورت پیش‌فرض جمع است: ترجمه پنهان، آیه تک‌خطی')
await cards().first().locator('.tcard__toggle').click()
ok(await cards().first().locator('.ayah__tr').isVisible() && (await cards().first().locator('.ayah__tr').innerText()).includes('ترجمه 94:5'), 'بازشدن کارت: ترجمه نمایش داده شد')
ok((await cards().first().locator('.ayah__tr').innerText()).includes('که') && !(await cards().first().locator('.ayah__tr').innerText()).includes('ك'), 'ترجمه با حروف فارسی (ک) نمایش داده می‌شود')
ok(await cards().first().locator('.tcard__toggle').getAttribute('aria-expanded') === 'true', 'aria-expanded هنگام بازشدن true است')
await cards().first().locator('.tcard__toggle').click()
ok(await cards().first().locator('.ayah__tr').isHidden(), 'جمع‌شدن دوباره کارت')
ok(await cards().first().locator('button[aria-label^="یادداشت"] svg[data-icon=pencil]').count() === 1 || await cards().first().locator('svg[data-icon=pencil]').count() === 1, 'آیکون یادداشت pencil است')
ok(await cards().first().locator('.status').innerText() === 'تازه', 'وضعیت حفظ (placeholder): تازه')
ok(await cards().first().locator('button[disabled]').count() === 1, 'دکمهٔ «ساخت ویدیو» غیرفعال')

// یادداشت
await cards().nth(1).locator('button:has-text("یادداشت")').click()
await p.fill('.sheet textarea', 'برای روزهای سخت'); await p.click('.sheet .btn:has-text("ذخیره")')
await p.waitForSelector('.tcard__note'); ok((await p.locator('.tcard__note').innerText()).includes('برای روزهای سخت'), 'یادداشت ذخیره و نمایش داده شد')

// دسته‌ها
await cards().nth(0).locator('button:has-text("دسته")').click()
await p.click('.sheet .chip:has-text("صبر")'); await p.fill('.sheet input[type=text]', 'دعا'); await p.click('.sheet .btn:has-text("افزودن")')
await p.waitForFunction(() => document.querySelectorAll('.sheet .chip.active').length === 2).catch(() => {})
ok(await p.locator('.sheet .chip.active').count() === 2, 'دو دسته (پیش‌فرض + سفارشی) به آیه اضافه شد')
await p.keyboard.press('Escape')
await p.waitForFunction(() => document.querySelectorAll('.tcard .tag').length >= 2).catch(() => {})
ok((await cards().first().locator('.tag').allInnerTexts()).join() === 'صبر,دعا', 'برچسب دسته‌ها روی کارت')
await p.click('.filterrow .chip:has-text("صبر")'); ok(await cards().count() === 1, 'فیلتر دسته: صبر')
await p.click('.filterrow .chip:has-text("بدون دسته")'); ok(await cards().count() === 2, 'فیلتر: بدون دسته')
await p.click('.filterrow .chip:has-text("همه")')

// مرتب‌سازی
await p.selectOption('.sortbox select', 'surah')
ok((await cards().allInnerTexts()).map((t) => t.match(/آیه (\S+)/)?.[1]).join() === '۳,۲۵۵,۵', 'مرتب‌سازی بر اساس سوره (۱،۲،۹۴)')
await p.selectOption('.sortbox select', 'cat')
ok((await cards().first().innerText()).includes('۵'), 'مرتب‌سازی بر اساس دسته: آیهٔ دسته‌دار اول (آیهٔ ۵ سورهٔ ۹۴)')
await p.selectOption('.sortbox select', 'time')

// پخش: فقط همان یک آیه
await p.evaluate(async () => { const { player } = await import('/js/player/player.js'); window.__ev = []; for (const e of ['play','pause','ended','playing','seeked','emptied','loadstart']) player.audio.addEventListener(e, () => window.__ev.push(e + '@' + Math.round(performance.now()))) })
await cards().first().locator('button[data-act=play]').click()
await p.waitForFunction(() => document.querySelector('.mini-player') && !document.querySelector('.mini-player').hidden && /الشرح/.test(document.querySelector('.mini-player strong')?.textContent || ''), null, { timeout: 8000 }) // مینی‌پلیر از قبل (آیهٔ آمادهٔ خواننده) دیده می‌شود؛ منتظر تغییر عنوان
ok((await p.locator('.mini-player__info strong').innerText()).includes('آیه ۵'), 'پخش صوت از داخل گنجینه با پلیر موجود')
ok(await cards().first().evaluate((e) => e.classList.contains('open') && e.classList.contains('is-playing')), 'کارتِ در حال پخش باز و هایلایت می‌شود (همان یک آیه نمایش داده می‌شود)')
await p.waitForFunction(() => window.__ev.some((e) => e.startsWith('ended')), null, { timeout: 8000 })
const after = await p.evaluate(async () => { const { player } = await import('/js/player/player.js'); return { s: player.current.surah, a: player.current.ayah, q: player.queue.length } })
ok(after.s === 94 && after.a === 5 && after.q === 1, 'پخش تک‌آیه: پس از پایان به آیهٔ بعد نمی‌رود ' + JSON.stringify(after))
await p.waitForTimeout(300); const lbl = await cards().first().locator('button[data-act=play]').innerText(); ok(lbl.includes('پخش'), 'دکمهٔ پخش پس از پایان دوباره «پخش» است ' + lbl)
await p.click('[aria-label="بستن پخش‌کننده"]')

// حذف + بازگردانی
await cards().first().locator('button:has-text("حذف")').click(); await p.waitForFunction(() => document.querySelectorAll('.tcard').length === 2).catch(() => {}); ok(await cards().count() === 2, 'حذف با یک لمس')
await p.click('.toast__act'); await p.waitForFunction(() => document.querySelectorAll('.tcard').length === 3); ok(true, 'بازگردانی پس از حذف')
ok((await cards().first().locator('.tag').count()) === 2, 'دسته‌ها پس از بازگردانی حفظ شد')

// ماندگاری
await p.reload(); await p.waitForSelector('.tcard')
ok(await cards().count() === 3 && await p.locator('.tcard__note').count() === 1 && await p.locator('.tag').count() === 2, 'همه‌چیز پس از بارگذاری دوباره ماندگار است (یادداشت، دسته‌ها)')

// سوره‌ها
await p.click('.nav-item[data-nav=quran]'); await p.waitForSelector('.surah'); await p.locator('.surah .heart').nth(35).click()
await p.click('.nav-item[data-nav=treasury]'); await p.click('[role=tab]:has-text("سوره‌ها")')
ok(await p.locator('.surah').count() === 1, 'سوره‌های ذخیره‌شده در تب سوره‌ها')
await p.screenshot({ path: '/tmp/s7-surah.png' })
await p.locator('.surah button[aria-label^="حذف"]').click(); await p.waitForFunction(() => document.querySelectorAll('.surah').length === 0).catch(() => {}); ok(await p.locator('.surah').count() === 0, 'حذف سوره از گنجینه')
await p.click('[role=tab]:has-text("آیات")'); await p.waitForSelector('.tcard')
await p.screenshot({ path: '/tmp/s7-treasury.png' })
ok(errs.length === 0, 'بدون خطای کنسول ' + errs.join('|'))
await b.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
