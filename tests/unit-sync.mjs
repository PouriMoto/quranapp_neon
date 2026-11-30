// تست واحد همگام‌سازی (S10): Core.gs واقعی (vm) + records + store + engine + client. node tests/unit-sync.mjs
import { createSyncServer } from './sync-server.mjs'
import * as R from '../js/sync/records.js'
import { SyncStore } from '../js/sync/store.js'
import { createEngine, PUSH_BATCH } from '../js/sync/engine.js'
import { createClient, SyncError, isServiceUrl } from '../js/sync/client.js'
import { DEFAULT_CATS } from '../js/state/categories.js'
import * as E from '../js/memorize/engine.js'
import { AYAH_COUNTS } from '../js/data/surah-static.js'
let pass = 0, fail = 0
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? '✅ ' : '❌ ') + m) }
const eq = (a, b) => JSON.stringify(a) === JSON.stringify(b)
const ID = 'abcdefghijklmnop12345678'

// ——— Core.gs
let now = 1_700_000_000_000
const srv = createSyncServer({ clock: () => now })
ok(srv.handle({ action: 'ping' }).ok === true, 'core: ping بدون کلید')
ok(srv.handle({ action: 'push', id: 'short', ops: [] }).error === 'bad_id' && srv.handle({ action: 'pull', id: 'x'.repeat(65) }).error === 'bad_id' && srv.handle({ action: 'pull', id: 'abcdefghijklmnop/../' }).error === 'bad_id', 'core: کلید نامعتبر رد می‌شود')
ok(srv.handle({ action: 'nope', id: ID }).error === 'bad_action' && srv.handle(null).error === 'bad_request', 'core: action/درخواست نامعتبر')
ok(srv.handle({ action: 'push', id: ID, ops: 'x' }).error === 'bad_ops' && srv.handle({ action: 'push', id: ID, ops: Array.from({ length: 501 }, () => ({})) }).error === 'too_many_ops', 'core: ops نامعتبر/بیش از ۵۰۰')
let r = srv.handle({ action: 'push', id: ID, ops: [
  { k: 'a:2:5', u: 100, v: { s: 2, n: 5, note: 'x' } }, { k: '../etc', u: 1, v: {} }, { k: 'a:2:6', u: 100 }, { k: 'a:2:7', u: 100, v: ['x'] },
  { k: 'a:2:8', u: 100, v: { note: 'y'.repeat(4000) } }, { k: 'a:2:9', u: -5, v: {} }, { k: 'zz', u: 1, v: {} }] })
ok(eq(r.results.map((x) => x.status), ['ok', 'bad', 'bad', 'bad', 'bad', 'bad', 'bad']), 'core: کلید/مقدار/اندازه/زمان نامعتبر → bad')
now += 10
r = srv.handle({ action: 'push', id: ID, ops: [{ k: 'a:2:5', u: 50, v: { s: 2, n: 5, note: 'old' } }, { k: 'a:2:5', u: 100, v: { s: 2, n: 5, note: 'tie' } }] })
ok(r.results[0].status === 'stale' && r.results[0].rec.v.note === 'x' && r.results[1].status === 'stale', 'core: LWW — قدیمی‌تر و هم‌زمان (tie) رد می‌شود و نسخهٔ سرور برمی‌گردد')
now += 10
r = srv.handle({ action: 'push', id: ID, ops: [{ k: 'a:2:5', u: 200, d: true }] }); ok(r.results[0].status === 'ok', 'core: tombstone جدیدتر پذیرفته می‌شود')
let pl = srv.handle({ action: 'pull', id: ID, since: 0 }); ok(pl.records.length === 1 && pl.records[0].d === true && pl.records[0].v === null, 'core: pull رکورد حذف‌شده با d:true')
now += 10
r = srv.handle({ action: 'push', id: ID, ops: [{ k: 'ps', u: now + 10 * 86400000, v: { newPerDay: 5 } }] })
pl = srv.handle({ action: 'pull', id: ID, since: 0 }); ok(pl.records.find((x) => x.k === 'ps').u <= now + 86400000, 'core: ساعت جلوافتادهٔ کلاینت به +۱ روز بریده می‌شود')
const sts = srv.rows(ID).map((x) => x.st); ok(new Set(sts).size === sts.length, 'core: st هر رکورد یکتاست')
// صفحه‌بندی pull
const id2 = 'pagingpagingpaging1234'
for (let b = 0; b < 3; b++) srv.handle({ action: 'push', id: id2, ops: Array.from({ length: 5 }, (_, i) => ({ k: `a:3:${b * 5 + i + 1}`, u: 10 + b * 5 + i, v: { s: 3 } })) })
let seen = [], cur = 0, pages = 0
for (;;) { const p = srv.handle({ action: 'pull', id: id2, since: cur, limit: 4 }); pages++; seen.push(...p.records.map((x) => x.k)); cur = p.next; if (!p.more) break }
ok(seen.length === 15 && new Set(seen).size === 15 && pages === 4, 'core: pull صفحه‌به‌صفحه (۱۵ رکورد، limit=۴) بدون تکرار/جاافتادگی')
ok(srv.handle({ action: 'pull', id: id2, since: cur }).records.length === 0 && srv.handle({ action: 'pull', id: id2, since: cur }).next === cur, 'core: pull بعد از آخرین نشانگر خالی')
ok(srv.handle({ action: 'pull', id: 'nobodynobodynobody12' }).records.length === 0, 'core: کلید ناشناس = خالی (برگه ساخته نمی‌شود)')
srv.ctx.QN_MAX_ROWS = 3
const id3 = 'capcapcapcapcapcap1234'
r = srv.handle({ action: 'push', id: id3, ops: [1, 2, 3, 4, 5].map((i) => ({ k: `a:4:${i}`, u: i, v: {} })) })
ok(eq(r.results.map((x) => x.status), ['ok', 'ok', 'ok', 'full', 'full']), 'core: سقف تعداد ردیف (full)')
srv.ctx.QN_MAX_ROWS = 20000
srv.handle({ action: 'wipe', id: id2 }); ok(srv.handle({ action: 'pull', id: id2, since: 0 }).records.length === 0 && srv.handle({ action: 'pull', id: ID, since: 0 }).records.length > 0, 'core: wipe فقط همان کلید را پاک می‌کند')
ok(srv.ctx.QN_KEY_RE.source === R.KEY_RE.source && srv.ctx.QN_ID_RE.source === R.ID_RE.source && srv.ctx.QN_MAX_JSON === R.MAX_JSON, 'همخوانی الگوها: سرور = کلاینت')
ok(eq(R.DEFAULT_CAT_IDS ?? DEFAULT_CATS.map((c) => c.id), DEFAULT_CATS.map((c) => c.id)) && R.parseRemote({ k: 'c:hope', u: 5, v: { name: 'x' } }) === null && R.parseRemote({ k: 'c:' + DEFAULT_CATS[3].id, u: 5, v: { name: 'x' } }) === null, 'دستهٔ پیش‌فرض همگام نمی‌شود (همخوان با categories.js)')

// ——— records
ok(R.parseRemote({ k: 'a:2:300', u: 5, v: {} }) === null && R.parseRemote({ k: 'a:2:286', u: 5, v: {} }) !== null && R.parseRemote({ k: 'a:115:1', u: 5, v: {} }) === null, 'parse: آیهٔ خارج از محدودهٔ سوره')
ok(R.parseRemote({ k: 'a:2:5', u: 'x', v: {} }) === null && R.parseRemote({ k: 'a:2:5', u: 5e12, v: {} }) === null && R.parseRemote({ k: 'a:2:5', u: 5, v: 'str' }) === null && R.parseRemote(null) === null, 'parse: u/v نامعتبر')
let p = R.parseRemote({ k: 'a:2:5', u: 9, v: { savedAt: 7, tags: ['hope', '<x>', 'hope', 5], note: '  hi  ' } })
ok(eq(p.value, { type: 'a', s: 2, n: 5, savedAt: 7, tags: ['hope'], note: 'hi' }), 'parse: ayah — برچسب نامعتبر/تکراری حذف، یادداشت trim')
p = R.parseRemote({ k: 'a:2:5', u: 9, v: { note: 'z'.repeat(2000) } }); ok(p.value.note.length === 1000 && p.value.savedAt === 9, 'parse: یادداشت ≤۱۰۰۰ و savedAt پیش‌فرض u')
ok(R.parseRemote({ k: 'a:2:5', u: 9, d: true }).del === true, 'parse: tombstone')
p = R.parseRemote({ k: 'm:2:5', u: 9, v: { box: 99, due: 5, last: 4, reps: 2, lapses: 0 } }); ok(p.value.mk === '2:5' && p.value.rec.box === E.MAX_BOX, 'parse: mem — box کلَمپ')
ok(R.parseRemote({ k: 'm:2:5', u: 9, v: { box: 1, reps: 0 } }) === null, 'parse: mem بدون reps معتبر رد می‌شود')
ok(R.parseRemote({ k: 'p:2:5:3', u: 9, v: {} }) === null && eq(R.parseRemote({ k: 'p:2:3:5', u: 9, v: {} }).value, { s: 2, from: 3, to: 5 }), 'parse: بازهٔ معکوس رد، معتبر پذیرفته')
p = R.parseRemote({ k: 'ps', u: 9, v: { newPerDay: 999, listen: 3, autoPlay: false, cue: 'x', evil: 1 } }); ok(p.value.newPerDay === 30 && p.value.autoPlay === false && p.value.cue === true && !('evil' in p.value), 'parse: ps — محدودهٔ مجاز و حذف فیلد اضافه')
ok(R.parseRemote({ k: 'c:abc', u: 9, v: { name: '   ' } }) === null && R.parseRemote({ k: 'c:abc', u: 9, v: { name: 'x'.repeat(40) } }).value.name.length === 24, 'parse: دسته — نام خالی رد، ≤۲۴')
const snap = R.snapshot({ favs: [{ type: 'a', s: 2, n: 5, savedAt: 1000, tags: ['hope'], note: 'n' }, { type: 's', s: 3, savedAt: 2000 }], mem: { '2:5': { box: 1, due: 9, last: 3000, reps: 1, lapses: 0 } }, plan: { ...E.DEFAULT_PLAN, items: [{ s: 2, from: 1, to: 3 }] }, cats: [{ id: 'c1', name: 'x' }] }, 5000)
ok(snap.length === 5 && snap.find((x) => x.key === 'a:2:5').u === 1000 && snap.find((x) => x.key === 'm:2:5').u === 3000 && snap.find((x) => x.key === 'p:2:1:3').u === 5000 && !snap.some((x) => x.key === 'ps'), 'snapshot: ساعت طبیعی؛ ps پیش‌فرض ارسال نمی‌شود')
ok(R.snapshot({ favs: [], mem: {}, plan: { ...E.DEFAULT_PLAN, newPerDay: 9 }, cats: [] }, 1).some((x) => x.key === 'ps'), 'snapshot: ps غیرپیش‌فرض ارسال می‌شود')
ok(eq(R.diffMem({ '2:1': { box: 1 }, '2:2': { box: 1 } }, { '2:1': { box: 2 }, '2:3': { box: 0 } }).map((c) => [c.key, c.value === null]), [['m:2:1', false], ['m:2:3', false], ['m:2:2', true]]), 'diffMem: تغییر/افزودن/حذف')
ok(eq(R.diffPlan({ ...E.DEFAULT_PLAN, items: [{ s: 2, from: 5, to: 5 }] }, { ...E.DEFAULT_PLAN, items: [{ s: 2, from: 4, to: 5 }], listen: 4 }).map((c) => [c.key, c.value === null]), [['p:2:4:5', false], ['p:2:5:5', true], ['ps', false]]), 'diffPlan: بازه و تنظیمات')
ok(eq(R.diffCats([{ id: 'a', name: 'x' }, { id: 'b', name: 'y' }], [{ id: 'a', name: 'x2' }]).map((c) => [c.key, c.value === null]), [['c:a', false], ['c:b', true]]), 'diffCats')

// ——— store
const mk = (t) => { let n = t; const s = new SyncStore({ now: () => n }); s.setNow = (x) => { n = x }; return s }
let s = mk(1000)
const u1 = s.touch('a:2:5', { x: 1 }), u2 = s.touch('a:2:5', { x: 2 }); ok(u2 === u1 + 1 && s.pendingCount === 1 && s.outbox['a:2:5'].v.x === 2, 'store: ادغام صف و u یکنواخت در یک میلی‌ثانیه')
s.setNow(500); ok(s.touch('a:2:5', { x: 3 }) === u2 + 1, 'store: ساعت عقب‌افتاده، u را کم نمی‌کند')
s = mk(1000); s.touch('a:1:1', {}); s.touch('a:1:2', null); const b = s.batch(10); ok(b.length === 2 && b[1].d === true && !('v' in b[1]), 'store: batch و tombstone')
s.ack('a:1:1', b[0].u - 1); ok(s.has('a:1:1'), 'store: ack با u اشتباه (تغییر مجدد) صف را نگه می‌دارد'); s.ack('a:1:1', b[0].u); ok(!s.has('a:1:1'), 'store: ack درست')
s.accept('a:1:2', 99999); ok(!s.has('a:1:2') && s.clockOf('a:1:2') === 99999, 'store: accept صف را پاک و ساعت را تنظیم می‌کند')
let saved = null; const s2 = new SyncStore({ load: async () => saved, save: async (x) => { saved = JSON.parse(JSON.stringify(x)) }, now: () => 1000 }); await s2.init(); s2.touch('a:1:1', { q: 1 }); s2.setCursor(77); await s2.flush()
const s3 = await new SyncStore({ load: async () => saved }).init(); ok(s3.cursor === 77 && s3.has('a:1:1') && s3.clockOf('a:1:1') > 0, 'store: ذخیره و بارگذاری پایدار')
ok((await new SyncStore({ load: async () => ({ clock: 5, outbox: 'x', cursor: 'q' }) }).init()).pendingCount === 0, 'store: دادهٔ خراب = شروع تمیز')

// ——— دستگاه شبیه‌سازی‌شده (adapters روی حالت حافظه‌ای)
function device(name, id, t0) {
  let t = t0
  const L = { favs: new Map(), mem: {}, plan: { ...E.DEFAULT_PLAN, items: [] }, cats: [] }
  const store = new SyncStore({ now: () => t })
  const client = { push: async (ops) => { if (dev.offline) throw new SyncError('network', 'x'); return srv.handle({ action: 'push', id, ops }) }, pull: async (since, limit) => { if (dev.offline) throw new SyncError('network', 'x'); return srv.handle({ action: 'pull', id, since, limit }) } }
  const adapters = {
    read: () => ({ favs: [...L.favs.values()], mem: L.mem, plan: L.plan, cats: L.cats }),
    apply(ch) {
      const g = R.groupChanges(ch)
      for (const { key, rec } of g.favPut) L.favs.set(key, rec); for (const k of g.favDel) L.favs.delete(k)
      Object.assign(L.mem, g.memPut); for (const k of g.memDel) delete L.mem[k]
      L.plan.items = L.plan.items.filter((it) => !g.rangeDel.some((d) => d.s === it.s && d.from === it.from && d.to === it.to)); for (const it of g.rangePut) if (!L.plan.items.some((x) => x.s === it.s && x.from === it.from && x.to === it.to)) L.plan.items.push(it)
      if (g.settings) Object.assign(L.plan, g.settings)
      L.cats = L.cats.filter((c) => !g.catDel.includes(c.id)); for (const c of g.catPut) { const i = L.cats.findIndex((x) => x.id === c.id); i >= 0 ? (L.cats[i] = c) : L.cats.push(c) }
    },
  }
  const engine = createEngine({ store, client, adapters, now: () => t })
  // «تغییر محلی» مثل hookهای state: ابتدا حالت، سپس store.touch
  const dev = { name, L, store, engine, offline: false, tick: (ms = 1000) => { t += ms; now = Math.max(now, t) }, sync: () => engine.sync(),
    fav(s, n, extra = {}) { const f = { type: 'a', s, n, savedAt: t, tags: [], note: '', ...extra }; L.favs.set(`a:${s}:${n}`, f); store.touch(`a:${s}:${n}`, { s, n, savedAt: f.savedAt, tags: f.tags, note: f.note }) },
    unfav(s, n) { L.favs.delete(`a:${s}:${n}`); store.touch(`a:${s}:${n}`, null) },
    card(s, n, box) { const rec = { box, due: t + 1000, last: t, reps: 1, lapses: 0 }; L.mem[`${s}:${n}`] = rec; store.touch(`m:${s}:${n}`, rec) },
    range(s, from, to) { L.plan.items.push({ s, from, to }); store.touch(`p:${s}:${from}:${to}`, { s, from, to }) } }
  return dev
}
now = 1_800_000_000_000
const A = device('A', ID + 'A', now), B = device('B', ID + 'A', now) // همان کلید
A.fav(2, 153, { tags: ['hope'], note: 'اول' }); A.card(2, 255, 2); A.range(108, 1, 3)
let o = await A.sync(); ok(o.pushed === 3 && A.store.pendingCount === 0, 'engine: ارسال صف')
o = await B.sync(); ok(B.L.favs.has('a:2:153') && B.L.favs.get('a:2:153').note === 'اول' && B.L.mem['2:255'].box === 2 && B.L.plan.items.length === 1 && o.applied === 3, 'engine: دستگاه دوم همه را دریافت و اعمال می‌کند')
o = await B.sync(); ok(o.applied === 0 && o.pushed === 0, 'engine: همگام‌سازی دوباره بی‌تغییر (idempotent)')
o = await A.sync(); ok(o.applied === 0 && o.pushed === 0, 'engine: رکوردهای خودم برنمی‌گردند')
// ویرایش یادداشت در B → A
B.tick(); B.fav(2, 153, { tags: ['hope', 'calm'], note: 'ویرایش‌شده', savedAt: A.L.favs.get('a:2:153').savedAt }); await B.sync(); await A.sync()
ok(A.L.favs.get('a:2:153').note === 'ویرایش‌شده' && eq(A.L.favs.get('a:2:153').tags, ['hope', 'calm']), 'engine: ویرایش یادداشت/دسته به دستگاه دیگر می‌رسد')
// حذف
A.tick(); A.unfav(2, 153); await A.sync(); await B.sync(); ok(!B.L.favs.has('a:2:153'), 'engine: حذف (tombstone) منتقل می‌شود')
// تضاد: هر دو کارت را آفلاین تغییر می‌دهند؛ دیرتر برنده است
A.offline = B.offline = true
A.tick(); A.card(2, 255, 3); B.tick(2000); B.card(2, 255, 4)
try { await A.sync(); ok(false, 'آفلاین باید خطا بدهد') } catch (e) { ok(e.kind === 'network' && A.store.pendingCount === 1, 'engine: آفلاین → خطا و صف حفظ می‌شود') }
A.offline = B.offline = false
await A.sync(); await B.sync(); await A.sync()
ok(A.L.mem['2:255'].box === 4 && B.L.mem['2:255'].box === 4, 'engine: تضاد هم‌زمان — نسخهٔ جدیدتر (B) در هر دو')
// ساعت دستگاه A عقب است → نسخهٔ A رد می‌شود، نسخهٔ سرور اعمال می‌شود
A.offline = false
A.store.setNow = undefined
// مسیر حفظ: اجتماع
A.offline = B.offline = true
A.tick(); A.range(2, 1, 5); B.tick(); B.range(3, 1, 7)
A.offline = B.offline = false
await A.sync(); await B.sync(); await A.sync()
const ranges = (d) => d.L.plan.items.map((x) => `${x.s}:${x.from}-${x.to}`).sort().join()
ok(ranges(A) === ranges(B) && A.L.plan.items.length === 3, 'engine: بازه‌های مسیر حفظ از دو دستگاه اجتماع می‌شوند ' + ranges(A))
A.tick(); A.L.plan.items = A.L.plan.items.filter((x) => x.s !== 108); A.store.touch('p:108:1:3', null); await A.sync(); await B.sync(); ok(!B.L.plan.items.some((x) => x.s === 108), 'engine: حذف بازه منتقل می‌شود')
// رکورد نامعتبر از سرور
srv.handle({ action: 'push', id: ID + 'A', ops: [{ k: 'a:2:5', u: now + 99999, v: { savedAt: 5, tags: ['<script>'], note: 'ok' } }] })
srv.tabs.get(ID + 'A').push({ k: 'a:2:5000', u: now + 5, st: now + 999999, d: false, v: '{"x":1}' }) // ردیف دستکاری‌شدهٔ مستقیم
o = await B.sync(); ok(o.invalid === 1 && B.L.favs.get('a:2:5').tags.length === 0 && !B.L.favs.has('a:2:5000'), 'engine: رکورد نامعتبر شمرده و دور ریخته می‌شود؛ برچسب مخرب پاک')
// اتصال دستگاه سوم با داده‌های محلی پیش از اتصال (reconcile)
const C = device('C', ID + 'A', now + 100000)
C.L.favs.set('a:9:9', { type: 'a', s: 9, n: 9, savedAt: now - 5000, tags: [], note: 'قدیمی' }); C.L.mem['9:1'] = { box: 1, due: 1, last: now - 1000, reps: 1, lapses: 0 }
ok(C.engine.reconcile() === 2, 'engine: reconcile داده‌های محلیِ بی‌ساعت را وارد صف می‌کند')
ok(C.engine.reconcile() === 0, 'engine: reconcile دوباره = ۰')
await C.sync(); await A.sync()
ok(C.L.plan.items.length === 2 && C.L.favs.has('a:2:5') && A.L.favs.has('a:9:9') && A.L.mem['9:1'], 'engine: اتصال دستگاه سوم — ادغام دوطرفه')
// ساعت عقب‌مانده: A با ساعت خیلی قدیمی تغییر می‌دهد ولی u از ساعت دیده‌شده بزرگ‌تر می‌ماند
const D = device('D', ID + 'A', 1000); await D.sync()
D.fav(2, 5, { note: 'از ساعت عقب' }); await D.sync()
ok(srv.rows(ID + 'A').find((x) => x.k === 'a:2:5').v.includes('از ساعت عقب') , 'engine: ساعت عقب‌افتاده ولی u بر پایهٔ ساعتِ دیده‌شده است (تغییر اعمال شد)')
// پیام‌های بزرگ: >۲۰۰ تغییر → چند دسته؛ >۱۰۰۰ رکورد → چند صفحهٔ pull
const big = device('big', 'bigbigbigbigbigbig1234', now)
for (let s = 2; s <= 6; s++) for (let n = 1; n <= 150; n++) { const rec = { box: 1, due: 5, last: now + s * 1000 + n, reps: 1, lapses: 0 }; big.L.mem[`${s}:${n}`] = rec; big.store.touch(`m:${s}:${n}`, rec) }
ok(big.store.pendingCount === 750 && PUSH_BATCH === 200, 'engine: ۷۵۰ تغییر در صف')
const pushes = []; const origHandle = srv.handle; srv.handle = (q) => { pushes.push(q.action + ':' + (q.ops?.length ?? q.limit)); return origHandle(q) }
o = await big.sync(); ok(o.pushed === 750 && pushes.filter((x) => x.startsWith('push')).join() === 'push:200,push:200,push:200,push:150', 'engine: ارسال در دسته‌های ۲۰۰تایی ' + pushes.filter((x) => x.startsWith('push')))
srv.handle = origHandle
const big2 = device('big2', 'bigbigbigbigbigbig1234', now); const pulls = []; srv.handle = (q) => { if (q.action === 'pull') pulls.push(q.limit); return origHandle(q) }
for (let n = 151; n <= 286; n++) { /* پر کردن بیش از ۱۰۰۰ با سوره‌های دیگر */ }
for (let s = 7; s <= 12; s++) for (let n = 1; n <= 150; n++) { const rec = { box: 1, due: 5, last: now + s * 1000 + n, reps: 1, lapses: 0 }; big.L.mem[`${s}:${n}`] = rec; big.store.touch(`m:${s}:${n}`, rec) }
srv.handle = origHandle; await big.sync(); srv.handle = (q) => { if (q.action === 'pull') pulls.push(q.limit); return origHandle(q) }
o = await big2.sync(); srv.handle = origHandle
const expectCards = AYAH_COUNTS.slice(1, 12).reduce((a, c) => a + Math.min(150, c), 0)
ok(Object.keys(big2.L.mem).length === expectCards && o.invalid === 1650 - expectCards && pulls.length === 2, 'engine: ۱۶۵۰ رکورد در دو صفحهٔ pull؛ کارت‌های خارج از محدودهٔ سوره رد می‌شوند ' + expectCards)
ok(big2.store.cursor > 0, 'engine: نشانگر دریافت پیش رفت')
// آفلاین وسط ارسال: بخشی ارسال می‌شود و بقیه می‌ماند
const flaky = device('flaky', 'flakyflakyflakyfl1234', now); for (let i = 1; i <= 300; i++) flaky.card(3, i, 1)
let calls = 0; srv.handle = (q) => { if (q.action === 'push' && ++calls === 2) throw new SyncError('network', 'قطع'); return origHandle(q) }
try { await flaky.sync(); ok(false, 'باید خطا بدهد') } catch { ok(flaky.store.pendingCount === 100, 'engine: قطع شدن در دستهٔ دوم — ۱۰۰ تغییر در صف می‌ماند') }
srv.handle = origHandle; o = await flaky.sync(); ok(o.pushed === 100 && flaky.store.pendingCount === 0, 'engine: ادامه بعد از قطع')
// single-flight
const sf = device('sf', 'singleflightsingle123', now); sf.card(1, 1, 1); const [p1, p2] = [sf.sync(), sf.sync()]; ok(p1 === p2, 'engine: دو sync هم‌زمان = یک اجرا'); await p1

// ——— client
const okFetch = (body, init = {}) => async () => ({ ok: init.ok ?? true, status: init.status ?? 200, text: async () => (typeof body === 'string' ? body : JSON.stringify(body)) })
const kind = async (fn) => { try { await fn(); return 'none' } catch (e) { return e instanceof SyncError ? e.kind : 'other' } }
ok(await kind(() => createClient({ url: 'u', id: ID, fetchImpl: async () => { throw new TypeError('x') } }).ping()) === 'network', 'client: خطای شبکه')
ok(await kind(() => createClient({ url: 'u', id: ID, fetchImpl: okFetch('x', { ok: false, status: 500 }) }).ping()) === 'http', 'client: HTTP 500')
ok(await kind(() => createClient({ url: 'u', id: ID, fetchImpl: okFetch('<html>login</html>') }).ping()) === 'format', 'client: پاسخ HTML (دسترسی Anyone نیست)')
ok(await kind(() => createClient({ url: 'u', id: ID, fetchImpl: okFetch({ ok: false, error: 'bad_id' }) }).ping()) === 'server', 'client: ok:false سرور')
let seenInit; await createClient({ url: 'https://x', id: ID, fetchImpl: async (u, init) => { seenInit = init; return { ok: true, status: 200, text: async () => '{"ok":true}' } } }).push([{ k: 'ps', u: 1, v: {} }])
ok(seenInit.method === 'POST' && seenInit.headers['content-type'].startsWith('text/plain') && seenInit.credentials === 'omit' && JSON.parse(seenInit.body).action === 'push' && JSON.parse(seenInit.body).id === ID, 'client: POST ساده (text/plain، بدون کوکی)')
ok(isServiceUrl('https://script.google.com/macros/s/AKfycbxABCDEFG123456/exec') && isServiceUrl('https://script.google.com/a/macros/example.com/s/AKfycbxABCDEFG123456/exec') && !isServiceUrl('http://script.google.com/macros/s/AKfycbxABCDEFG123456/exec') && !isServiceUrl('https://evil.com/macros/s/AKfycbxABCDEFG123456/exec') && !isServiceUrl('https://script.google.com/macros/s/AKfycbxABCDEFG123456/dev') && !isServiceUrl('https://script.google.com.evil.com/macros/s/AKfycbxABCDEFG123456/exec') && !isServiceUrl(''), 'client: فقط آدرس Web App گوگل پذیرفته می‌شود')
console.log(`\n${pass} passed, ${fail} failed`); setTimeout(() => process.exit(fail ? 1 : 0), 400)
