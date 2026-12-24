// بسم‌الله آغاز سوره در پخش (صوت آیهٔ ۱ حمد). نیازمند: node tests/serve.mjs . 4173
import { createRequire } from 'node:module'
const { chromium } = createRequire('/home/claude/.npm-global/lib/node_modules/')('playwright')
import { installMock } from './mock-api.mjs'
const U = 'http://localhost:4173'
let pass = 0, fail = 0
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? '✅ ' : '❌ ') + m) }
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 800 }, locale: 'fa-IR', serviceWorkers: 'block' }); await installMock(ctx)
const SR = 'ar.abdulbasitmurattal.hafs'
await ctx.route(U + '/assets/audio/sample/manifest.json', (r) => r.fulfill({ contentType: 'application/json', body: JSON.stringify({ v: 1, reciter: SR, name: 'x', ext: 'mp3', surahs: { 112: 4 }, bismillah: 'bismillah.mp3' }) }))
await ctx.route(U + '/assets/audio/sample/**/*.mp3', (r) => r.fulfill({ contentType: 'audio/wav', body: Buffer.alloc(100) }))
const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => errs.push(e.message)); p.on('console', (c) => c.type() === 'error' && !/Failed to load resource|media|play\(\)/i.test(c.text()) && errs.push(c.text()))
const st = () => p.evaluate(async () => { const { player } = await import('/js/player/player.js'); return { cur: player.current && { s: player.current.surah, a: player.current.ayah, bism: !!player.current.bism, src: player.current.src }, q: player.queue.map((t) => t.surah + ':' + t.ayah) } })
const play = async (s, sel) => { await p.goto(`${U}/quran/${s}` + (sel ? `?ayah=${sel}` : '')); await p.waitForSelector('.ayah'); await p.waitForSelector('.mini-player:not([hidden])'); await p.waitForTimeout(500); await p.click('.mini-player__play'); await p.waitForSelector('.mini-player', { timeout: 8000 }); await p.waitForTimeout(400) }
await play(108, 0); let r = await st()
ok(r.cur.bism && r.cur.s === 108 && r.cur.a === 0, 'پخش سورهٔ ۱۰۸ با بسم‌الله شروع می‌شود')
ok(/\/sample\/bismillah\.mp3$/.test(r.cur.src), 'منبع بسم‌الله = فایل bismillah همراه اپ، نه مورد ۱ حمد (' + r.cur.src + ')')
ok(r.q[0] === '108:0' && r.q[1] === '108:1' && r.q.length === 4, 'صف: بسم‌الله سپس آیه‌های ۱..۳')
ok(await p.locator('.bismillah.is-playing').count() === 1, 'عبارت بسم‌الله در صفحه هایلایت می‌شود')
ok((await p.locator('.mini-player').innerText()).includes('بسم'), 'مینی‌پلیر عنوان بسم‌الله را نشان می‌دهد')
await play(108, 2); r = await st(); ok(!r.cur.bism && r.cur.a === 2, 'شروع از آیهٔ ۲: بدون بسم‌الله')
await play(1, 0); r = await st(); ok(r.cur.s === 1 && r.cur.a === 1 && /bismillah\.mp3$/.test(r.cur.src), 'حمد: آیهٔ ۱ = بسم‌الله (فایل همراه اپ)')
const al = await p.evaluate(async () => { const { player } = await import('/js/player/player.js'); return player.queue.map((t) => [t.ayah, t.src.split('/').pop(), t.raw ?? null, t.src2 ? t.src2.split('/').pop() : null]) })
ok(al.length === 7, 'صف حمد ۷ آیه')
const ayah2 = al.find((x) => x[0] === 2), ayah7 = al.find((x) => x[0] === 7)
ok(ayah2 && ayah2[2] === 1, 'تراز: آیهٔ ۲ متن = مورد ۱ صوت (raw=1)')
ok(ayah7 && ayah7[2] === 6 && ayah7[3], 'تراز: آیهٔ ۷ = مورد ۶ + بخش دوم مورد ۷')
await play(9, 0); r = await st(); ok(!r.cur.bism && r.cur.a === 1, 'سورهٔ توبه: بدون بسم‌الله')
await play(108, 1); r = await st(); ok(r.cur.bism, 'شروع صریح از آیهٔ ۱ هم با بسم‌الله')
await p.evaluate(async () => { const { player } = await import('/js/player/player.js'); player.setRepeat({ mode: 'ayah', count: 3 }) })
ok(errs.length === 0, 'بدون خطا: ' + errs.join('|'))
console.log(`\n${pass} ✅  ${fail} ❌`); await b.close(); process.exit(fail ? 1 : 0)
