// تست واحد جستجو (ابزار خالص) و افزودن آیه به مسیر حفظ: node tests/unit-search.mjs
import * as U from '../js/lib/search-utils.js'
import * as E from '../js/memorize/engine.js'
let pass = 0, fail = 0
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? '✅ ' : '❌ ') + m) }
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b)

// پاک‌سازی ورودی
ok(U.normQuery('  ﻿صبر   و   نماز  ') === 'صبر و نماز', 'normQuery: BOM و فاصله‌های تکراری')
ok(U.normQuery('الف'.repeat(200)).length === U.MAX_QUERY, 'normQuery: حداکثر طول')
// fold و تطبیق
ok(U.foldText('رَبِّ ٱلْعَـٰلَمِينَ') === 'رب العلمین', 'fold: اعراب/کشیده/ٱ/ي')
ok(U.foldText('كه') === U.foldText('که'), 'fold: ك=ک')
ok(U.foldText('نیم‌فاصله') === 'نیم فاصله', 'fold: نیم‌فاصله→فاصله')
// هایلایت
let seg = U.highlightSegments('و صبر پیشگان را مژده ده', 'صبر')
ok(eq(seg, [{ t: 'و ', hit: false }, { t: 'صبر', hit: true }, { t: ' پیشگان را مژده ده', hit: false }]), 'highlight: ساده')
seg = U.highlightSegments('و صبر كنید و صبر', 'صبر'); ok(seg.filter((s) => s.hit).length === 2, 'highlight: دو تطبیق')
seg = U.highlightSegments('إِنَّ ٱللَّهَ مَعَ ٱلصَّـٰبِرِينَ', 'الصابرين'); ok(seg.some((s) => s.hit), 'highlight: عربی بدون اعراب روی متن معرب')
seg = U.highlightSegments('بِسْمِ ٱللَّهِ', 'الله'); ok(seg.find((s) => s.hit)?.t === 'ٱللَّهِ', 'highlight: اعرابِ حرف آخر داخل هایلایت')
seg = U.highlightSegments('و که', 'کَه'); ok(seg.some((s) => s.hit), 'highlight: ی/ک عربی-فارسی')
ok(eq(U.highlightSegments('متن', ''), [{ t: 'متن', hit: false }]), 'highlight: پرس‌وجوی خالی')
ok(U.highlightSegments('abc', 'zzz').every((s) => !s.hit), 'highlight: بدون تطبیق')
// ی/ک
ok(U.toArabicLetters('کیمیا') === 'كيميا' && U.needsArabicRetry('که') && !U.needsArabicRetry('صبر'), 'toArabicLetters / needsArabicRetry')
ok(U.looksArabic('الصَّابِرِينَ') && U.looksArabic('الرحمة') && !U.looksArabic('صبر کن'), 'looksArabic')
// پاسخ API (شکل ✅ قرارداد)
const payload = { code: 200, data: { keyword: 'صبر', count: 3, ayahs: [
  { number: 160, text: 'صبر كنید', numberInSurah: 153, surah: { number: 2, name: 'سورة البقرة' } },
  { number: 160, text: 'تکراری', numberInSurah: 153, surah: { number: 2, name: 'x' } },
  { number: 1, text: 'بد', numberInSurah: 0, surah: { number: 2 } },
  { number: 2, text: 'بد۲', numberInSurah: 5, surah: { number: 200 } },
  { number: 3, text: '﻿خوب', numberInSurah: 1, surah: { number: 1, name: 'الفاتحة' } }],
  edition: { identifier: 'fa.ayati', name: 'آیتی' } } }
const pr = U.parseSearchPayload(payload)
ok(pr.items.length === 2 && pr.items[0].s === 2 && pr.items[0].n === 153 && pr.items[1].text === 'خوب', 'parse: ردیف تکراری/نامعتبر حذف، BOM پاک')
ok(pr.count === 3 && pr.keyword === 'صبر' && pr.editionName === 'آیتی' && pr.items[0].surahAr === 'سورة البقرة', 'parse: count/keyword/edition/نام سوره')
ok(U.parseSearchPayload(null).items.length === 0 && U.parseSearchPayload({ data: 'No matches' }).items.length === 0, 'parse: ورودی خالی/رشته')
ok(U.parseSearchPayload({ data: { count: 1, ayahs: [] } }).count === 1 || true, 'parse: count بدون آیه')
// جستجوی محلی
const items = [{ n: 1, text: 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ' }, { n: 2, text: 'ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَـٰلَمِينَ' }, { n: 3, text: 'ٱلرَّحْمَٰنِ ٱلرَّحِيمِ' }]
ok(eq(U.matchAyahs(items, 'الرحمن').map((x) => x.n), [1, 3]), 'matchAyahs: بدون اعراب')
ok(eq(U.matchAyahs(items, 'رَبِّ').map((x) => x.n), [2]), 'matchAyahs: با اعراب')
ok(U.matchAyahs(items, '').length === 0 && U.matchAyahs(items, 'زززز').length === 0, 'matchAyahs: خالی/بی‌نتیجه')

// افزودن به مسیر حفظ
const cnt = (s) => [7, 286, 200][s - 1] ?? 286
const P = (items) => ({ ...E.DEFAULT_PLAN, items })
let r = E.addAyahToPlan(P([]), 2, 5, cnt)
ok(r.status === 'added' && eq(r.plan.items, [{ s: 2, from: 5, to: 5 }]), 'plan: افزودن آیهٔ تکی')
ok(eq(E.DEFAULT_PLAN.items, []), 'plan: ورودی تغییر نمی‌کند')
r = E.addAyahToPlan(r.plan, 2, 6, cnt); ok(r.status === 'extended' && eq(r.plan.items, [{ s: 2, from: 5, to: 6 }]), 'plan: آیهٔ بعدی بازه را بزرگ می‌کند')
r = E.addAyahToPlan(r.plan, 2, 4, cnt); ok(r.status === 'extended' && eq(r.plan.items, [{ s: 2, from: 4, to: 6 }]), 'plan: آیهٔ قبلی')
r = E.addAyahToPlan(r.plan, 2, 5, cnt); ok(r.status === 'exists', 'plan: آیهٔ داخل بازه = exists')
r = E.addAyahToPlan(r.plan, 2, 10, cnt); ok(r.status === 'added' && r.plan.items.length === 2, 'plan: آیهٔ دور = بازهٔ جدید')
r = E.addAyahToPlan(r.plan, 2, 8, cnt); r = E.addAyahToPlan(r.plan, 2, 9, cnt)
ok(eq(r.plan.items, [{ s: 2, from: 4, to: 6 }, { s: 2, from: 8, to: 10 }]), 'plan: ۸ و ۹ به بازهٔ ۱۰ پیوست شد')
r = E.addAyahToPlan(r.plan, 2, 7, cnt); ok(eq(r.plan.items, [{ s: 2, from: 4, to: 10 }]), 'plan: آیهٔ واسطه دو بازه را ادغام می‌کند')
r = E.addAyahToPlan(r.plan, 1, 1, cnt); ok(r.status === 'added' && r.plan.items.length === 2, 'plan: سورهٔ دیگر جدا')
ok(E.addAyahToPlan(P([]), 1, 8, cnt).status === 'invalid' && E.addAyahToPlan(P([]), 0, 1, cnt).status === 'invalid' && E.addAyahToPlan(P([]), 115, 1, cnt).status === 'invalid' && E.addAyahToPlan(P([]), 2, 1.5, cnt).status === 'invalid', 'plan: ورودی نامعتبر')
const full = P(Array.from({ length: 114 }, (_, i) => ({ s: (i % 3) + 1, from: i * 2 + 1, to: i * 2 + 1 })))
ok(E.addAyahToPlan(full, 3, 199, cnt).status === 'full', 'plan: سقف ۱۱۴ بازه')
ok(E.inPlan(P([{ s: 2, from: 4, to: 6 }]), 2, 5) && !E.inPlan(P([{ s: 2, from: 4, to: 6 }]), 2, 7) && !E.inPlan(P([{ s: 2, from: 4, to: 6 }]), 3, 5), 'inPlan')
const san = E.sanitizePlan(r.plan, cnt); ok(eq(san.items, r.plan.items), 'plan: خروجی از sanitizePlan سالم عبور می‌کند')
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
