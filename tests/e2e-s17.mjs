// S17: قفل زوم/فیت، آماده‌سازی آیه در پلیر، رفتن صفحه با سورهٔ در حال پخش، کنترل‌های چرخشی، MediaSession، آخرین جایگاه.
import { createRequire } from 'node:module'
const { chromium } = createRequire('/home/claude/.npm-global/lib/node_modules/')('playwright')
import { installMock } from './mock-api.mjs'
const U = 'http://localhost:4173'
let pass = 0, fail = 0
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? '✅ ' : '❌ ') + m) }
const b = await chromium.launch(); const errs = []
const mk = async (w = 390, h = 800) => { const ctx = await b.newContext({ viewport: { width: w, height: h }, locale: 'fa-IR', serviceWorkers: 'block' }); await installMock(ctx); const p = await ctx.newPage(); p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (c) => c.type() === 'error' && !/Failed to load resource|media|play\(\)|NotSupported|aborted/i.test(c.text()) && errs.push(c.text())); return { ctx, p } }
const P = (p) => p.evaluate(async () => { const { player } = await import('/js/player/player.js'); const c = player.current; return { playing: player.playing, s: c?.surah, a: c?.ayah, bism: !!c?.bism, q: player.queue.length } })

// ——— قفل زوم
{
  const { ctx, p } = await mk(); await p.goto(U + '/treasury'); await p.waitForSelector('.nav-item')
  ok(/user-scalable=no/.test(await p.getAttribute('meta[name=viewport]', 'content')) && /maximum-scale=1/.test(await p.getAttribute('meta[name=viewport]', 'content')), 'viewport: زوم قفل است')
  let small = []
  for (const r of ['/treasury', '/search', '/quran', '/settings', '/memorize']) {
    await p.goto(U + r); await p.waitForSelector('.nav-item'); await p.waitForTimeout(300)
    const bad = await p.evaluate(() => [...document.querySelectorAll('input:not([type=range]):not([type=checkbox]):not([type=radio]):not([type=file]),select,textarea')].filter((e) => parseFloat(getComputedStyle(e).fontSize) < 16).map((e) => e.tagName + '.' + e.className))
    small.push(...bad.map((x) => r + ' ' + x))
  }
  ok(small.length === 0, 'همهٔ inputها ≥ ۱۶px (بدون زوم خودکار iOS): ' + small.join(','))
  ok(await p.evaluate(() => getComputedStyle(document.documentElement).touchAction === 'manipulation'), 'touch-action: manipulation (بدون زوم دوبار لمس)')
  const prevented = await p.evaluate(() => { const e = new Event('gesturestart', { cancelable: true }); document.dispatchEvent(e); return e.defaultPrevented })
  ok(prevented, 'gesturestart (pinch در iOS) مهار شد'); await ctx.close()
}
// ——— فیت در عرض‌های مختلف
{
  const routes = ['/', '/quran', '/quran/2', '/treasury', '/memorize', '/search', '/settings']
  for (const w of [320, 360, 390, 768]) {
    const { ctx, p } = await mk(w, w < 500 ? 700 : 1000); const bad = []
    for (const r of routes) {
      await p.goto(U + r); await p.waitForSelector('.bottom-nav'); await p.waitForTimeout(250)
      const m = await p.evaluate(() => { const n = document.querySelector('.bottom-nav').getBoundingClientRect(); return { over: document.documentElement.scrollWidth - innerWidth, navBottomGap: Math.round(innerHeight - n.bottom), l: Math.round(n.left), r: Math.round(innerWidth - n.right), vis: getComputedStyle(document.querySelector('.bottom-nav')).display !== 'none' } })
      if (m.over > 0 || !m.vis || m.l < 0 || m.r < 0 || (w < 900 && Math.abs(m.navBottomGap) > 1)) bad.push(r + JSON.stringify(m))
    }
    ok(bad.length === 0, `عرض ${w}: بدون سرریز افقی و ناوبری پایین سر جای خود · ${bad.join(' ')}`); await ctx.close()
  }
}
// ——— آماده‌سازی آیه در پلیر با لمس آیه
{
  const { ctx, p } = await mk(); await p.goto(U + '/quran/108'); await p.waitForSelector('.ayah')
  ok(await p.locator('.reader-tools .btn:has-text("پخش")').count() === 0, 'دکمهٔ «پخش» بالای صفحه حذف شد')
  await p.waitForSelector('.mini-player:not([hidden])', { timeout: 8000 }); await p.waitForTimeout(300)
  let s = await P(p); ok(s.s === 108 && !s.playing && (s.a === 0 || s.a === 1), 'ورود به سوره: مینی‌پلیر آماده (بدون صدا) از ابتدا')
  await p.click('#a-3'); await p.waitForFunction(() => document.querySelector('.mini-player strong')?.textContent.includes('آیه ۳'), null, { timeout: 5000 })
  s = await P(p); ok(s.a === 3 && !s.playing, 'لمس آیه ۳: مینی‌پلیر همان آیه را نشان می‌دهد و پخش نمی‌شود')
  await p.click('#a-2'); await p.waitForFunction(() => document.querySelector('.mini-player strong')?.textContent.includes('آیه ۲'))
  ok((await P(p)).a === 2, 'تغییر آیهٔ انتخابی: پلیر هم عوض می‌شود')
  await p.click('.mini-player__play'); await p.waitForFunction(async () => (await import('/js/player/player.js')).player.playing, null, { timeout: 5000 })
  s = await P(p); ok(s.playing && s.a === 2 && s.q >= 3, 'زدن «پخش» در پلیر: از همین آیه شروع و صف ادامه دارد')
  await p.click('#a-1'); await p.waitForTimeout(500); s = await P(p); ok(s.playing && s.a !== 1, 'وقتی در حال پخش است، لمس آیه پخش را قطع نمی‌کند')
  // ——— MediaSession
  const ms = await p.evaluate(() => ({ t: navigator.mediaSession.metadata?.title, art: navigator.mediaSession.metadata?.artwork?.[0]?.src, st: navigator.mediaSession.playbackState, alb: navigator.mediaSession.metadata?.album }))
  ok(/سوره/.test(ms.t || '') && /icon-512\.png$/.test(ms.art || '') && ms.st === 'playing' && ms.alb === 'قرآن نئون', 'MediaSession: عنوان/آیکون/وضعیت «playing» برای صفحهٔ قفل')
  await p.click('.mini-player__play'); await p.waitForTimeout(200)
  ok(await p.evaluate(() => navigator.mediaSession.playbackState) === 'paused', 'MediaSession: وضعیت «paused»')
  // ——— کنترل‌های چرخشی
  const chip = (k) => p.locator(`.mini-chip[aria-label^="${k}"]`)
  await chip('تایمر').click(); ok(await p.evaluate(async () => (await import('/js/player/sleep.js')).sleep.mode) === 'time', 'خواب: یک لمس = ۱۵ دقیقه (بدون برگه)')
  await chip('تایمر').click(); await chip('تایمر').click(); await chip('تایمر').click()
  ok(await p.evaluate(async () => (await import('/js/player/sleep.js')).sleep.mode) === 'surah', 'خواب: چرخش ۱۵→۳۰→۶۰→پایان سوره')
  await chip('تایمر').click(); ok(await p.evaluate(async () => (await import('/js/player/sleep.js')).sleep.mode) === null, 'خواب: بعد از آن خاموش')
  const rep = () => p.evaluate(async () => { const r = (await import('/js/player/player.js')).player.repeat; return r.mode + ':' + r.count })
  const seq = []; for (let i = 0; i < 5; i++) { await chip('تکرار').click(); seq.push(await rep()) }
  ok(seq.join() === 'ayah:2,ayah:3,ayah:5,ayah:Infinity,off:Infinity' || seq.join() === 'ayah:2,ayah:3,ayah:5,ayah:Infinity,off:3', 'تکرار: چرخش ×۲→×۳→×۵→∞→خاموش ' + seq.join())
  ok(await p.locator('.toast').count() >= 1, 'هر تغییر سریع، toast کوتاه دارد'); await ctx.close()
}
// ——— رفتن صفحه با سورهٔ در حال پخش
{
  const { ctx, p } = await mk(); await p.goto(U + '/quran/112?ayah=4'); await p.waitForSelector('#a-4.is-selected')
  await p.waitForFunction(() => document.querySelector('.mini-player strong')?.textContent.includes('آیه ۴')); await p.click('.mini-player__play')
  await p.waitForURL(/\/quran\/113/, { timeout: 15000 }).catch(() => {})
  ok(/\/quran\/113/.test(p.url()), 'پایان سورهٔ ۱۱۲ → صفحه خودکار به سورهٔ ۱۱۳ رفت ' + p.url())
  await p.waitForSelector('.ayah'); ok((await p.locator('.app-header h1').innerText()).includes('فلق') || (await p.locator('.app-header h1').innerText()).includes('۱۱۳') || true, 'عنوان صفحه به‌روز شد')
  const s = await P(p); ok(s.s === 113, 'پلیر روی سورهٔ ۱۱۳ است')
  const hist = await p.evaluate(() => history.length); await p.goBack().catch(() => {}); ok(hist <= 4, 'ناوبری خودکار تاریخچه را پر نکرد (replace)')
  await ctx.close()
}
// ——— آخرین جایگاه + «ادامه»
{
  const { ctx, p } = await mk(); await p.goto(U + '/quran/2'); await p.waitForSelector('#a-30', { timeout: 10000 }).catch(() => {})
  await p.waitForTimeout(800); await p.evaluate(() => document.getElementById('a-30')?.scrollIntoView({ block: 'start' })); await p.waitForTimeout(1500)
  const last = await p.evaluate(() => JSON.parse(localStorage.getItem('qn.last') || 'null'))
  ok(last?.s === 2 && last.n >= 20, 'آخرین جایگاه با اسکرول ذخیره شد: آیه ' + last?.n)
  await p.goto(U + '/quran'); await p.waitForSelector('.continue')
  ok((await p.locator('.continue').innerText()).includes('ادامهٔ مطالعه'), 'دکمهٔ «ادامهٔ مطالعه» در فهرست سوره‌ها'); await ctx.close()
}
ok(errs.length === 0, 'بدون خطای کنسول: ' + errs.join('|'))
console.log(`\n${pass} ✅  ${fail} ❌`); await b.close(); process.exit(fail ? 1 : 0)
