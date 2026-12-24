import { randomAyah, TOTAL_AYAHS } from '../js/data/random-ayah.js'
import { AYAH_COUNTS } from '../js/data/surah-static.js'
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? '✅ ' : '❌ ') + m) }
ok(TOTAL_AYAHS === 6236, 'مجموع آیات ۶۲۳۶')
ok(JSON.stringify(randomAyah(() => 0)) === '{"s":1,"n":1}', 'rng=0 → ۱:۱')
ok(JSON.stringify(randomAyah(() => 0.999999999)) === '{"s":114,"n":6}', 'rng→۱ → ۱۱۴:۶')
ok(JSON.stringify(randomAyah(() => 7 / TOTAL_AYAHS + 1e-9)) === '{"s":2,"n":1}', 'مرز سوره‌ها: آیهٔ ۸ کل = ۲:۱')
let valid = true; for (let i = 0; i < 5000; i++) { const r = randomAyah(); if (!(r.s >= 1 && r.s <= 114 && r.n >= 1 && r.n <= AYAH_COUNTS[r.s - 1])) valid = false }
ok(valid, '۵۰۰۰ نمونه همه معتبر')
ok(JSON.stringify(randomAyah(() => 0, { s: 1, n: 1 })) !== '{"s":1,"n":1}', 'تکرار پیاپی نمی‌شود')
console.log(`${pass} ✅ ${fail} ❌`); process.exit(fail ? 1 : 0)
