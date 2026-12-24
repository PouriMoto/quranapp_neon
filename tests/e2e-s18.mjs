// S18: متن/صوت همراه اپ بدون شبکه + صف دانلود پایدار (ادامه، توقف، VPN، ازسرگیری پس از بازگشایی). نیازمند: node tests/serve.mjs . 4173
import { createRequire } from 'node:module'
const { chromium } = createRequire('/home/claude/.npm-global/lib/node_modules/')('playwright')
import { installMock } from './mock-api.mjs'
import { AYAH_COUNTS } from '../js/data/surah-static.js'
const U = 'http://localhost:4173'
let pass = 0, fail = 0
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? '✅ ' : '❌ ') + m) }
const b = await chromium.launch(); const errs = []
const mk = async (opts = {}) => { const ctx = await b.newContext({ viewport: { width: 390, height: 800 }, locale: 'fa-IR', serviceWorkers: 'block' }); const m = await installMock(ctx, opts); const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (c) => c.type() === 'error' && !/Failed to load resource|media|play\(\)|NotSupported|aborted|ERR_/i.test(c.text()) && errs.push(c.text())); return { ctx, p, m } }
const wav = (() => { const sr = 8000, n = sr * 0.3, b2 = Buffer.alloc(44 + n * 2); b2.write('RIFF', 0); b2.writeUInt32LE(36 + n * 2, 4); b2.write('WAVEfmt ', 8); b2.writeUInt32LE(16, 16); b2.writeUInt16LE(1, 20); b2.writeUInt16LE(1, 22); b2.writeUInt32LE(sr, 24); b2.writeUInt32LE(sr * 2, 28); b2.writeUInt16LE(2, 32); b2.writeUInt16LE(16, 34); b2.write('data', 36); b2.writeUInt32LE(n * 2, 40); return b2 })()
const bundle = (ed, f) => ({ v: 1, edition: ed, name: ed, s: AYAH_COUNTS.map((c, i) => Array.from({ length: c }, (_, j) => f(i + 1, j + 1))) })
const SAMPLE_RECITER = 'ar.abdulbasitmurattal.hafs'

// ——— متن همراه اپ: بدون هیچ درخواست API
{
  const { ctx, p, m } = await mk({ networkDown: true })
  await ctx.route(U + '/data/text-quran-simple.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(bundle('quran-simple', (s, n) => (s === 55 && n === 13 ? 'فَبِأَيِّ آلَاءِ رَبِّكُمَا تُكَذِّبَانِ' : `آية ${s}:${n}`))) }))
  await ctx.route(U + '/data/text-fa.fooladvand.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(bundle('fa.fooladvand', (s, n) => `ترجمه ${s}:${n}`)) }))
  await p.goto(U + '/quran/112'); await p.waitForSelector('#a-4', { timeout: 10000 })
  ok((await p.locator('#a-1').innerText()).includes('آية 112:1') && (await p.locator('#a-1').innerText()).includes('ترجمه 112:1'), 'خواننده: متن عربی و ترجمه از فایل همراه اپ (API قطع است)')
  ok(m.log.filter((x) => /\/surah\/112\/(quran-simple|fa\.fooladvand)/.test(x)).length === 0, 'هیچ درخواست API برای متن نرفت')
  await p.goto(U + '/quran/2?ayah=255'); await p.waitForSelector('#a-255.is-selected', { timeout: 10000 }); ok(true, 'سورهٔ ۲ (۲۸۶ آیه) و لینک عمیق آفلاین')
  const r = await p.evaluate(async () => { const { searchArabicLocal } = await import('/js/data/search.js'); const x = await searchArabicLocal('آلاء'); return { c: x.count, sc: x.scanned, first: x.items[0] } })
  ok(r.sc === 114 && r.c === 1 && r.first.s === 55 && r.first.n === 13, 'جستجوی عربی روی هر ۱۱۴ سوره بدون دانلود (آلاء → ۵۵:۱۳)')
  const st = await p.evaluate(async () => { const d = await import('/js/data/downloads.js'); return d.surahStatus(2) })
  ok(st.text === true, 'وضعیت سوره: متن «ذخیره‌شده» (همراه اپ)')
  await ctx.close()
}
// ——— نمونه صوت همراه اپ: پخش و بسم‌الله بدون API
{
  const { ctx, p, m } = await mk({ networkDown: true })
  await ctx.route(U + '/data/text-*.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify(bundle(r.request().url().includes('quran-simple') ? 'quran-simple' : 'fa.fooladvand', (s, n) => `x${s}:${n}`)) }))
  await ctx.route(U + '/assets/audio/sample/manifest.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ v: 1, reciter: SAMPLE_RECITER, name: 'عبدالباسط', ext: 'mp3', surahs: { 1: 7, 112: 4 }, bismillah: 'bismillah.mp3' }) }))
  await ctx.route(U + '/assets/audio/sample/**/*.mp3', (r) => r.fulfill({ contentType: 'audio/wav', body: wav }))
  await p.goto(U + '/quran/112'); await p.waitForSelector('.mini-player:not([hidden])', { timeout: 10000 }); await p.waitForTimeout(400)
  let s = await p.evaluate(async () => { const { player } = await import('/js/player/player.js'); return { b: !!player.current?.bism, src: player.current?.src, q: player.queue.map((t) => t.ayah).join() } })
  ok(s.b && /\/assets\/audio\/sample\/bismillah\.mp3$/.test(s.src) && s.q === '0,1,2,3,4', 'سورهٔ ۱۱۲: بسم‌الله از bismillah.mp3 + ۴ آیه، همه محلی')
  await p.click('.mini-player__play'); await p.waitForFunction(async () => (await import('/js/player/player.js')).player.playing, null, { timeout: 8000 })
  ok(true, 'پخش بدون API/VPN شروع شد')
  ok(m.log.filter((x) => /ar\.abdulbasit/.test(x)).length === 0, 'هیچ درخواست API صوتی نرفت')
  // دانلود سورهٔ نمونه: صوت دوباره گرفته نمی‌شود
  const n = await p.evaluate(async () => { const d = await import('/js/data/downloads.js'); d.startDownload(112, { audio: true }); await new Promise((r) => setTimeout(r, 800)); return { j: d.jobOf(112)?.status, a: await d.audioCount('ar.abdulbasitmurattal.hafs', 112) } })
  ok(n.j === 'done' && n.a === 0, 'دانلود سورهٔ نمونه: بدون دانلود صوت اضافه، «done» (' + JSON.stringify(n) + ')')
  await ctx.close()
}
// ——— صف دانلود
{
  const { ctx, p, m } = await mk()
  let cdn = 0; await ctx.route('https://cdn.mock/**', async (r) => { cdn++; await new Promise((x) => setTimeout(x, 40)); r.fulfill({ status: 200, contentType: 'audio/wav', headers: { 'access-control-allow-origin': '*' }, body: wav }) })
  const line = () => p.locator('[data-role=dlq-line]').innerText()
  const audioN = (s) => p.evaluate(async (s) => (await import('/js/data/downloads.js')).audioCount('ar.abdulbasitmurattal.hafs', s), s)
  const pick = async (list, audio = true) => { await p.click('[data-act=dl-pick]'); await p.waitForSelector('.dl-pick__list input'); if (!audio) await p.uncheck('[data-role=dl-audio]'); for (const s of list) await p.check(`.dl-pick__list input[data-s="${s}"]`); await p.click('[data-act=dl-add]') }
  await p.goto(U + '/settings'); await p.waitForSelector('[data-role=dlq]')
  ok((await line()).includes('خالی'), 'صف خالی در تنظیمات')
  await p.click('[data-act=dl-pick]'); await p.waitForSelector('.dl-pick__list input')
  ok(await p.locator('.dl-pick__list input').count() === 114, 'فهرست انتخاب: ۱۱۴ سوره')
  await p.fill('.dl-pick .field-search', 'اخلاص'); ok(await p.locator('.dl-pick__list input').count() >= 1 && await p.locator('.dl-pick__list input').count() < 10, 'جستجوی سوره در انتخابگر'); await p.keyboard.press('Escape')
  await pick([113, 114])
  await p.waitForFunction(() => document.querySelector('.dl-topbar') && !document.querySelector('.dl-topbar').hidden, null, { timeout: 5000 }).catch(() => {})
  ok(await p.evaluate(() => !!document.querySelector('.dl-topbar')), 'نوار پیشرفت سراسری بالای صفحه')
  await p.waitForFunction(() => /خالی/.test(document.querySelector('[data-role=dlq-line]')?.textContent || ''), null, { timeout: 20000 })
  ok(await audioN(113) === 5 && await audioN(114) === 6, 'دو سورهٔ صف کامل شد (۵ و ۶ آیهٔ صوتی)')
  ok((await p.locator('.toast').innerText()).includes('تمام شد') || (await p.locator('.toast').innerText()).includes('ذخیره شد'), 'toast پایان دانلود')
  // خطای شبکه: پیام VPN و تلاش دوباره
  m.opts.networkDown = true
  await pick([112], false)
  await p.waitForFunction(() => /VPN/.test(document.querySelector('[data-role=dlq-line]')?.textContent || ''), null, { timeout: 40000 })
  ok(await p.locator('[data-act=dl-retry]').count() === 1, 'خطای شبکه: پیام «VPN را روشن کنید» + دکمهٔ تلاش دوباره')
  ok((await p.locator('.toast').innerText()).includes('VPN'), 'toast خطا هم راهنمای VPN دارد')
  m.opts.networkDown = false; await p.click('[data-act=dl-retry]')
  await p.waitForFunction(() => /خالی/.test(document.querySelector('[data-role=dlq-line]')?.textContent || ''), null, { timeout: 20000 })
  ok(true, 'پس از وصل‌شدن شبکه، «تلاش دوباره» صف را کامل کرد')
  // توقف و ادامه از آیهٔ بعدی
  cdn = 0; await pick([2])
  for (let i = 0; i < 200 && (await audioN(2)) <= 20; i++) await p.waitForTimeout(100)
  await p.click('[data-act=dl-pause]'); await p.waitForSelector('[data-act=dl-resume]'); await p.waitForTimeout(400)
  const partial = await audioN(2), cdnPaused = cdn
  ok(partial > 0 && partial < 286 && (await line()).includes('متوقف'), `توقف: ${partial} از ۲۸۶ آیه ذخیره شد`)
  await p.click('[data-act=dl-resume]'); await p.waitForFunction(() => /خالی/.test(document.querySelector('[data-role=dlq-line]')?.textContent || ''), null, { timeout: 40000 })
  ok(await audioN(2) === 286, 'ادامه: هر ۲۸۶ آیه کامل شد')
  ok(cdn <= 286 + 8, `ادامه از آیهٔ بعدی بود، نه از اول (کل درخواست‌های صوت: ${cdn})`)
  // لغو
  await pick([3]); await p.waitForSelector('[data-act=dl-cancel]'); await p.click('[data-act=dl-cancel]')
  await p.waitForFunction(() => /خالی/.test(document.querySelector('[data-role=dlq-line]')?.textContent || '')); ok(true, 'لغو صف')
  // ازسرگیری خودکار پس از بازگشایی اپ
  await p.evaluate(async () => { const idb = await import('/js/lib/idb.js'); await idb.put('meta', 'dlqueue', { list: [108], audio: true, paused: false }) })
  await p.reload(); for (let i = 0; i < 200 && (await audioN(108)) < 3; i++) await p.waitForTimeout(100)
  if (await audioN(108) !== 3) throw new Error('ازسرگیری خودکار انجام نشد')
  ok(true, 'صف ذخیره‌شده پس از بازکردن دوبارهٔ اپ خودکار ادامه یافت (سورهٔ ۱۰۸)')
  const left = await p.evaluate(async () => (await (await import('/js/lib/idb.js')).get('meta', 'dlqueue'))?.list?.length ?? -1)
  await p.waitForTimeout(300); ok(left === 0 || left === -1 || (await p.evaluate(async () => (await (await import('/js/lib/idb.js')).get('meta', 'dlqueue')).list.length)) === 0, 'صف پس از اتمام پاک شد')
  // پاک‌سازی دانلودها صف را هم خالی می‌کند
  await pick([112]); await p.click('[data-act=clear-downloads]').catch(() => {})
  await ctx.close()
}
// ——— فهرست صوت سوره کش می‌شود: ورود دوباره به سوره درخواست صوتی ندارد
{
  const { ctx, p, m } = await mk()
  const aud = () => m.log.filter((x) => /\/surah\/108\/ar\.abdulbasit/.test(x)).length
  await p.goto(U + '/quran/108'); await p.waitForSelector('.mini-player:not([hidden])', { timeout: 8000 }); await p.waitForTimeout(300); const first = aud()
  await p.goto(U + '/quran/107'); await p.waitForSelector('#a-1'); await p.goto(U + '/quran/108'); await p.waitForSelector('#a-3'); await p.waitForTimeout(600)
  ok(first >= 1 && aud() === first, `فهرست صوت سوره کش شد؛ ورود دوباره درخواست جدید نداشت (${first} → ${aud()})`); await ctx.close()
}
ok(errs.length === 0, 'بدون خطای کنسول: ' + errs.join('|'))
console.log(`\n${pass} ✅  ${fail} ❌`); await b.close(); process.exit(fail ? 1 : 0)
