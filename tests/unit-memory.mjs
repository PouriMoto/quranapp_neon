// تست واحد موتور حفظ و مرور: node tests/unit-memory.mjs
import * as E from '../js/memorize/engine.js'
import { buildBackup, parseBackup, APP_ID } from '../js/lib/backup-schema.js'
let pass = 0, fail = 0
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? '✅ ' : '❌ ') + m) }
const T = 1_700_000_000_000, { DAY, MIN } = E

// رتبه‌بندی
let r = E.applyRating(null, 'good', T)
ok(r.box === 1 && r.reps === 1 && r.due === T + DAY, 'اولین «یاد دارم»: جعبه ۱، مرور فردا')
r = E.applyRating(r, 'good', T + DAY); ok(r.box === 2 && r.due === T + DAY + 3 * DAY, 'دوباره good: ۳ روز بعد')
for (let i = 0; i < 10; i++) r = E.applyRating(r, 'good', r.due)
ok(r.box === E.MAX_BOX, 'جعبه از سقف رد نمی‌شود')
const hi = r; r = E.applyRating(hi, 'again', T); ok(r.box === E.MAX_BOX - 2 && r.lapses === 1 && r.due === T + 10 * MIN, '«نتوانستم»: افت دو جعبه و ۱۰ دقیقه بعد')
r = E.applyRating(E.applyRating(null, 'again', T), 'again', T); ok(r.box === 0, 'جعبه منفی نمی‌شود')
r = E.applyRating(null, 'hard', T); ok(r.box === 1 && r.due === T + 0.5 * DAY, '«سخت بود»: جعبه ۱ و نیم‌روز')
let threw = false; try { E.applyRating(null, 'x', T) } catch { threw = true } ok(threw, 'رتبهٔ نامعتبر خطا می‌دهد')
ok(E.applyRating(null, 'good', T) !== undefined && Object.keys(E.applyRating(null, 'good', T)).sort().join() === 'box,due,lapses,last,reps', 'شکل رکورد')

// وضعیت
const a = E.applyRating(null, 'good', T)
ok(E.statusOf(undefined, T) === 'new' && E.statusOf(a, T) === 'learning' && E.statusOf(a, T + 2 * DAY) === 'review', 'وضعیت: تازه/در حال یادگیری/آماده مرور')
ok(E.statusOf({ box: 4, due: T + DAY, reps: 5 }, T) === 'solid', 'جعبه ۴+ تثبیت‌شده')
ok(E.statusOf({ box: 4, due: T - 1, reps: 5 }, T) === 'review', 'تثبیت‌شدهٔ سررسید‌گذشته: مرور (بدون جریمه)')

// مرور و پیش‌بینی
const mem = { '1:1': { box: 1, due: T - 5, last: 1, reps: 1, lapses: 0 }, '1:2': { box: 1, due: T - 100, last: 1, reps: 1, lapses: 0 }, '2:1': { box: 2, due: T + 2 * DAY - 1, last: 1, reps: 2, lapses: 0 }, '2:2': { box: 5, due: T + 40 * DAY, last: 1, reps: 9, lapses: 0 } }
ok(E.dueKeys(mem, T).join() === '1:2,1:1', 'آماده‌های مرور: قدیمی‌ترین اول')
const f = E.forecast(mem, T, 7); ok(f[0] === 2 && f[2] === 1 && f[7] === 1 && f.length === 8, 'پیش‌بینی ۷ روز')
const c = E.counts(mem, T); ok(c.review === 2 && c.learning === 1 && c.solid === 1, 'شمارش وضعیت‌ها')
ok(E.bySurah(mem, T)[1].review === 2 && E.bySurah(mem, T)[2].started === 2, 'پیشرفت هر سوره')

// مسیر و جلسه
const plan = { ...E.DEFAULT_PLAN, items: [{ s: 1, from: 1, to: 7 }, { s: 112, from: 1, to: 4 }], newPerDay: 3 }
ok(E.totalInPlan(plan) === 11, 'مجموع آیه‌های مسیر')
ok(E.nextNew(plan, mem, 10).map((x) => `${x.s}:${x.n}`).join() === '1:3,1:4,1:5,1:6,1:7,112:1,112:2,112:3,112:4', 'آیه‌های تازه: شروع‌شده‌ها رد می‌شوند')
let ses = E.buildSession({ mem, plan, now: T })
ok(ses.cards.length === 5 && ses.cards[0].kind === 'review' && ses.cards[2].kind === 'new', 'جلسه: مرور اول، سپس تازه (۲+۳)')
ok(E.buildSession({ mem, plan, now: T, only: 'review' }).cards.length === 2 && E.buildSession({ mem, plan, now: T, only: 'new' }).cards.length === 3, 'جلسهٔ فقط مرور / فقط تازه')
ok(E.buildSession({ mem, plan, now: T, newBudget: 0 }).cards.length === 2, 'سهمیهٔ صفر: فقط مرور')
ok(E.buildSession({ mem: {}, plan: E.DEFAULT_PLAN, now: T }).cards.length === 0, 'بدون مسیر و مرور: جلسهٔ خالی')

let m = mem; ses = E.buildSession({ mem, plan, now: T })
;({ session: ses, mem: m } = E.answer(ses, m, "again", T)); ok(ses.cards.length === 6 && ses.cards.at(-1).retry && ses.i === 1, '«نتوانستم»: کارت یک‌بار به انتها برمی‌گردد')
while (!E.isDone(ses)) ({ session: ses, mem: m } = E.answer(ses, m, 'again', T))
ok(ses.cards.length === 5 + 5 && ses.results.length === ses.cards.length, 'تکرار بی‌نهایت نمی‌شود (هر کارت حداکثر یک برگشت)')
ok(E.answer(ses, m, 'good', T).session === ses, 'پاسخ پس از پایان بی‌اثر است')
ses = E.buildSession({ mem, plan, now: T }); m = mem
while (!E.isDone(ses)) ({ session: ses, mem: m } = E.answer(ses, m, 'good', T))
const sum = E.summarize(ses, m, T)
ok(sum.total === 5 && sum.learned === 3 && sum.reviewed === 2 && sum.good === 5 && sum.again === 0, 'خلاصهٔ جلسه')
ok(Object.keys(mem).length === 4 && Object.keys(m).length === 7, 'mem ورودی دست‌نخورده (ایمُتبل)')
ses = E.buildSession({ mem: {}, plan: { ...plan, newPerDay: 1 }, now: T })
let m2; ({ session: ses, mem: m2 } = E.answer(ses, {}, 'again', T)); ({ session: ses, mem: m2 } = E.answer(ses, m2, 'good', T))
const s2 = E.summarize(ses, m2, T); ok(s2.total === 1 && s2.learned === 1 && s2.good === 1, 'خلاصه بر پایهٔ آخرین پاسخ هر آیه')

// گزارش روزانه
let log = E.addToLog({}, T, { learned: 2, reviewed: 3, again: 1 }); log = E.addToLog(log, T, { learned: 1, reviewed: 0, again: 0 })
ok(E.learnedToday(log, T) === 3 && E.learnedToday(log, T + 3 * DAY) === 0, 'گزارش روزانه جمع می‌شود')
let big = {}; for (let i = 0; i < 100; i++) big = E.addToLog(big, T + i * DAY, { learned: 1, reviewed: 0, again: 0 })
ok(Object.keys(big).length === 60, 'گزارش به ۶۰ روز محدود است')
ok(!JSON.stringify(log).includes('streak'), 'استریک وجود ندارد')

// اعتبارسنجی
const cnt = (s) => (s === 1 ? 7 : 286)
const sm = E.sanitizeMem({ '1:1': { box: 99, due: -5, reps: 2 }, '1:8': { reps: 1 }, '0:1': { reps: 1 }, 'x': { reps: 1 }, '2:1': { reps: 0 }, '2:2': null, '3:3': { box: 2, due: 5, last: 4, reps: 3, lapses: 1, evil: 1 } }, cnt)
ok(Object.keys(sm).join() === '1:1,3:3' && sm['1:1'].box === E.MAX_BOX && sm['1:1'].due === 0 && sm['3:3'].evil === undefined, 'sanitizeMem: کلید/مقدار بد حذف یا محدود')
ok(Object.keys(E.sanitizeMem([1, 2])).length === 0 && Object.keys(E.sanitizeMem(null)).length === 0, 'sanitizeMem: ورودی غیرشیء')
const sp = E.sanitizePlan({ items: [{ s: 1, from: 1, to: 7 }, { s: 1, from: 5, to: 99 }, { s: 1, from: 4, to: 2 }, { s: 200, from: 1, to: 1 }, { s: 2, from: 1.5, to: 3 }], newPerDay: 9999, listen: -4, autoPlay: 'x' }, cnt)
ok(sp.items.length === 1 && sp.newPerDay === 30 && sp.listen === 1 && sp.autoPlay === true, 'sanitizePlan')
ok(E.sanitizePlan(undefined).items.length === 0, 'sanitizePlan: بدون ورودی')
const mm = E.mergeMem({ '1:1': { last: 5, reps: 1 } }, { '1:1': { last: 9, reps: 2 }, '1:2': { last: 1, reps: 1 } }); ok(mm['1:1'].reps === 2 && mm['1:2'], 'mergeMem: تازه‌تر می‌ماند')
ok(E.mergePlan({ items: [{ s: 1, from: 1, to: 3 }] }, { items: [{ s: 1, from: 1, to: 3 }, { s: 2, from: 1, to: 5 }] }).items.length === 2, 'mergePlan: بدون تکرار')

// پشتیبان
const bk = buildBackup({ favs: [], customCats: [], prefs: {}, memory: { cards: { '2:255': { box: 2, due: T, last: T, reps: 3, lapses: 0 } }, plan: { ...E.DEFAULT_PLAN, items: [{ s: 112, from: 1, to: 4 }] } } }, { memory: true })
ok(bk.includes.join() === 'memory', 'پشتیبان: بخش حفظ')
const pb = parseBackup(JSON.stringify(bk)); ok(pb.ok && pb.counts.memory === 1 && pb.data.memory.plan.items.length === 1, 'پشتیبان حفظ: رفت‌وبرگشت')
ok(parseBackup(JSON.stringify({ app: APP_ID, format: 1, memory: 'x' })).ok === false, 'بخش حفظ خراب رد می‌شود')
const pe = parseBackup(JSON.stringify({ app: APP_ID, format: 1, memory: { cards: { '1:1': { reps: 1 }, '1:99': { reps: 1 }, '999:1': { reps: 1 } }, plan: { items: [{ s: 1, from: 1, to: 99 }] } } }))
ok(pe.ok && pe.counts.memory === 1 && pe.data.memory.plan.items.length === 0, 'پشتیبان حفظ: ورودی نامعتبر پاک‌سازی')
console.log(`\n${pass} ✅  ${fail} ❌`); process.exit(fail ? 1 : 0)
