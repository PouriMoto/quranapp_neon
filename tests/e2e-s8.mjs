// S8: تنظیمات تکمیلی، خروجی/ورودی، قاری/ترجمه، صوت (سرعت/خواب)، همگام‌سازی خواننده، اشتراک. نیازمند: node tests/serve.mjs . 4173
import { createRequire } from 'node:module'
import fs from 'node:fs'
const { chromium } = createRequire('/home/claude/.npm-global/lib/node_modules/')('playwright')
import { installMock } from './mock-api.mjs'
const U = 'http://localhost:4173'
let pass = 0, fail = 0
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? '✅ ' : '❌ ') + m) }
const b = await chromium.launch()
const hold = async (p, sel) => { await p.locator(sel).hover(); await p.mouse.down(); await sleepMs(700); await p.mouse.up() }
const sleepMs = (ms) => new Promise((r) => setTimeout(r, ms))
const poll = async (fn, ms = 8000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn()) return true; await sleepMs(80) } return false }

async function fresh(opts = {}, init) {
  const ctx = await b.newContext({ viewport: { width: 390, height: 800 }, locale: 'fa-IR', colorScheme: 'light', ...opts })
  await installMock(ctx, { mirrorsUp: true })
  if (init) await ctx.addInitScript(init)
  const page = await ctx.newPage(); const errs = []
  page.on('pageerror', (e) => errs.push(e.message)); page.on('console', (c) => c.type() === 'error' && !/Failed to load resource/.test(c.text()) && errs.push(c.text()))
  return { ctx, page, errs }
}
const toastText = (p) => p.locator('.toast.show').innerText().catch(() => '')
const prefs = (p) => p.evaluate(() => JSON.parse(localStorage.getItem('qn.prefs') || '{}'))
const downloadSurah = async (p, n) => {
  await p.goto(U + '/quran/' + n); await p.waitForSelector('.ayah')
  await p.click('.app-header [aria-label="ذخیره برای آفلاین"]'); await p.click('.sheet .btn')
  await p.waitForFunction(() => /ذخیره‌شده/.test(document.querySelector('.sheet .btn')?.textContent || ''), null, { timeout: 10000 })
  await p.keyboard.press('Escape')
}
const audioCount = (p, ed, s) => p.evaluate(async ([ed, s]) => (await import('/js/data/downloads.js')).audioCount(ed, s), [ed, s])
const player = (p) => p.evaluate(async () => { const { player } = await import('/js/player/player.js'); return { playing: player.playing, surah: player.current?.surah, ayah: player.current?.ayah, q: player.queue.length, rate: player.rate } })

// ═══════ ۱) مدیریت داده و دانلودها
{
  const { page: p, errs } = await fresh()
  await downloadSurah(p, 108)
  await p.goto(U + '/quran/1'); await p.waitForSelector('.ayah')   // متن (ناقص یا کامل) سورهٔ ۱ هم در IndexedDB می‌نشیند
  await p.goto(U + '/settings'); await p.waitForSelector('.dl-row[data-s="108"]')
  ok(await p.locator('[data-role=usage]').count() === 1 && (await p.locator('[data-role=usage]').innerText()).length > 10, 'بخش حجم مصرفی (navigator.storage.estimate) نمایش داده می‌شود')
  const row = p.locator('.dl-row[data-s="108"]')
  const txt = await row.innerText()
  ok(txt.includes('الکوثر') && txt.includes('✓') && txt.includes('۳ آیه'), 'فهرست سوره‌های ذخیره‌شده: کوثر با متن کامل و ۳ آیهٔ صوت ' + txt.replace(/\n/g, ' | '))
  ok(await p.locator('.dl-row[data-s="1"]').count() === 1, 'سوره‌ای که فقط خوانده شده هم (متن ذخیره‌شده) در فهرست است')
  await row.locator('[data-act=del-audio]').click(); await p.waitForFunction(() => /صوت: —/.test(document.querySelector('.dl-row[data-s="108"]')?.textContent || ''))
  ok(await audioCount(p, 'ar.abdulbasitmurattal.hafs', 108) === 0 && (await row.innerText()).includes('✓'), 'حذف صوت یک سوره: صوت رفت، متن ماند')
  ok((await toastText(p)).includes('صوت سورهٔ'), 'پیام حذف صوت')
  await p.locator('.toast__act').click(); await p.waitForFunction(() => /۳ آیه/.test(document.querySelector('.dl-row[data-s="108"]')?.textContent || ''))
  ok(await audioCount(p, 'ar.abdulbasitmurattal.hafs', 108) === 3, 'بازگردانی حذف صوت: ۳ آیه برگشت')
  await row.locator('[data-act=del-audio]').click(); await p.waitForFunction(() => /صوت: —/.test(document.querySelector('.dl-row[data-s="108"]')?.textContent || ''))
  await row.locator('[data-act=del-text]').click(); await p.waitForFunction(() => !document.querySelector('.dl-row[data-s="108"]'))
  ok(true, 'حذف متن یک سوره: ردیف (بدون داده) از فهرست رفت')
  // پاک‌سازی کامل بدون confirm، با «بازگردانی»
  await p.locator('[data-act=clear-downloads]').click(); await p.waitForFunction(() => !document.querySelector('.dl-row'))
  ok(await p.locator('.sheet').count() === 0, 'پاک‌سازی: بدون پنجرهٔ تأیید؛ فهرست خالی شد')
  await p.locator('.toast__act').click(); await p.waitForSelector('.dl-row[data-s="1"]')
  ok(true, 'بازگردانی پاک‌سازی: ردیف‌ها برگشتند')
  await p.locator('[data-act=clear-downloads]').click(); await p.waitForFunction(() => !document.querySelector('.dl-row'))
  ok(true, 'پاک‌سازی دوباره (بدون بازگردانی): فهرست خالی')
  ok(errs.length === 0, 'بدون خطای کنسول (داده) ' + errs.join('|'))
}

// ═══════ ۲) قاری و ترجمه + شناسهٔ قدیمی + هشدار
{
  const { page: p, errs } = await fresh({}, () => { if (!localStorage.getItem('qn.prefs')) localStorage.setItem('qn.prefs', JSON.stringify({ reciter: 'ar.abdulbasitmurattal' })) })
  await p.goto(U + '/settings'); await p.waitForSelector('[data-role=rec-list] [data-id]')
  ok((await prefs(p)).reciter === 'ar.abdulbasitmurattal.hafs', 'شناسهٔ قدیمی قاری (بدون .hafs) خودکار به شناسهٔ درست مهاجرت داده شد')
  ok(await p.locator('[data-role=rec-list] [data-id="ar.abdulbasitmurattal.hafs"]').count() === 1, 'ورودی تکراری API یکتا شد')
  ok(await p.locator('[data-role=rec-list] [data-id^="fa."]').count() === 0, 'صوت‌های غیرعربی در فهرست قاری نیست')
  ok((await p.locator('#reciter-warning').innerText()).includes('تغییر قاری، دانلودهای قبلی را بی‌اثر نمی‌کند'), 'هشدار «تغییر قاری، دانلودهای قبلی را بی‌اثر نمی‌کند» نمایش داده می‌شود')
  await downloadSurah(p, 108)
  await p.goto(U + '/settings'); await p.waitForSelector('[data-role=rec-list] [data-id]')
  await p.fill('[data-role=rec-q]', 'العفاسی'); ok(await p.locator('[data-role=rec-list] [data-id]').count() === 2, 'جستجوی قاری با رسم‌الخط عربی: قاری جاری + نتیجه')
  await p.fill('[data-role=rec-q]', 'alafasy'); ok(await p.locator('[data-role=rec-list] [data-id]').count() === 2, 'جستجوی قاری با نام انگلیسی هم کار می‌کند')
  await p.click('[data-role=rec-list] [data-id="ar.alafasy.hafs"]')
  ok((await prefs(p)).reciter === 'ar.alafasy.hafs' && (await toastText(p)).includes('دانلودهای قبلی بی‌اثر نمی‌شوند'), 'تغییر قاری: ذخیره شد و پیام هشدار آمد')
  ok(await audioCount(p, 'ar.abdulbasitmurattal.hafs', 108) === 3, 'دانلودهای قاری قبلی حفظ شد (۳ آیه)')
  await p.waitForSelector('.dl-row[data-s="108"]')
  ok((await p.locator('.dl-row[data-s="108"]').innerText()).includes('عبد الباسط'), 'فهرست دانلود نام عربیِ قاریِ هر صوت را نشان می‌دهد')
  // پخش با قاری جدید از API (۴۰۰ برای شناسهٔ غلط نباید رخ دهد)
  await p.goto(U + '/quran/1?ayah=2'); await p.waitForSelector('#a-2.is-selected'); await p.waitForSelector('.mini-player:not([hidden])'); await p.waitForTimeout(500); await p.click('.mini-player__play')
  ok(await poll(async () => (await player(p)).playing), 'پخش با قاری جدید کار می‌کند')
  ok((await p.locator('.mini-player__info span').innerText()).includes('العفاسی') || (await p.locator('.mini-player__info span').innerText()).includes('العفاسي'), 'زیرعنوان پلیر نام قاری جدید را نشان می‌دهد')
  ok(errs.length === 0, 'بدون خطای کنسول (قاری) ' + errs.join('|'))
}

// ═══════ ۳) صوت: سرعت، پیوسته، دنبال‌کردن، خواب، بازنشانی
{
  const { page: p, errs } = await fresh()
  await p.goto(U + '/settings'); await p.waitForSelector('.setting')
  await p.locator('.seg__b:has-text("۱٫۵×")').click()
  ok((await prefs(p)).rate === 1.5 && (await player(p)).rate === 1.5, 'سرعت از تنظیمات: در prefs و روی پلیر اعمال شد')
  await p.locator('label.check:has-text("پخش پیوسته") input').uncheck(); await p.locator('label.check:has-text("دنبال‌کردن") input').uncheck()
  ok((await prefs(p)).continuous === false && (await prefs(p)).followPlayback === false, 'پخش پیوسته و دنبال‌کردن خاموش شد')
  await p.locator('[data-act=sleep]').click(); await p.locator('.sheet .chip:has-text("پایان آیهٔ جاری")').click()
  ok((await p.locator('[data-act=sleep]').innerText()).includes('پایان آیه'), 'تایمر خواب «پایان آیه» از تنظیمات فعال و نمایش داده شد')
  await p.locator('[data-act=sleep]').click(); await p.locator('.sheet .chip:has-text("خاموش")').click()
  await p.locator('label.check:has-text("پخش پیوسته") input').check()
  // بازنشانی با تأیید
  await p.click('.app-header [aria-label="تم تاریک"]')
  await p.locator('[data-act=reset]').click(); await p.locator('.sheet .btn.secondary:has-text("انصراف")').click()
  ok((await prefs(p)).theme === 'dark' && (await prefs(p)).rate === 1.5, 'بازنشانی: انصراف تنظیمات را عوض نمی‌کند')
  await p.locator('[data-act=reset]').click(); await p.locator('.sheet [data-confirm]').click()
  await p.waitForFunction(() => JSON.parse(localStorage.getItem('qn.prefs')).theme === 'system')
  const pr = await prefs(p)
  ok(pr.rate === 1 && pr.continuous === true && pr.followPlayback === true && pr.reciter === 'ar.abdulbasitmurattal.hafs' && (await player(p)).rate === 1, 'بازنشانی همهٔ تنظیمات: پیش‌فرض‌ها (سرعت روی پلیر هم)')
  ok(errs.length === 0, 'بدون خطای کنسول (صوت) ' + errs.join('|'))
}

// ═══════ ۴) خواب و سرعت در مینی‌پلیر + لینک به آیهٔ در حال پخش
{
  const { page: p, errs } = await fresh()
  await p.goto(U + '/quran/1'); await p.waitForSelector('.ayah'); await p.waitForSelector('.mini-player:not([hidden])'); await p.waitForTimeout(500); await p.click('.mini-player__play')
  await p.waitForSelector('.mini-player:not([hidden])')
  await hold(p, '.mini-chip[aria-label^="تایمر"]'); await p.waitForSelector('.sheet .chip')
  ok((await p.locator('.sheet .chip').allInnerTexts()).join('|').includes('۱۵ دقیقه') && (await p.locator('.sheet .chip').allInnerTexts()).join('|').includes('پایان سوره'), 'برگهٔ خواب: پیش‌تنظیم‌های زمانی + پایان آیه/سوره')
  await p.locator('.sheet .chip:has-text("۱۵ دقیقه")').click()
  ok(/[۰-۹]+:[۰-۹]{2}/.test(await p.locator('.mini-chip[aria-label^="تایمر"]').innerText()), 'شمارندهٔ معکوس تایمر روی دکمه نمایش داده می‌شود')
  await hold(p, '.mini-chip[aria-label^="تایمر"]'); await p.locator('.sheet .chip:has-text("پایان آیهٔ جاری")').click()
  ok(await poll(async () => { const s = await player(p); return !s.playing }, 5000), 'خواب «پایان آیه»: پخش پس از پایان آیه متوقف شد')
  const st = await player(p)
  ok(st.surah === 1 && st.ayah < 7, 'و به آیه‌های بعد نرفت (آیهٔ ' + st.ayah + ')')
  ok(await p.evaluate(async () => (await import('/js/player/sleep.js')).sleep.mode === null), 'تایمر پس از اجرا پاک شد')
  // لینک مینی‌پلیر → آیهٔ در حال پخش
  await p.click('.nav-item[data-nav=settings]'); await p.waitForSelector('.setting')
  await p.locator('.mini-player__info').click(); await p.waitForSelector('.ayah')
  ok(new URL(p.url()).pathname === '/quran/1' && /ayah=\d/.test(p.url()), 'لمس عنوان پلیر → رفتن به همان آیه در صفحهٔ قرآن ' + p.url())
  ok(errs.length === 0, 'بدون خطای کنسول (مینی‌پلیر) ' + errs.join('|'))
}

// ═══════ ۵) همگام‌سازی اسکرول با پخش
for (const follow of [true, false]) {
  const { page: p, errs } = await fresh({ viewport: { width: 390, height: 640 } }, follow ? null : () => localStorage.setItem('qn.prefs', JSON.stringify({ followPlayback: false })))
  await p.goto(U + '/quran/2?ayah=30'); await p.waitForSelector('#a-30.is-selected'); await p.waitForFunction(() => document.querySelectorAll('.ayah').length === 286, null, { timeout: 10000 })
  await p.waitForSelector('.mini-player:not([hidden])'); await p.waitForTimeout(500); await p.click('.mini-player__play')
  await poll(async () => (await player(p)).playing)
  await p.evaluate(() => scrollTo(0, 0)); await sleepMs(200)
  const inView = () => p.evaluate(() => { const r = document.querySelector('.ayah.is-playing')?.getBoundingClientRect(); return !!r && r.top >= 0 && r.bottom <= innerHeight })
  const got = await poll(inView, 6000)
  if (follow) { ok(got && (await p.evaluate(() => scrollY)) > 100, 'دنبال‌کردن روشن: صفحه همراه آیهٔ در حال پخش پایین می‌آید') ; ok(await p.locator('.ayah.is-playing[aria-current=true]').count() === 1, 'آیهٔ در حال پخش aria-current دارد') }
  else { await sleepMs(1500); ok(!(await inView()) && (await p.evaluate(() => scrollY)) < 50, 'دنبال‌کردن خاموش: صفحه جابه‌جا نمی‌شود') }
  ok(errs.length === 0, `بدون خطای کنسول (همگام‌سازی ${follow ? 'روشن' : 'خاموش'}) ` + errs.join('|'))
}

// ═══════ ۶) لینک شنیدن (?play=1) و پخش تک‌آیه
{
  const { page: p, errs } = await fresh()
  await p.goto(U + '/quran/2?ayah=7&play=1'); await p.waitForSelector('.listen-invite:not([hidden])')
  ok((await p.locator('.listen-invite').innerText()).includes('۷') && await p.locator('#a-7.is-selected').count() === 1, 'لینک شنیدن: آیه انتخاب شد و دعوت به پخش نمایش داده شد')
  ok((await player(p)).playing === false, 'پخش خودکار انجام نمی‌شود (نیاز به لمس کاربر)')
  await p.locator('.listen-invite .btn').click()
  ok(await poll(async () => { const s = await player(p); return s.playing && s.ayah === 7 && s.q === 1 }), 'لمس «پخش»: فقط همان آیهٔ ۷ پخش می‌شود')
  ok(await p.locator('.listen-invite').isHidden(), 'پس از پخش، دعوت پنهان می‌شود')
  await sleepMs(1500); ok((await player(p)).ayah === 7 && !(await player(p)).playing, 'بعد از پایان به آیهٔ بعد نمی‌رود')
  ok(errs.length === 0, 'بدون خطای کنسول (لینک شنیدن) ' + errs.join('|'))
}

// ═══════ ۷) خروجی / ورودی JSON
{
  const { page: p, errs } = await fresh({ acceptDownloads: true })
  await p.goto(U + '/treasury'); await p.waitForSelector('.treasury-head')
  await p.evaluate(async () => {
    const f = await import('/js/state/favorites.js'), c = await import('/js/state/categories.js'), pr = await import('/js/state/prefs.js')
    await f.loadFavs(); await f.toggleAyahFav(2, 255); await f.toggleAyahFav(94, 5); await f.toggleSurahFav(36)
    const cat = c.addCat('دعا'); await f.updateAyah(2, 255, { tags: ['hope', cat.id], note: 'برای روزهای سخت' }); pr.setPrefs({ theme: 'dark', rate: 1.25 })
  })
  await p.goto(U + '/settings'); await p.waitForSelector('[data-act=export]')
  const exp = async () => { const [dl] = await Promise.all([p.waitForEvent('download'), p.click('[data-act=export]')]); return { name: dl.suggestedFilename(), json: JSON.parse(fs.readFileSync(await dl.path(), 'utf8')) } }
  const full = await exp()
  ok(/^quranhub-neon-backup-\d{4}-\d{2}-\d{2}\.json$/.test(full.name), 'نام فایل خروجی ' + full.name)
  ok(full.json.app === 'quranhub-neon' && full.json.treasury.ayahs.length === 2 && full.json.treasury.surahs.length === 1 && full.json.categories.custom.length === 1 && full.json.prefs.theme === 'dark', 'خروجی کامل: گنجینه، دسته‌ها، تنظیمات')
  ok(full.json.treasury.ayahs.find((a) => a.n === 255).note === 'برای روزهای سخت', 'یادداشت‌ها در خروجی هست')
  await p.locator('[data-part=notes]').uncheck(); await p.locator('[data-part=prefs]').uncheck()
  const part = await exp()
  ok(!JSON.stringify(part.json).includes('برای روزهای سخت') && !part.json.prefs && part.json.categories, 'خروجی انتخابی: بدون یادداشت و تنظیمات')
  await p.locator('[data-part=treasury]').uncheck(); ok(await p.locator('[data-part=notes]').isDisabled(), 'بدون گنجینه، گزینهٔ یادداشت‌ها غیرفعال می‌شود'); await p.locator('[data-part=treasury]').check()
  fs.writeFileSync('/tmp/qn-full.json', JSON.stringify(full.json))
  // ورودی نامعتبر
  const before = await p.evaluate(async () => (await import('/js/state/favorites.js')).allFavs().length)
  await p.setInputFiles('[data-role=import]', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('{"hello":1}') })
  ok((await toastText(p)).includes('ورود ناموفق') && await p.locator('.sheet').count() === 0, 'فایل نامعتبر: پیام خطا و بدون تغییر')
  await p.setInputFiles('[data-role=import]', { name: 'x.json', mimeType: 'application/json', buffer: Buffer.from('not json') })
  ok((await toastText(p)).includes('JSON معتبر نیست'), 'JSON خراب: پیام خطا')
  // پاک‌کردن و ورود با ادغام
  await p.evaluate(async () => { const f = await import('/js/state/favorites.js'); await f.clearFavs(); localStorage.removeItem('qn.cats'); localStorage.setItem('qn.prefs', '{}') })
  await p.reload(); await p.waitForSelector('[data-role=import]', { state: 'attached' })
  await p.setInputFiles('[data-role=import]', '/tmp/qn-full.json'); await p.waitForSelector('[data-role=summary]')
  ok((await p.locator('[data-role=summary]').innerText()).includes('۲ آیه') && (await p.locator('[data-role=summary]').innerText()).includes('تنظیمات'), 'پیش‌نمایش ورود: شمارش‌ها')
  await p.click('[data-act=apply-import]'); await p.waitForFunction(() => !document.querySelector('.sheet'))
  const st = await p.evaluate(async () => { const f = await import('/js/state/favorites.js'); return { ayahs: f.allFavs().filter((x) => x.type === 'a').length, surahs: f.allFavs().filter((x) => x.type === 's').length, note: f.getAyahRec(2, 255)?.note, tags: f.getAyahRec(2, 255)?.tags.length, cats: JSON.parse(localStorage.getItem('qn.cats') || '[]').length, theme: JSON.parse(localStorage.getItem('qn.prefs')).theme } })
  ok(st.ayahs === 2 && st.surahs === 1 && st.note === 'برای روزهای سخت' && st.tags === 2 && st.cats === 1 && st.theme === 'dark', 'ورود (ادغام): گنجینه، یادداشت، دسته‌ها و تنظیمات برگشت ' + JSON.stringify(st))
  ok(await p.evaluate(() => document.documentElement.dataset.theme) === 'dark', 'تنظیمات واردشده بلافاصله اعمال شد (تم تاریک)')
  // ورود دوباره (ادغام) تکرار نمی‌سازد
  await p.setInputFiles('[data-role=import]', '/tmp/qn-full.json'); await p.waitForSelector('[data-role=summary]'); await p.click('[data-act=apply-import]'); await p.waitForFunction(() => !document.querySelector('.sheet'))
  ok(await p.evaluate(async () => (await import('/js/state/favorites.js')).allFavs().length) === 3 && await p.evaluate(() => JSON.parse(localStorage.getItem('qn.cats')).length) === 1, 'ورود دوباره: بدون تکرار آیه/دسته')
  // فایل مخرب: شناسهٔ ترجمه با کاراکتر مسیر نباید ذخیره شود
  const evil = { app: 'quranhub-neon', format: 1, prefs: { translation: '../../x?y=1', reciter: 'ok.id', theme: 'light' } }
  await p.setInputFiles('[data-role=import]', { name: 'e.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify(evil)) }); await p.waitForSelector('[data-role=summary]'); await p.click('[data-act=apply-import]'); await p.waitForFunction(() => !document.querySelector('.sheet'))
  const pr = await prefs(p)
  ok(pr.translation !== '../../x?y=1' && pr.reciter === 'ok.id' && pr.theme === 'light', 'فایل مخرب: شناسهٔ ترجمهٔ نامعتبر پذیرفته نشد، مقادیر معتبر اعمال شد')
  // جایگزینی
  await p.setInputFiles('[data-role=import]', { name: 'r.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ app: 'quranhub-neon', format: 1, treasury: { ayahs: [{ s: 1, n: 1 }], surahs: [] } })) })
  await p.waitForSelector('[data-role=summary]'); await p.click('[data-mode=replace]'); await p.click('[data-act=apply-import]'); await p.waitForFunction(() => !document.querySelector('.sheet'))
  ok(await p.evaluate(async () => { const f = await import('/js/state/favorites.js'); return f.allFavs().length === 1 && f.isAyahFav(1, 1) }), 'ورود (جایگزینی): گنجینهٔ قبلی با محتوای فایل عوض شد')
  ok(errs.length === 0, 'بدون خطای کنسول (JSON) ' + errs.join('|'))
}

// ═══════ ۸) حذف همهٔ داده‌ها
{
  const { page: p, errs } = await fresh()
  await downloadSurah(p, 108)
  await p.evaluate(async () => { const f = await import('/js/state/favorites.js'); await f.loadFavs(); await f.toggleSurahFav(36) })
  await p.goto(U + '/settings'); await p.waitForSelector('[data-act=wipe]')
  await p.click('[data-act=wipe]'); await p.locator('.sheet .btn.secondary:has-text("انصراف")').click()
  ok(await p.evaluate(async () => (await import('/js/state/favorites.js')).allFavs().length) === 1, 'حذف همه: انصراف چیزی را پاک نمی‌کند')
  await p.click('[data-act=wipe]'); await Promise.all([p.waitForNavigation({ timeout: 8000 }), p.locator('.sheet [data-confirm]').click()])
  await p.waitForSelector('.setting')
  const left = await p.evaluate(async () => { const idb = await import('/js/lib/idb.js'); return { fav: (await idb.keys('fav')).length, audio: (await idb.keys('audio')).length, text: (await idb.keys('text')).length } })
  ok(left.fav === 0 && left.audio === 0 && left.text <= 2, 'حذف همهٔ داده‌ها: گنجینه و دانلودها پاک شد ' + JSON.stringify(left) + ' (متن ممکن است پس از بارگذاری مجدد صفحه دوباره کش شود)')
  ok(errs.length === 0, 'بدون خطای کنسول (حذف همه) ' + errs.join('|'))
}
await b.close(); console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
