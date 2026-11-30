// تست واحد ماژول‌های خالص (بدون مرورگر): node tests/unit.mjs
import { buildBackup, parseBackup, planImport, sanitizePrefs, APP_ID } from '../js/lib/backup-schema.js'
import { ayahCopyText, ayahShareText } from '../js/lib/ayah-text.js'
import { faText, cleanText } from '../js/lib/format.js'
import { sleep } from '../js/player/sleep.js'
let pass = 0, fail = 0
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? '✅ ' : '❌ ') + m) }
const D = ['hope', 'patience', 'calm', 'family']

// ——— ساخت و رفت‌وبرگشت
const favs = [{ type: 's', s: 36, savedAt: 5 }, { type: 'a', s: 2, n: 255, savedAt: 10, tags: ['hope', 'cabc'], note: 'یادداشت' }, { type: 'a', s: 94, n: 5, savedAt: 20, tags: [], note: '' }]
const cats = [{ id: 'cabc', name: 'دعا' }]
const b = buildBackup({ favs, customCats: cats, prefs: { theme: 'dark', rate: 1.5 } }, { treasury: true, categories: true, notes: true, prefs: true }, 1700000000000)
ok(b.app === APP_ID && b.format === 1 && b.includes.join() === 'treasury,notes,categories,prefs', 'ساخت پشتیبان: برچسب برنامه، نسخه و بخش‌ها')
const r = parseBackup(JSON.stringify(b), { defaultCatIds: D })
ok(r.ok && r.counts.ayahs === 2 && r.counts.surahs === 1 && r.counts.cats === 1 && r.counts.notes === 1, 'رفت‌وبرگشت: شمارش‌ها')
ok(r.data.ayahs.find((a) => a.n === 255).tags.join() === 'hope,cabc' && r.data.prefs.theme === 'dark' && r.data.prefs.rate === 1.5, 'رفت‌وبرگشت: برچسب‌ها و تنظیمات')
const noNotes = buildBackup({ favs, customCats: cats, prefs: {} }, { treasury: true, categories: false, notes: false, prefs: false })
ok(!JSON.stringify(noNotes).includes('یادداشت') && !JSON.stringify(noNotes).includes('tags') && !noNotes.prefs && !noNotes.categories, 'انتخاب بخش‌ها: بدون یادداشت/دسته/تنظیمات')

// ——— رد ورودی‌های بد
const bad = (x, label) => ok(!parseBackup(typeof x === 'string' ? x : JSON.stringify(x), { defaultCatIds: D }).ok, label)
bad('', 'خالی رد می‌شود'); bad('not json', 'JSON خراب رد می‌شود'); bad({ app: 'other', format: 1, prefs: {} }, 'برنامهٔ دیگر رد می‌شود')
bad({ app: APP_ID, format: 99, prefs: {} }, 'نسخهٔ جدیدتر رد می‌شود'); bad({ app: APP_ID, format: 1 }, 'بدون هیچ بخشی رد می‌شود')
bad({ app: APP_ID, format: 1, treasury: { ayahs: 'x' } }, 'ساختار گنجینهٔ خراب رد می‌شود')
bad({ app: APP_ID, format: 1, treasury: { ayahs: Array.from({ length: 6237 }, (_, i) => ({ s: 1, n: 1 })) } }, 'گنجینهٔ بیش از ۶۲۳۶ آیه رد می‌شود')
const dirty = parseBackup(JSON.stringify({ app: APP_ID, format: 1, treasury: { surahs: [{ s: 0 }, { s: 115 }, { s: 3 }, { s: 3 }], ayahs: [{ s: 1, n: 8 }, { s: 1, n: 7 }, { s: 1, n: 7 }, { s: 2, n: 1.5 }, null, { s: 114, n: 6 }] } }), { defaultCatIds: D })
ok(dirty.ok && dirty.counts.surahs === 1 && dirty.counts.ayahs === 2 && dirty.skipped.ayahs === 4, 'رکوردهای نامعتبر/تکراری حذف می‌شوند (آیهٔ ۸ فاتحه، ۱٫۵، null، تکراری؛ ۱:۷ و ۱۱۴:۶ معتبر)')
const evil = parseBackup(JSON.stringify({ app: APP_ID, format: 1, prefs: { translation: '../../etc?x=1', reciter: 'a b', rate: 9, theme: 'neon', arabicSize: 9999, trSize: 'x', repeat: { mode: 'ayah', count: 1e9, from: -3, to: 5 }, __proto__: { x: 1 }, evil: 1 },
  treasury: { ayahs: [{ s: 2, n: 255, tags: ['ok', '<img src=x>', 'a'.repeat(40), 5], note: 'x'.repeat(5000) }] }, categories: { custom: [{ id: 'hope', name: 'تکراری پیش‌فرض' }, { id: 'c1', name: ' ' }, { id: 'c2', name: 'ن'.repeat(80) }, { id: '../x', name: 'بد' }] } }), { defaultCatIds: D })
ok(evil.ok && evil.data.prefs.translation === undefined && evil.data.prefs.reciter === undefined && evil.data.prefs.rate === undefined && evil.data.prefs.theme === undefined, 'تنظیمات مخرب: شناسهٔ مسیر/نرخ/تم نامعتبر حذف می‌شود')
ok(evil.data.prefs.arabicSize === 52 && evil.data.prefs.evil === undefined && evil.data.prefs.repeat.count === 3 && evil.data.prefs.repeat.from === 1, 'تنظیمات مخرب: اندازه محدود، کلید ناشناس حذف، repeat پاک‌سازی')
ok(evil.data.ayahs[0].tags.join() === 'ok' && evil.data.ayahs[0].note.length === 1000, 'برچسب بد حذف و یادداشت به ۱۰۰۰ نویسه بریده می‌شود')
ok(evil.data.cats.length === 1 && evil.data.cats[0].id === 'c2' && evil.data.cats[0].name.length === 24, 'دستهٔ تکراری پیش‌فرض/خالی/شناسهٔ بد حذف می‌شود')
ok(sanitizePrefs({ translation: 'fa.fooladvand', reciter: 'ar.alafasy.hafs' }).reciter === 'ar.alafasy.hafs', 'شناسهٔ edition معتبر پذیرفته می‌شود')

// ——— ادغام / جایگزینی
const data = parseBackup(JSON.stringify({ app: APP_ID, format: 1,
  treasury: { surahs: [{ s: 36, savedAt: 1 }, { s: 55, savedAt: 2 }], ayahs: [{ s: 2, n: 255, savedAt: 1, tags: ['calm', 'cX'], note: 'از فایل' }, { s: 3, n: 8, savedAt: 3, tags: ['cX'], note: '' }] },
  categories: { custom: [{ id: 'cX', name: 'دعا' }, { id: 'cNew', name: 'جدید' }] } }), { defaultCatIds: D }).data
const ex = { favs, customCats: cats }
const m = planImport(ex, data, 'merge', D)
const a255 = m.favs.find((f) => f.type === 'a' && f.n === 255)
ok(m.favs.length === 5 && a255.note === 'یادداشت' && a255.savedAt === 10, 'ادغام: یادداشت و زمان فعلی حفظ شد')
ok(a255.tags.sort().join() === 'cabc,calm,hope', 'ادغام: برچسب‌ها ترکیب شد و «دعا» (هم‌نام) به شناسهٔ موجود نگاشت شد')
ok(m.customCats.length === 2 && m.customCats.some((c) => c.id === 'cNew') && !m.customCats.some((c) => c.id === 'cX'), 'ادغام: دستهٔ هم‌نام تکرار نشد، دستهٔ تازه افزوده شد')
ok(m.favs.find((f) => f.n === 8 && f.s === 3).tags.join() === 'cabc', 'ادغام: برچسب آیهٔ تازه هم به شناسهٔ نگاشت‌شده تبدیل شد')
const rep = planImport(ex, data, 'replace', D)
ok(rep.favs.length === 4 && !rep.favs.some((f) => f.s === 94) && rep.customCats.map((c) => c.id).sort().join() === 'cNew,cX', 'جایگزینی: محتوای قبلی گنجینه و دسته‌ها حذف شد')
const onlyPrefs = planImport(ex, parseBackup(JSON.stringify({ app: APP_ID, format: 1, prefs: { theme: 'dark' } }), { defaultCatIds: D }).data, 'replace', D)
ok(onlyPrefs.favs.length === 3 && onlyPrefs.customCats.length === 1, 'فایل فقط-تنظیمات حتی در حالت جایگزینی به گنجینه دست نمی‌زند')
const orphan = planImport({ favs: [{ type: 'a', s: 1, n: 1, savedAt: 1, tags: ['gone'], note: '' }], customCats: [] }, data, 'merge', D)
ok(!orphan.favs.find((f) => f.s === 1).tags.includes('gone'), 'برچسب دستهٔ ناموجود پاک‌سازی می‌شود')

// ——— متن آیه
const t = { surah: 'بقره', n: 255, ar: 'اللَّهُ لَا إِلَٰهَ إِلَّا هُوَ', tr: 'خداست که معبودی جز او نیست', readUrl: 'https://x/quran/2?ayah=255', listenUrl: 'https://x/quran/2?ayah=255&play=1' }
const copy = ayahCopyText(t), share = ayahShareText(t)
ok(copy.includes('﴿ ' + t.ar + ' ﴾') && copy.includes(t.tr) && copy.includes('سوره بقره · آیه ۲۵۵') && copy.trim().endsWith(t.readUrl), 'متن کپی: آیه، ترجمه، مرجع فارسی‌شده، لینک')
ok(share.indexOf(t.ar) < share.indexOf('🌿 ترجمه') && share.indexOf('🌿 ترجمه') < share.indexOf(t.tr) && share.includes('🎧') && share.includes(t.listenUrl) && share.includes('📜') && share.includes('✦'), 'متن اشتراک: بخش عربی و فارسی جدا + نشان‌ها + دو لینک')
ok(!ayahShareText({ ...t, tr: '' }).includes('🌿'), 'بدون ترجمه، بخش ترجمه نمی‌آید')

// ——— متن
ok(faText('معبودى كه ي').trim() === 'معبودی که ی' && cleanText('﻿ا') === 'ا', 'faText و cleanText')

// ——— تایمر خواب (منطق خالص)
sleep.arm({ mode: 'ayah' }); ok(sleep.shouldStop({ ayah: 3, count: 7 }, {}) === true, 'خواب «پایان آیه»: می‌ایستد')
sleep.arm({ mode: 'surah' }); ok(sleep.shouldStop({ ayah: 3, count: 7, surah: 1 }, { surah: 1 }) === false && sleep.shouldStop({ ayah: 7, count: 7, surah: 1 }, null) === true, 'خواب «پایان سوره»: فقط در آیهٔ آخر')
let fired = 0; sleep.on('fire', () => fired++); sleep.arm({ minutes: 5 })
ok(sleep.mode === 'time' && sleep.remaining() > 290 && sleep.remaining() <= 300, 'خواب زمانی: ثانیه‌های باقی‌مانده'); sleep.fire(); ok(fired === 1 && sleep.mode === null, 'fire: یک‌بار، سپس تایمر پاک می‌شود')
sleep.clear()
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
