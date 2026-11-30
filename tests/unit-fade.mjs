// S15: محو تدریجی (خالص) و افزودن بازه به مسیر. node tests/unit-fade.mjs
import * as F from '../js/memorize/fade.js'
import * as E from '../js/memorize/engine.js'
let pass = 0, fail = 0
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? '✅ ' : '❌ ') + m) }
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const W = 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ'.split(' ')
ok(F.splitWords('  الف   ب\nج ').length === 3 && F.splitWords('').length === 0 && F.splitWords(null).length === 0, 'splitWords')
ok(F.defaultLevel('new') === 'light' && F.defaultLevel('review', { box: 0 }) === 'half' && F.defaultLevel('review', { box: 1 }) === 'half' && F.defaultLevel('review', { box: 2 }) === 'letters' && F.defaultLevel('review', { box: 3 }) === 'letters' && F.defaultLevel('review', { box: 5 }) === 'none', 'سطح پیش‌فرض بر پایهٔ نوع/جعبه')
ok(F.defaultLevel('new', null, true) === 'light' && F.defaultLevel('review', { box: 5 }, true) === 'letters' && F.defaultLevel('review', undefined) === 'half', 'retry یک پله آسان‌تر؛ رکورد نبود = جعبه ۰')
ok(F.stepLevel('light', -1) === 'light' && F.stepLevel('none', 1) === 'none' && F.stepLevel('light', 1) === 'half' && F.stepLevel('letters', 1) === 'none', 'stepLevel کلَمپ')
const o1 = F.fadeOrder('2:255', 10), o2 = F.fadeOrder('2:255', 10), o3 = F.fadeOrder('2:256', 10)
ok(eq(o1, o2) && !eq(o1, o3) && eq([...o1].sort((a, b) => a - b), [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]), 'fadeOrder: جایگشتِ پایدار و وابسته به کلید')
const h = (lv, n = 10) => F.hiddenIndices('2:255', n, lv)
ok(h('light').size === 3 && h('half').size === 6 && h('letters').size === 10 && h('none').size === 10, 'تعداد کلمات محو: ۳۰٪ / ۶۰٪ / همه')
ok([...h('light')].every((i) => h('half').has(i)), 'سطح بالاتر ⊇ سطح پایین‌تر (ثبات)')
ok(F.hiddenIndices('x', 1, 'light').size === 1 && F.hiddenIndices('x', 2, 'light').size === 1 && F.hiddenIndices('x', 0, 'half').size === 0, 'حداقل یک کلمه محو؛ آیهٔ بی‌کلمه امن')
ok(F.firstLetter('ٱللَّهِ') === 'ٱ' && F.firstLetter('بِسْمِ') === 'بِ' && F.firstLetter('') === '', 'firstLetter با اعراب همراه')
let v = F.fadeView(W, '1:1', 'half'); ok(v.length === 4 && v.filter((x) => x.state === 'hidden').length === 3 && v.filter((x) => x.state === 'shown').length === 1 && v.filter((x) => x.state === 'hidden').every((x) => x.text === ''), 'fadeView: متن کلمهٔ محو نشت نمی‌کند')
const hid = v.find((x) => x.state === 'hidden').i
v = F.fadeView(W, '1:1', 'half', new Set([hid])); ok(v[hid].state === 'revealed' && v[hid].text === W[hid], 'fadeView: کلمهٔ لمس‌شده آشکار می‌شود')
v = F.fadeView(W, '1:1', 'letters'); ok(v.every((x) => x.state === 'letter' && x.text === F.firstLetter(W[x.i]) && x.len >= 1), 'سطح letters: فقط حرف اول')
v = F.fadeView(W, '1:1', 'none'); ok(v.every((x) => x.state === 'hidden'), 'سطح none: همه محو')
ok(F.fadeView(W, '1:1', 'light').every((x, i) => x.state === 'shown' ? x.text === W[i] : x.text === ''), 'کلمات نمایان سر جای خودشان‌اند')
// طرح و پلن
ok(E.DEFAULT_PLAN.fade === true && E.DEFAULT_PLAN.prev === true, 'DEFAULT_PLAN: fade/prev روشن')
let p = E.sanitizePlan({ fade: false, prev: 'x', items: [] }); ok(p.fade === false && p.prev === true, 'sanitizePlan: بولی معتبر؛ نامعتبر → پیش‌فرض')
ok(E.sanitizePlan({ newPerDay: 3, items: [] }).fade === true, 'پلن قدیمی (بدون fade) = روشن (سازگار با رکوردهای پیشین)')
const cnt = (s) => [7, 286, 200][s - 1] ?? 286
const P = (items) => ({ ...E.DEFAULT_PLAN, items })
let r = E.addRangeToPlan(P([]), 1, 1, 7, cnt); ok(r.status === 'added' && eq(r.plan.items, [{ s: 1, from: 1, to: 7 }]), 'addRange: کل سوره')
ok(E.addRangeToPlan(r.plan, 1, 2, 5, cnt).status === 'exists', 'addRange: پوشش‌داده‌شده = exists')
r = E.addRangeToPlan(P([{ s: 2, from: 1, to: 5 }, { s: 2, from: 10, to: 12 }]), 2, 6, 9, cnt); ok(eq(r.plan.items, [{ s: 2, from: 1, to: 12 }]), 'addRange: بازهٔ واسط دو بازه را ادغام می‌کند')
r = E.addRangeToPlan(P([{ s: 2, from: 3, to: 4 }]), 2, 1, 10, cnt); ok(eq(r.plan.items, [{ s: 2, from: 1, to: 10 }]), 'addRange: بازهٔ بزرگ‌تر بازهٔ داخلی را می‌بلعد')
r = E.addRangeToPlan(P([{ s: 3, from: 1, to: 2 }]), 2, 1, 5, cnt); ok(r.plan.items.length === 2, 'addRange: سورهٔ دیگر جدا')
ok(['invalid'].every((x) => E.addRangeToPlan(P([]), 1, 5, 2, cnt).status === x && E.addRangeToPlan(P([]), 1, 1, 8, cnt).status === x && E.addRangeToPlan(P([]), 0, 1, 1, cnt).status === x && E.addRangeToPlan(P([]), 1, 1.5, 3, cnt).status === x), 'addRange: نامعتبر')
ok(E.addRangeToPlan(P(Array.from({ length: 114 }, (_, i) => ({ s: 2, from: i * 2 + 1, to: i * 2 + 1 }))), 3, 1, 2, cnt).status === 'full', 'addRange: سقف ۱۱۴')
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
