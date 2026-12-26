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
// ——— چند API: سرور اصلی خاموش، جایگزین روشن
{
  const c3 = await b.newContext({ viewport: { width: 390, height: 800 }, locale: 'fa-IR', serviceWorkers: 'block' }); const m3 = await installMock(c3, { quranhubDown: true })
  const q = await c3.newPage(); await q.goto(U + '/quran/108'); await q.waitForSelector('.ayah', { timeout: 30000 })
  ok(m3.opts.hits.alquran > 0 && !m3.opts.hits.quranhub, 'سرور اول (QuranHub) خاموش: متن سوره از Al Quran Cloud آمد')
  const c5 = await b.newContext({ viewport: { width: 390, height: 800 }, locale: 'fa-IR', serviceWorkers: 'block' }); const m5 = await installMock(c5)
  { const q5 = await c5.newPage(); await q5.goto(U + '/quran/108'); await q5.waitForSelector('.ayah'); ok(m5.opts.hits.quranhub > 0 && !m5.opts.hits.alquran, 'ترتیب: QuranHub اول است و Al Quran Cloud لازم نشد') } await c5.close()
  ok(await q.locator('.ayah').count() === 3, 'سورهٔ ۱۰۸ با ۳ آیه نمایش داده شد')
  await q.waitForFunction(() => /سرور جایگزین/.test(document.querySelector('.toast')?.textContent || ''), null, { timeout: 5000 }).then(() => ok(true, 'toast «سرور جایگزین… کمی صبر کنید»')).catch(() => ok(false, 'toast سرور جایگزین دیده نشد'))
  await c3.close()
}
// ——— چند منبع صوت: لینک API خراب، آینه سالم
{
  const c4 = await b.newContext({ viewport: { width: 390, height: 800 }, locale: 'fa-IR', serviceWorkers: 'block' }); const m4 = await installMock(c4, { mirrorsUp: true })
  await c4.route('https://cdn.mock/**', (r) => r.abort('connectionrefused'))
  const q = await c4.newPage(); await q.goto(U + '/quran/108?ayah=2'); await q.waitForSelector('#a-2.is-selected')
  await q.evaluate(async () => { const { playAyah } = await import('/js/player/quran-audio.js'); await playAyah(108, 2) })
  let src = ''; for (let i = 0; i < 40 && !/everyayah/.test(src); i++) { await q.waitForTimeout(250); src = await q.evaluate(async () => (await import('/js/player/player.js')).player.audio.src) }
  ok(/everyayah\.com\/data\/Abdul_Basit_Murattal_192kbps\/108002\.mp3$/.test(src), 'لینک API خراب: پخش به منبع جایگزین رفت (' + src.split('/').slice(-3).join('/') + ')')
  ok(await q.evaluate(async () => { const { player } = await import('/js/player/player.js'); return !player.error }), 'پلیر در حالت خطا نیست')
  await c4.close()
}
// ——— لینک API خراب: آینه بی‌معطلی پخش می‌شود و دانلود (حتی حمد) کامل می‌شود
{
  const c7 = await b.newContext({ viewport: { width: 390, height: 800 }, locale: 'fa-IR', serviceWorkers: 'block' }); await installMock(c7, { mirrorsUp: true })
  let apiAudio = 0
  await c7.route('https://cdn.mock/**', (r) => { apiAudio++; return r.abort('connectionrefused') })
  const q = await c7.newPage(); await q.goto(U + '/quran/1'); await q.waitForSelector('.ayah')
  const got = await q.evaluate(async () => {
    const d = await import('/js/data/downloads.js'); d.startDownload(1)
    for (let i = 0; i < 80 && d.jobOf(1)?.status === 'running'; i++) await new Promise((r) => setTimeout(r, 250))
    return { status: d.jobOf(1)?.status, n: (await d.surahStatus(1)).audio }
  })
  ok(got.status === 'done' && got.n === 7 && apiAudio === 0, 'حمد: دانلود کامل از آینه ' + JSON.stringify(got))
  await q.evaluate(async () => { const { playSingle } = await import('/js/player/quran-audio.js'); await playSingle(1, 7) })
  await q.waitForTimeout(600)
  const src = await q.evaluate(async () => (await import('/js/player/player.js')).player.audio.src)
  ok(src.startsWith('blob:') && apiAudio === 0, 'حمد: آیهٔ ۷ از دانلود پخش شد')
  await q.evaluate(async () => { const { playSingle } = await import('/js/player/quran-audio.js'); await playSingle(108, 2) })
  await q.waitForTimeout(600)
  const s2 = await q.evaluate(async () => (await import('/js/player/player.js')).player.audio.src)
  ok(/everyayah\.com\/.*108002\.mp3$/.test(s2) && apiAudio === 0, 'پخش آنلاین: مستقیم از everyayah، بدون لینک API')
  await c7.close()
}
// ——— آینه‌ها خاموش: لینک خود API پشتیبان است
{
  const c8 = await b.newContext({ viewport: { width: 390, height: 800 }, locale: 'fa-IR', serviceWorkers: 'block' }); await installMock(c8)
  const q = await c8.newPage(); await q.goto(U + '/quran/108'); await q.waitForSelector('.ayah')
  await q.evaluate(async () => { const { playSingle } = await import('/js/player/quran-audio.js'); await playSingle(108, 2) })
  let src = ''; for (let i = 0; i < 40 && !/cdn\.mock/.test(src); i++) { await q.waitForTimeout(250); src = await q.evaluate(async () => (await import('/js/player/player.js')).player.audio.src) }
  ok(/cdn\.mock/.test(src), 'آینه‌ها خراب: پخش به لینک API رفت')
  await c8.close()
}
// ——— تشخیص اتصال داخل اپ
{
  const c6 = await b.newContext({ viewport: { width: 390, height: 800 }, locale: 'fa-IR', serviceWorkers: 'block' }); await installMock(c6, { mirrorsUp: true })
  const q = await c6.newPage(); await q.goto(U + '/settings'); await q.waitForSelector('[data-act=diagnose]'); await q.click('[data-act=diagnose]')
  await q.waitForFunction(() => /پایان\./.test(document.querySelector('[data-role=diag]')?.textContent || ''), null, { timeout: 60000 })
  const t = await q.locator('[data-role=diag]').innerText()
  ok(/Al Quran Cloud: HTTP 200، 4 آیه/.test(t) && /QuranHub: HTTP 200/.test(t), 'تشخیص: هر دو API سنجیده شد')
  ok(/everyayah\.com: پخش ✓ · دانلود ✓/.test(t), 'تشخیص: پخش و دانلود منبع صوت جدا گزارش می‌شود')
  ok(/✗ data\/text-quran-simple\.json → /.test(t), 'تشخیص: فایل‌های منتشرنشده دیده می‌شوند')
  await c6.close()
}
ok(errs.length === 0, 'بدون خطا ' + errs.join('|'))
console.log(`\n${pass} ✅ ${fail} ❌`); await b.close(); process.exit(fail ? 1 : 0)
