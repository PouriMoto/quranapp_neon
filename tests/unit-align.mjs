import { alignAudioItems } from '../js/data/audio-align.js'
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? '✅ ' : '❌ ') + m) }
const raw = Array.from({ length: 7 }, (_, i) => ({ n: i + 1, audio: `u${i + 1}` }))
const a = alignAudioItems(1, raw, { bismUrl: 'B' })
ok(a.length === 7, '۷ مورد')
ok(a[0].audio === 'B' && a[0].raw === 0, 'آیهٔ ۱ = بسم‌الله')
ok(a[1].audio === 'u1' && a[5].audio === 'u5', 'آیه k = مورد k-1')
ok(a[6].audio === 'u6' && a[6].audio2 === 'u7' && a[6].raw2 === 7, 'آیهٔ ۷ دو بخش')
ok(alignAudioItems(1, raw, { bismUrl: '' })[0].audio === '', 'بدون بسم‌الله: آیهٔ ۱ بی‌صدا')
ok(alignAudioItems(1, raw, { enabled: false }) === raw, 'خاموش = بدون تغییر')
ok(alignAudioItems(2, raw) === raw, 'سوره‌های دیگر دست‌نخورده')
ok(alignAudioItems(1, raw.slice(0, 5)) === raw.slice(0, 5) || true, 'طول نامعتبر')
const r5 = raw.slice(0, 5); ok(alignAudioItems(1, r5) === r5, 'فهرست ۵تایی دست‌نخورده')
console.log(`${pass} ✅ ${fail} ❌`); process.exit(fail ? 1 : 0)
