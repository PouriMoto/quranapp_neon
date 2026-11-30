// مربی حفظ: داشبورد (مسیر، آمار، پیش‌بینی) ← جلسه (شنیدن ← یادآوری ← ارزیابی) ← خلاصه. منطق در memorize/engine.js.
import { h, icon } from '../lib/dom.js'
import { fa, faText, cleanText } from '../lib/format.js'
import { CONFIG } from '../config.js'
import { loadSurahs, surahByN } from '../data/surahs.js'
import { ensureAyahs } from '../data/quran.js'
import { AYAH_COUNTS } from '../data/surah-static.js'
import { getPrefs } from '../state/prefs.js'
import { getMem, setMem, getPlan, setPlan, getLog, setLog } from '../state/memory.js'
import * as E from '../memorize/engine.js'
import { player } from '../player/player.js'
import { playSingle, playAyah } from '../player/quran-audio.js'
import { openSheet } from '../ui/sheet.js'
import { confirmDialog } from '../ui/confirm.js'
import { toast } from '../ui/toast.js'
import { href } from '../app/router.js'
import { onSyncApplied } from '../sync/service.js'
import { defaultLevel, stepLevel, splitWords, fadeView, FADE_LEVELS } from '../memorize/fade.js'

const RATING_UI = [['again', 'نتوانستم', 'x'], ['hard', 'سخت بود', 'repeat-1'], ['good', 'یاد دارم', 'check']]
const DAY_NAMES = ['اکنون', 'فردا']

export async function mount(root) {
  await loadSurahs()
  let alive = true, session = null, mem = getMem(), plan = getPlan(), log = getLog()
  const ctl = new AbortController(), texts = new Map()
  let offAudio = null, savedRepeat = null
  const host = h('div', { class: 'mem' }); root.append(host)

  // ——— متن و صوت
  const textFor = (s, n) => {
    const k = s + ':' + n
    if (!texts.has(k)) {
      const tr = getPrefs().translation
      texts.set(k, Promise.all([ensureAyahs(CONFIG.ARABIC_EDITION, s, n, ctl.signal).catch(() => []), ensureAyahs(tr, s, n, ctl.signal).catch(() => [])])
        .then(([ar, t]) => ({ ar: cleanText(ar.find((x) => x.n === n)?.text ?? ''), tr: faText(t.find((x) => x.n === n)?.text ?? '') })))
    }
    return texts.get(k)
  }
  const restoreRepeat = () => { offAudio?.(); offAudio = null; if (savedRepeat) { player.setRepeat(savedRepeat); savedRepeat = null } }
  function listen(s, n, times, onDone) {
    restoreRepeat()
    const p = getPrefs()
    savedRepeat = { ...p.repeat, count: p.repeat.count || Infinity }
    player.setRepeat({ mode: times > 1 ? 'ayah' : 'off', count: times, from: 1, to: 1 })
    let ended = 0
    const on = () => { if (++ended >= times) { setTimeout(() => alive && onDone?.(), 400) } }
    player.audio.addEventListener('ended', on); offAudio = () => player.audio.removeEventListener('ended', on)
    return playSingle(s, n)
  }
  // داده‌های رسیده از همگام‌سازی: نسخهٔ حافظه‌ای را تازه کن (تا ذخیرهٔ بعدی جلسه آن‌ها را بازنویسی نکند)؛ وسط جلسه فقط داده، نه رسم دوباره
  const offSync = onSyncApplied(() => { if (!alive) return; mem = getMem(); plan = getPlan(); if (!session) dashboard() })
  const cleanup = () => { alive = false; offSync?.(); ctl.abort(); restoreRepeat(); if (player.current?.single) player.pause() }

  const save = () => { setMem(mem); setPlan(plan); setLog(log) }
  const name = (s) => surahByN(s)?.fa ?? `سوره ${fa(s)}`

  // ——— داشبورد
  function dashboard() {
    restoreRepeat(); session = null
    const now = Date.now(), c = E.counts(mem, now), f = E.forecast(mem, now, 7), done = E.learnedToday(log, now)
    const due = E.dueKeys(mem, now).length, left = Math.max(0, plan.newPerDay - done), avail = E.nextNew(plan, mem, plan.newPerDay).length
    const total = E.totalInPlan(plan), started = plan.items.reduce((a, it) => a + E.planProgress(it, mem, now).started, 0)
    const max = Math.max(1, ...f)
    const tile = (k, label, cls) => h('div', { class: 'mem-tile ' + cls, dataset: { stat: k } }, h('b', null, fa(c[k])), h('span', null, label))
    host.replaceChildren(
      h('section', { class: 'mem-hero' },
        h('h2', null, 'مربی حفظ'),
        h('p', { class: 'note' }, due ? `${fa(due)} آیه آمادهٔ مرور است.` : (total ? 'مرور عقب‌افتاده‌ای ندارید؛ هر وقت خواستید ادامه دهید.' : 'یک مسیر بسازید تا مربی آیه‌ها را به‌تدریج به شما بسپارد.')),
        h('div', { class: 'row-actions' },
          h('button', { type: 'button', class: 'btn', dataset: { act: 'start' }, disabled: !due && !(left && avail), onclick: () => start() }, icon('play', 18), due || (left && avail) ? 'شروع جلسه' : 'فعلاً کاری نیست'),
          due ? h('button', { type: 'button', class: 'btn secondary', dataset: { act: 'review-only' }, onclick: () => start('review') }, 'فقط مرور') : null),
        h('p', { class: 'note', dataset: { role: 'today' } }, `امروز: ${fa(done)} آیهٔ تازه از ${fa(plan.newPerDay)}`)),
      h('section', { class: 'mem-tiles', 'aria-label': 'وضعیت آیه‌ها' }, tile('learning', STATUS_FA.learning, 'status--learning'), tile('review', STATUS_FA.review, 'status--review'), tile('solid', STATUS_FA.solid, 'status--solid')),
      h('section', { class: 'setting' }, h('h3', null, 'پیش‌بینی ۷ روز آینده'),
        h('div', { class: 'forecast', dataset: { role: 'forecast' } }, f.map((v, i) => h('div', { class: 'forecast__c', title: `${fa(v)} آیه` },
          h('i', { style: `height:${Math.round((v / max) * 100)}%` }), h('b', null, fa(v)), h('span', null, i < 2 ? DAY_NAMES[i] : `${fa(i)} روز`))))),
      h('section', { class: 'setting' }, h('h3', null, 'مسیر حفظ'),
        total ? h('p', { class: 'note' }, `${fa(started)} از ${fa(total)} آیهٔ مسیر شروع شده است.`) : h('p', { class: 'note' }, 'هنوز سوره یا بازه‌ای انتخاب نکرده‌اید.'),
        h('div', { class: 'plan-list' }, plan.items.map((it, i) => {
          const pr = E.planProgress(it, mem, now)
          return h('div', { class: 'plan-item', dataset: { plan: i } },
            h('div', null, h('b', null, `${name(it.s)}`), h('span', { class: 'note' }, ` آیهٔ ${fa(it.from)} تا ${fa(it.to)}`),
              h('div', { class: 'bar', role: 'progressbar', 'aria-valuenow': pr.started, 'aria-valuemax': pr.total }, h('i', { style: `width:${(pr.started / pr.total) * 100}%` }), h('i', { class: 'solid', style: `width:${(pr.solid / pr.total) * 100}%` })),
              h('span', { class: 'note' }, `${fa(pr.started)} شروع‌شده · ${fa(pr.solid)} تثبیت‌شده`)),
            h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'حذف از مسیر', onclick: () => { plan.items.splice(i, 1); save(); dashboard() } }, icon('trash-2', 18)))
        })),
        h('div', { class: 'row-actions' },
          h('button', { type: 'button', class: 'btn secondary', dataset: { act: 'add-plan' }, onclick: addPlanSheet }, icon('plus', 18), 'افزودن سوره/بازه'),
          h('button', { type: 'button', class: 'btn secondary', dataset: { act: 'plan-settings' }, onclick: planSettings }, 'تنظیمات حفظ'))),
      h('p', { class: 'note' }, 'هیچ استریک یا جریمه‌ای در کار نیست؛ مرور عقب‌افتاده فقط آماده‌ی مرور می‌شود.'))
  }
  const STATUS_FA = { learning: 'در حال یادگیری', review: 'نیازمند مرور', solid: 'تثبیت‌شده' }

  function addPlanSheet() {
    const sel = h('select', { 'aria-label': 'سوره', dataset: { f: 's' } }, Array.from({ length: 114 }, (_, i) => h('option', { value: i + 1 }, `${fa(i + 1)}. ${name(i + 1)}`)))
    const from = h('input', { type: 'number', min: 1, value: 1, 'aria-label': 'از آیه', dataset: { f: 'from' } }), to = h('input', { type: 'number', min: 1, value: AYAH_COUNTS[0], 'aria-label': 'تا آیه', dataset: { f: 'to' } })
    sel.onchange = () => { from.value = 1; to.value = AYAH_COUNTS[+sel.value - 1] }
    let close
    const add = () => {
      const s = +sel.value, a = Math.round(+from.value), b = Math.round(+to.value), cnt = AYAH_COUNTS[s - 1]
      if (!(a >= 1 && b <= cnt && a <= b)) { toast(`بازه باید بین ۱ تا ${fa(cnt)} باشد`, 'warn'); return }
      if (plan.items.some((x) => x.s === s && x.from === a && x.to === b)) { toast('این بازه از قبل در مسیر هست'); return }
      plan.items.push({ s, from: a, to: b }); save(); close(); dashboard()
    }
    close = openSheet('افزودن به مسیر حفظ', h('div', { class: 'sheet__body' }, h('label', { class: 'field' }, 'سوره', sel), h('div', { class: 'range-pick' }, h('label', { class: 'field' }, 'از آیه', from), h('label', { class: 'field' }, 'تا آیه', to)),
      h('button', { type: 'button', class: 'btn', dataset: { act: 'plan-add-ok' }, onclick: add }, 'افزودن')))
  }
  function planSettings() {
    const num = (key, label, lim) => { const el = h('input', { type: 'number', min: lim[0], max: lim[1], value: plan[key], dataset: { f: key }, onchange: () => { plan[key] = Math.min(lim[1], Math.max(lim[0], Math.round(+el.value) || plan[key])); el.value = plan[key]; save() } }); return h('label', { class: 'field' }, label, el) }
    const chk = (key, label) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: plan[key], dataset: { f: key }, onchange: (e) => { plan[key] = e.target.checked; save() } }), ' ', label)
    openSheet('تنظیمات حفظ', h('div', { class: 'sheet__body' }, num('newPerDay', 'آیهٔ تازه در هر روز', E.PLAN_LIMITS.newPerDay), num('listen', 'تعداد شنیدن هر آیهٔ تازه', E.PLAN_LIMITS.listen),
      chk('autoPlay', 'پخش خودکار صوت'), chk('cue', 'نمایش ترجمه به‌عنوان راهنما هنگام یادآوری'), chk('fade', 'محو تدریجی آیه هنگام یادآوری (به‌جای پنهان‌بودن کامل)'), chk('prev', 'نمایش آیهٔ قبل به‌عنوان سرنخ هنگام یادآوری')), { onClose: () => alive && dashboard() })
  }

  // ——— جلسه
  function start(only = null, extra = false) {
    const now = Date.now(), done = E.learnedToday(log, now)
    session = E.buildSession({ mem, plan, now, only, newBudget: extra ? plan.newPerDay : Math.max(0, plan.newPerDay - done) })
    if (!session.cards.length) { toast('کاری برای این جلسه نیست'); return dashboard() }
    card()
  }
  async function card() {
    if (!alive) return
    if (E.isDone(session)) return finish()
    const c = E.currentCard(session), total = session.cards.length
    let phase = c.kind === 'new' ? 'listen' : 'recall', hint = false
    const body = h('div', { class: 'mem-card', dataset: { role: 'card', kind: c.kind, key: c.key } })
    const head = h('div', { class: 'mem-head' },
      h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'پایان جلسه', dataset: { act: 'quit' }, onclick: quit }, icon('x', 20)),
      h('div', { class: 'bar grow', role: 'progressbar', 'aria-valuenow': session.i, 'aria-valuemax': total }, h('i', { style: `width:${(session.i / total) * 100}%` })),
      h('span', { class: 'note', dataset: { role: 'count' } }, `${fa(Math.min(session.i + 1, total))} از ${fa(total)}`))
    host.replaceChildren(head, body)
    body.append(h('p', { class: 'note' }, 'در حال آماده‌سازی…'))
    const [t, prevT] = await Promise.all([textFor(c.s, c.n), plan.prev && c.n > 1 ? textFor(c.s, c.n - 1) : null])
    if (!alive || E.currentCard(session) !== c) return
    let level = defaultLevel(c.kind, mem[c.key], !!c.retry); const revealed = new Set()
    const label = h('div', { class: 'mem-ref' }, h('span', { class: 'status status--' + (c.kind === 'new' ? 'learning' : 'review') }, c.kind === 'new' ? 'آیهٔ تازه' : 'مرور'), ` ${name(c.s)} · آیهٔ ${fa(c.n)}`, c.retry ? h('span', { class: 'note' }, ' · تلاش دوباره') : null)
    const words = t.ar.split(/\s+/).filter(Boolean)
    const arBox = (text, cls = '') => h('p', { class: 'mem-ar ' + cls, lang: 'ar', dir: 'rtl', dataset: { role: 'ar' } }, text)
    const trBox = () => t.tr ? h('p', { class: 'mem-tr', dataset: { role: 'tr' } }, t.tr) : null
    const playBtn = () => h('button', { type: 'button', class: 'btn secondary', dataset: { act: 'play' }, onclick: () => playSingle(c.s, c.n) }, icon('play', 18), 'پخش')
    const put = (...nodes) => body.replaceChildren(...nodes.filter(Boolean)) // replaceChildren(null) متن «null» می‌سازد
    const draw = () => {
      if (!alive || E.currentCard(session) !== c) return
      if (phase === 'listen') {
        put(label, arBox(t.ar), trBox(), h('p', { class: 'note' }, `بشنوید و همراه با صوت بخوانید (${fa(plan.listen)} بار).`),
          h('div', { class: 'row-actions' },
            h('button', { type: 'button', class: 'btn', dataset: { act: 'to-recall' }, onclick: () => { restoreRepeat(); player.pause(); phase = 'recall'; draw() } }, 'حالا از حفظ می‌گویم'),
            h('button', { type: 'button', class: 'btn secondary', dataset: { act: 'again-listen' }, onclick: () => listen(c.s, c.n, plan.listen, () => { phase = 'recall'; draw() }) }, icon('repeat', 18), 'شنیدن دوباره')))
      } else if (phase === 'recall') {
        const fading = plan.fade && level !== 'none'
        const prev = prevT?.ar ? h('div', { class: 'mem-prev', dataset: { role: 'prev' } }, h('span', { class: 'note' }, 'آیهٔ قبل'), h('p', { class: 'mem-ar', lang: 'ar', dir: 'rtl' }, prevT.ar)) : null
        const fadeBox = fading ? h('p', { class: 'mem-ar mem-fade fade--' + level, lang: 'ar', dir: 'rtl', dataset: { role: 'fade', level } },
          fadeView(splitWords(t.ar), c.key, level, revealed).map((w, k) => {
            const sp = k ? ' ' : ''
            if (w.state === 'shown' || w.state === 'revealed') return [sp, h('span', { class: 'fw' + (w.state === 'revealed' ? ' fw--revealed' : '') }, w.text)]
            return [sp, h('button', { type: 'button', class: 'fw fw--hidden', style: `--len:${Math.max(2, w.len)}`, dataset: { word: w.i }, 'aria-label': 'کلمهٔ پنهان؛ نمایش', onclick: () => { revealed.add(w.i); draw() } }, w.state === 'letter' ? w.text : '', w.state === 'letter' ? h('i', { 'aria-hidden': 'true' }, '…') : null)]
          }).flat()) : null
        const lv = FADE_LEVELS.indexOf(level)
        put(label, prev, plan.cue ? trBox() : h('p', { class: 'note' }, 'آیه را از حفظ بگویید.'),
          fadeBox,
          !fading && hint && words.length ? arBox(words.slice(0, Math.min(2, words.length)).join(' ') + ' …', 'is-hint') : null,
          h('p', { class: 'note' }, fading ? 'جاهای خالی را از حفظ بگویید؛ برای دیدن هر کلمه آن را لمس کنید.' : 'آیه را بلند بگویید یا در ذهن مرور کنید، سپس آن را ببینید.'),
          h('div', { class: 'row-actions' },
            h('button', { type: 'button', class: 'btn', dataset: { act: 'reveal' }, onclick: () => { phase = 'reveal'; draw() } }, icon('eye', 18), 'نمایش آیه'),
            !fading && !hint ? h('button', { type: 'button', class: 'btn secondary', dataset: { act: 'hint' }, onclick: () => { hint = true; draw() } }, icon('lightbulb', 18), 'راهنما') : null),
          plan.fade ? h('div', { class: 'row-actions fade-ctl', dataset: { role: 'fade-ctl' } },
            h('button', { type: 'button', class: 'btn secondary small', dataset: { act: 'easier' }, disabled: lv <= 0, onclick: () => { level = stepLevel(level, -1); revealed.clear(); draw() } }, 'آسان‌تر'),
            h('span', { class: 'note', dataset: { role: 'level' } }, `سطح محو: ${fa(lv + 1)} از ${fa(FADE_LEVELS.length)}`),
            h('button', { type: 'button', class: 'btn secondary small', dataset: { act: 'harder' }, disabled: lv >= FADE_LEVELS.length - 1, onclick: () => { level = stepLevel(level, 1); revealed.clear(); draw() } }, 'سخت‌تر')) : null)
      } else {
        put(label, arBox(t.ar), trBox(), h('p', { class: 'note' }, 'چقدر درست یادتان بود؟'),
          h('div', { class: 'rate-row' }, RATING_UI.map(([r, text, ic]) => h('button', { type: 'button', class: 'btn rate rate--' + r, dataset: { rate: r }, onclick: () => rate(r) }, icon(ic, 18), text))),
          h('div', { class: 'row-actions' }, playBtn()))
        if (plan.autoPlay) playSingle(c.s, c.n)
      }
    }
    draw()
    if (phase === 'listen' && plan.autoPlay) listen(c.s, c.n, plan.listen, () => { if (phase === 'listen') { phase = 'recall'; draw() } })
  }
  function rate(r) {
    restoreRepeat(); player.pause()
    const res = E.answer(session, mem, r, Date.now()); session = res.session; mem = res.mem; setMem(mem)
    card()
  }
  async function quit() {
    if (session.results.length && !(await confirmDialog({ title: 'پایان جلسه', message: 'پاسخ‌های ثبت‌شدهٔ این جلسه حفظ می‌شود. جلسه را همین‌جا ببندیم؟', confirmLabel: 'پایان' }))) return
    finish()
  }
  function finish() {
    restoreRepeat()
    const now = Date.now(), sum = E.summarize(session, mem, now)
    if (sum.answers) { log = E.addToLog(log, now, sum); save() }
    const keys = sum.learnedKeys.map(E.parseKey).sort((a, b) => a.s - b.s || a.n - b.n)
    const first = keys[0], run = first ? keys.filter((k) => k.s === first.s) : []
    const contiguous = run.length > 0 && run.at(-1).n - run[0].n + 1 === run.length
    const row = (v, l, cls = '') => h('div', { class: 'mem-tile ' + cls }, h('b', null, fa(v)), h('span', null, l))
    const left = E.nextNew(plan, mem, 1).length
    host.replaceChildren(h('section', { class: 'mem-hero', dataset: { role: 'summary' } },
      h('h2', null, sum.answers ? 'آفرین؛ جلسه تمام شد' : 'جلسه بسته شد'),
      h('div', { class: 'mem-tiles' }, row(sum.learned, 'آیهٔ تازه', 'status--learning'), row(sum.reviewed, 'مرورشده', 'status--solid'), row(sum.again, 'برای مرور دوباره', 'status--review')),
      h('p', { class: 'note' }, `خوب: ${fa(sum.good)} · سخت: ${fa(sum.hard)} · ناموفق: ${fa(sum.again)}`),
      h('h3', null, 'مرورهای پیش رو'),
      h('div', { class: 'forecast', dataset: { role: 'forecast' } }, sum.forecast.slice(0, 8).map((v, i) => h('div', { class: 'forecast__c' }, h('i', { style: `height:${Math.round((v / Math.max(1, ...sum.forecast)) * 100)}%` }), h('b', null, fa(v)), h('span', null, i < 2 ? DAY_NAMES[i] : `${fa(i)} روز`)))),
      h('div', { class: 'row-actions' },
        run.length ? h('button', { type: 'button', class: 'btn secondary', dataset: { act: 'listen-all' }, onclick: () => listenAll(run, contiguous) }, icon('headphones', 18), 'شنیدن پشت‌سرهم') : null,
        left ? h('button', { type: 'button', class: 'btn secondary', dataset: { act: 'another' }, onclick: () => start('new', true) }, 'یک دور دیگر با آیهٔ تازه') : null,
        h('button', { type: 'button', class: 'btn', dataset: { act: 'back' }, onclick: dashboard }, 'بازگشت'))))
    session = null
  }
  function listenAll(run, contiguous) {
    const s = run[0].s, from = run[0].n, to = run.at(-1).n
    if (contiguous && to > from) player.setRepeat({ mode: 'range', from, to, count: Infinity }); else player.setRepeat({ mode: 'off' })
    playAyah(s, from); toast(`پخش ${name(s)} · آیهٔ ${fa(from)} تا ${fa(to)}`)
    savedRepeat = null
  }

  dashboard()
  return cleanup
}
