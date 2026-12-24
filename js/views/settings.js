import { h, icon } from '../lib/dom.js'
import { getPrefs, setPrefs, defaults } from '../state/prefs.js'
import { loadEditions, fallbackEditions } from '../data/editions.js'
import { loadReciterStatus, isUnstable } from '../data/reciter-status.js'
import { onDownload, requestPersistence, queueAdd, queuePause, queueResume, queueClear, queueState, onQueue, VPN_HINT } from '../data/downloads.js'
import { AYAH_COUNTS } from '../data/surah-static.js'
import { usageEstimate, savedReport, deleteSurahTextUndo, deleteSurahAudioUndo, clearDownloadsUndo, wipeEverything, formatBytes } from '../data/storage.js'
import { surahByN, loadSurahs } from '../data/surahs.js'
import { RATES, rateLabel } from '../player/rate.js'
import { sleep } from '../player/sleep.js'
import { player } from '../player/player.js'
import { fa } from '../lib/format.js'
import { CONFIG } from '../config.js'
import { href } from '../app/router.js'
import { VERSION_LABEL } from '../version.js'
import { canInstall, install, onInstallState, isStandalone } from '../ui/pwa.js'
import { rawFavs, replaceAllFavs } from '../state/favorites.js'
import { DEFAULT_CATS, getCustomCats, setCustomCats } from '../state/categories.js'
import { buildBackup, parseBackup, planImport, MAX_BYTES } from '../lib/backup-schema.js'
import { toast } from '../ui/toast.js'
import { runDiagnostics } from '../data/diagnose.js'
import { readJson, writeJson } from '../lib/storage.js'
import { openSheet } from '../ui/sheet.js'
import { getMem, getPlan, setMem, setPlan, clearMemory, memoryCount } from '../state/memory.js'
import { mergeMem, mergePlan } from '../memorize/engine.js'
import { confirmDialog } from '../ui/confirm.js'
import { openSleepSheet, sleepText } from '../ui/player-sheets.js'
import { syncSection } from './settings-sync.js'

const DEFAULT_CAT_IDS = DEFAULT_CATS.map((c) => c.id)

export async function mount(root) {
  let alive = true; const offs = []
  const parts = { treasury: true, categories: true, notes: true, prefs: true, memory: true }
  const cleanup = () => { alive = false; offs.splice(0).forEach((f) => f?.()) }
  await loadSurahs()
  let names = new Map() // شناسهٔ edition → نام
  const edName = (id) => (id === CONFIG.ARABIC_EDITION ? 'متن عربی' : names.get(id) ?? id)

  async function render() {
    Object.assign(parts, { treasury: true, categories: true, notes: true, prefs: true, memory: true })
    offs.splice(0).forEach((f) => f?.())
    const p0 = getPrefs()
    const sec = (title, ...kids) => h('section', { class: 'setting' }, h('h3', null, title), ...kids)
    const seg = (key, opts) => h('div', { class: 'seg', role: 'group' }, opts.map(([v, label]) => h('button', { type: 'button', class: 'seg__b' + (getPrefs()[key] === v ? ' active' : ''), 'aria-pressed': getPrefs()[key] === v, onclick: (e) => { setPrefs({ [key]: v }); [...e.currentTarget.parentNode.children].forEach((b) => { const on = b === e.currentTarget; b.classList.toggle('active', on); b.setAttribute('aria-pressed', on) }) } }, label)))
    const slider = (label, key, min, max) => { const out = h('output', null, fa(p0[key])); return h('label', { class: 'field' }, h('span', null, label, ' ', out), h('input', { type: 'range', min, max, value: p0[key], oninput: (e) => { out.textContent = fa(e.target.value); setPrefs({ [key]: +e.target.value }) } })) }
    const select = (label, key, opts, onSet) => h('label', { class: 'field' }, h('span', null, label), h('select', { onchange: (e) => { setPrefs({ [key]: e.target.value }); onSet?.(e.target.value) } }, opts.map(([v, t]) => h('option', { value: v, selected: String(v) === String(getPrefs()[key]) }, t))))
    const toggle = (label, key) => h('label', { class: 'check' }, h('input', { type: 'checkbox', checked: !!p0[key], onchange: (e) => setPrefs({ [key]: e.target.checked }) }), ' ', label)

    // ——— قاری و ترجمه (پس از دریافت فهرست)
    const trHost = h('div'), recHost = h('div')
    const voiceSec = sec('قاری و ترجمه', trHost, recHost,
      h('p', { class: 'note warn-note', id: 'reciter-warning' }, icon('circle-alert', 16), ' تغییر قاری، دانلودهای قبلی را بی‌اثر نمی‌کند؛ صوت‌های ذخیره‌شده با قاری پیشین می‌مانند و با بازگشت به همان قاری دوباره استفاده می‌شوند.'))

    // ——— صوت
    const sleepLabel = h('span')
    const drawSleep = () => { sleepLabel.textContent = sleepText() }
    drawSleep(); offs.push(sleep.on('change', drawSleep))
    const audioSec = sec('صوت',
      h('div', { class: 'field' }, h('span', null, 'سرعت پخش'), seg('rate', RATES.map((r) => [r, rateLabel(r)]))),
      toggle('پخش پیوسته (رفتن به سورهٔ بعد)', 'continuous'),
      toggle('دنبال‌کردن آیهٔ در حال پخش (اسکرول خودکار)', 'followPlayback'),
      h('button', { type: 'button', class: 'btn secondary small', dataset: { act: 'sleep' }, onclick: openSleepSheet }, icon('timer', 16), 'تایمر خواب: ', sleepLabel),
      h('p', { class: 'note' }, 'تکرار آیه و بازه از داخل پخش‌کنندهٔ پایین صفحه تنظیم می‌شود.'))

    // ——— داده و دانلودها
    const dataHost = h('div', { class: 'data-host' })
    const qp = queuePanel(); offs.push(qp.destroy)
    const dataSec = sec('داده و دانلودها', qp.el, dataHost)

    // ——— پشتیبان‌گیری
    const chk = (key, label) => { const el = h('input', { type: 'checkbox', checked: true, dataset: { part: key }, onchange: (e) => { parts[key] = e.target.checked; sync() } }); return h('label', { class: 'check' }, el, ' ', label) }
    const sync = () => { const n = backupSec.querySelector('[data-part=notes]'); n.disabled = !parts.treasury; if (!parts.treasury) { n.checked = false; parts.notes = false } }
    const fileInput = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, dataset: { role: 'import' }, onchange: onFile })
    const backupSec = sec('خروجی و ورودی (JSON)',
      h('p', { class: 'note' }, 'از گنجینه، دسته‌ها، یادداشت‌ها و تنظیمات فایل پشتیبان بگیرید یا آن را به دستگاه دیگر منتقل کنید. فایل فقط روی همین دستگاه ساخته می‌شود.'),
      chk('treasury', 'گنجینه (آیات و سوره‌های ذخیره‌شده)'), chk('categories', 'دسته‌ها و دسته‌بندی آیات'), chk('notes', 'یادداشت‌ها'), chk('prefs', 'تنظیمات'), chk('memory', 'پیشرفت حفظ و مرور'),
      h('div', { class: 'row-actions' },
        h('button', { type: 'button', class: 'btn', dataset: { act: 'export' }, onclick: doExport }, icon('download', 18), 'خروجی گرفتن'),
        h('button', { type: 'button', class: 'btn secondary', dataset: { act: 'import' }, onclick: () => fileInput.click() }, icon('upload', 18), 'ورودی از فایل')),
      fileInput)

    // ——— بازنشانی
    const resetSec = sec('بازنشانی',
      h('button', { type: 'button', class: 'btn secondary', dataset: { act: 'reset' }, onclick: resetAll }, icon('rotate-ccw', 18), 'بازنشانی همهٔ تنظیمات'),
      h('p', { class: 'note' }, 'فقط تنظیمات به حالت اولیه برمی‌گردد؛ گنجینه، یادداشت‌ها و دانلودها دست‌نخورده می‌مانند.'),
      h('button', { type: 'button', class: 'btn secondary', dataset: { act: 'clear-memory' }, onclick: clearProgress }, icon('trash-2', 18), 'پاک‌کردن پیشرفت حفظ'),
      h('p', { class: 'note' }, 'فقط وضعیت آیه‌های حفظ‌شده، مسیر حفظ و آمار روزانه پاک می‌شود.'),
      h('button', { type: 'button', class: 'btn danger', dataset: { act: 'wipe' }, onclick: wipeAll }, icon('trash-2', 18), 'حذف همهٔ داده‌های برنامه'),
      h('p', { class: 'note' }, 'گنجینه، یادداشت‌ها، تنظیمات و دانلودها را از این دستگاه پاک می‌کند. پیش از آن خروجی JSON بگیرید.'))

    const sample = h('p', { class: 'sample', lang: 'ar', dir: 'rtl' }, 'ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَـٰلَمِينَ')
    const look = sec('ظاهر', h('div', { class: 'field' }, h('span', null, 'تم'), seg('theme', [['system', 'خودکار'], ['light', 'روشن'], ['dark', 'تاریک']])),
      select('فونت قرآن', 'arabicFont', [['amiri', 'امیری قرآن'], ['scheherazade', 'شهرزاد']]),
      sample, slider('اندازهٔ متن عربی', 'arabicSize', 22, 52), slider('اندازهٔ ترجمه', 'trSize', 12, 26),
      toggle('نمایش ترجمه', 'showTranslation'),
      h('div', { class: 'field' }, h('span', null, 'کاهش حرکت'), seg('reduceMotion', [['system', 'مطابق سیستم'], ['on', 'کم'], ['off', 'عادی']])),
      h('button', { type: 'button', class: 'btn secondary small', onclick: () => { const d = defaults(); setPrefs({ arabicSize: d.arabicSize, trSize: d.trSize, arabicFont: d.arabicFont }); render(); toast('اندازه و فونت بازنشانی شد') } }, 'بازگشت به اندازهٔ پیش‌فرض'))
    const installBtn = h('button', { type: 'button', class: 'btn secondary small', dataset: { act: 'install-settings' }, onclick: install }, icon('download', 16), 'نصب برنامه')
    const drawInstall = () => { installBtn.hidden = !canInstall() }
    drawInstall(); offs.push(onInstallState(drawInstall))
    const about = sec('دربارهٔ این نسخه', h('p', { class: 'note' }, `قرآن نئون · ${VERSION_LABEL}. داده‌ها پیش‌فرض فقط روی همین دستگاه می‌مانند؛ همگام‌سازی ابری اختیاری است.`), installBtn)
    const cloud = syncSection(sec); offs.push(cloud.destroy)
    const advAudio = sec('صوت (پیشرفته)', toggle('اصلاح تراز صوت سورهٔ حمد با متن (آیهٔ ۱ = بسم‌الله)', 'fatihaAlign'))
    const advOpen = readJson('adv.open', false)
    const diagOut = h('pre', { class: 'diag', dataset: { role: 'diag' }, dir: 'ltr', hidden: true })
    const diagBtn = h('button', { type: 'button', class: 'btn secondary', dataset: { act: 'diagnose' }, onclick: async () => {
      diagBtn.disabled = true; diagOut.hidden = false; diagOut.textContent = ''
      const lines = []; try { await runDiagnostics((l) => { lines.push(l); diagOut.textContent = lines.join('\n') }, { reciter: getPrefs().reciter }) } finally { diagBtn.disabled = false }
      try { await navigator.clipboard?.writeText(lines.join('\n')); toast('نتیجه کپی شد؛ همان را بفرستید') } catch { /* کپی دستی */ }
    } }, 'تشخیص اتصال (پخش و دانلود)')
    const diagSec = sec('عیب‌یابی', h('p', { class: 'note' }, 'اگر پخش یا دانلود صوت کار نمی‌کند، این را بزنید و نتیجه را بفرستید.'), diagBtn, diagOut)
    const adv = h('details', { class: 'adv', dataset: { role: 'advanced' }, open: advOpen, ontoggle: (e) => writeJson('adv.open', e.target.open) }, h('summary', null, 'تنظیمات پیشرفته (پشتیبان‌گیری، همگام‌سازی، بازنشانی)'), advAudio, diagSec, backupSec, cloud.el, resetSec)
    root.replaceChildren(voiceSec, look, audioSec, dataSec, adv, about)

    offs.push(onDownload((_k, j) => { if (j?.status === 'running') return; clearTimeout(dlT); dlT = setTimeout(() => alive && drawData(), 400) }), () => clearTimeout(dlT)) // پیشرفتِ لحظه‌ای فقط نوار صف را به‌روز می‌کند
    fillEditions(trHost, recHost)
    drawData()

    // ——— انتخاب‌گرها
    async function fillEditions(trH, recH) {
      const ed = await loadEditions().catch(() => null) ?? fallbackEditions(), fb = fallbackEditions()
      if (!alive) return
      const trs = ed.translations?.length ? ed.translations : fb.translations, recs = ed.reciters?.length ? ed.reciters : fb.reciters
      names = new Map([...trs, ...recs].map((x) => [x.id, x.name]))
      trH.replaceChildren(select('ترجمهٔ فارسی', 'translation', withCurrent(trs.map((t) => [t.id, t.name]), 'translation'), () => toast('ترجمه تغییر کرد؛ متن‌های ذخیره‌شدهٔ ترجمهٔ قبلی حذف نمی‌شوند.')))
      const recStatus = await loadReciterStatus()
      const list = h('ul', { class: 'rec-list', role: 'listbox', 'aria-label': 'فهرست قاریان', dataset: { role: 'rec-list' } })
      const norm = (x) => String(x).toLowerCase().replace(/[\u064B-\u0652\u0640]/g, '').replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').replace(/[أإآ]/g, 'ا')
      const fillRec = (q = '') => {
        const cur = getPrefs().reciter, t = norm(q.trim())
        const all = withCurrent(recs.map((r) => [r.id, r.name]), 'reciter')
        const rows = all.filter(([id, nm]) => id === cur || !t || norm(nm).includes(t) || norm(id).includes(t) || norm(recs.find((r) => r.id === id)?.en || '').includes(t))
          .sort((x, y) => (isUnstable(recStatus, x[0]) - isUnstable(recStatus, y[0])) || (x[0] === cur ? -1 : y[0] === cur ? 1 : 0))
        list.replaceChildren(...(rows.length ? rows.map(([id, nm]) => {
          const bad = isUnstable(recStatus, id), on = id === cur
          return h('li', { role: 'option', 'aria-selected': on, class: 'rec' + (on ? ' on' : '') + (bad ? ' bad' : ''), dataset: { id }, tabindex: 0,
            onclick: () => pick(id), onkeydown: (e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); pick(id) } } },
            h('span', { lang: 'ar', dir: 'rtl' }, nm), bad ? h('small', { class: 'tag-bad', title: 'در آخرین بررسی صوت این قاری از API دریافت نشد' }, 'ناپایدار') : null, on ? icon('check', 16) : null)
        }) : [h('li', { class: 'note' }, 'قاری‌ای با این نام پیدا نشد.')]))
      }
      const pick = (id) => { if (id === getPrefs().reciter) return; setPrefs({ reciter: id }); toast('قاری تغییر کرد؛ دانلودهای قبلی بی‌اثر نمی‌شوند و با بازگشت به این قاری دوباره قابل‌پخش‌اند.'); fillRec(q.value) }
      const q = h('input', { type: 'search', class: 'field-search', placeholder: 'جستجوی قاری (فارسی، عربی یا انگلیسی)…', 'aria-label': 'جستجوی قاری', dataset: { role: 'rec-q' }, oninput: (e) => fillRec(e.target.value) })
      fillRec()
      recH.replaceChildren(h('div', { class: 'field' }, h('span', null, 'قاری', ' ', h('small', { class: 'muted' }, `(${fa(recs.length)} قاری)`)), q, list))
      drawData()
    }
    function withCurrent(list, key) { const cur = getPrefs()[key]; return list.some(([id]) => id === cur) ? list : [[cur, cur], ...list] }
  }
  let dlT

  // ——— صف دانلود (S18): انتخاب چند سوره، نوار پیشرفت، توقف/ادامه، پیام VPN
  function queuePanel() {
    const title = h('h4', null, 'دانلود سوره‌ها'), prog = h('progress', { max: 100, value: 0 }), line = h('p', { class: 'note', dataset: { role: 'dlq-line' } })
    const row = h('div', { class: 'dlq__row' })
    const el = h('div', { class: 'dlq', dataset: { role: 'dlq' } }, title, prog, line, row,
      h('p', { class: 'note' }, 'هر سوره که کامل شد همان لحظه قابل‌پخش آفلاین است. اگر اپ بسته شود یا اینترنت قطع شود، دفعهٔ بعد از همان‌جا (نه از اول) ادامه می‌دهد. روی iPhone دانلود فقط وقتی اپ باز است ادامه دارد.'))
    let lastKey = ''
    const draw = (st = queueState()) => {
      const busy = !!st.list.length
      prog.hidden = !busy; prog.value = st.pct
      const cur = st.current ? surahByN(st.current).fa : ''
      line.textContent = st.error ? `سورهٔ ${surahByN(st.error.s).fa}: ${st.error.msg}${st.error.vpn ? ' — ' + VPN_HINT : ''}`
        : !busy ? 'صف دانلود خالی است.' : st.paused ? `متوقف شد · ${fa(st.list.length)} سوره در صف` : `در حال دریافت سورهٔ ${cur} · ${fa(st.pct)}٪ · ${fa(st.list.length)} سوره در صف${st.audio ? '' : ' (فقط متن)'}`
      line.classList.toggle('warn-note', !!st.error)
      const key = `${busy}|${st.paused}|${!!st.error}` // دکمه‌ها فقط با تغییر حالت ساخته می‌شوند (نه با هر درصد پیشرفت) تا کلیک گم نشود
      if (key === lastKey) return
      lastKey = key
      const btns = [h('button', { type: 'button', class: 'btn' + (busy ? ' secondary' : ''), dataset: { act: 'dl-pick' }, onclick: openPicker }, icon('download', 16), 'انتخاب سوره‌ها')]
      if (busy && st.error) btns.push(h('button', { type: 'button', class: 'btn', dataset: { act: 'dl-retry' }, onclick: () => queueResume() }, 'تلاش دوباره'))
      else if (busy && st.paused) btns.push(h('button', { type: 'button', class: 'btn', dataset: { act: 'dl-resume' }, onclick: () => queueResume() }, 'ادامه'))
      else if (busy) btns.push(h('button', { type: 'button', class: 'btn secondary', dataset: { act: 'dl-pause' }, onclick: () => queuePause() }, 'توقف'))
      if (busy) btns.push(h('button', { type: 'button', class: 'btn secondary', dataset: { act: 'dl-cancel' }, onclick: async () => { await queueClear(); toast('صف دانلود خالی شد') } }, 'لغو صف'))
      row.replaceChildren(...btns)
    }
    draw(); const off = onQueue(draw)
    return { el, destroy: off }
  }
  async function openPicker() {
    const rep = await savedReport()
    const by = new Map(rep.rows.map((r) => [r.s, r])), p = getPrefs()
    const state = (s) => { const r = by.get(s); if (!r) return ''; const au = r.audio.find((a) => a.edition === p.reciter)?.count ?? 0, tx = r.text.some((t) => t.complete); return tx && au >= AYAH_COUNTS[s - 1] ? '✓ ذخیره‌شده' : (tx || au) ? 'ناقص' : '' }
    const picked = new Set(); const withAudio = h('input', { type: 'checkbox', checked: true, dataset: { role: 'dl-audio' } })
    const q = h('input', { type: 'search', placeholder: 'جستجوی سوره…', 'aria-label': 'جستجوی سوره', class: 'field-search' })
    const list = h('ul', { class: 'dl-pick__list' }), go = h('button', { type: 'button', class: 'btn', dataset: { act: 'dl-add' } })
    const fold = (t) => String(t).replace(/[يى]/g, 'ی').replace(/ك/g, 'ک').toLowerCase()
    const drawBtn = () => { go.disabled = !picked.size; go.textContent = picked.size ? `افزودن ${fa(picked.size)} سوره به صف دانلود` : 'سوره‌ای انتخاب نشده' }
    const drawList = () => {
      const t = fold(q.value.trim())
      list.replaceChildren(...Array.from({ length: 114 }, (_, i) => i + 1).filter((s) => !t || fold(surahByN(s).fa).includes(t) || String(s) === t).map((s) => h('li', null, h('label', null,
        h('input', { type: 'checkbox', checked: picked.has(s), dataset: { s }, onchange: (e) => { e.target.checked ? picked.add(s) : picked.delete(s); drawBtn() } }), ` ${fa(s)}. ${surahByN(s).fa}`, h('small', null, state(s))))))
    }
    q.oninput = drawList
    const all = () => { for (let s = 1; s <= 114; s++) if (state(s) !== '✓ ذخیره‌شده') picked.add(s); drawList(); drawBtn() }
    let close
    go.onclick = async () => { const n = await queueAdd([...picked], { audio: withAudio.checked }); close(); toast(n ? `${fa(n)} سوره به صف دانلود افزوده شد` : 'این سوره‌ها از قبل در صف هستند') }
    const body = h('div', { class: 'sheet__body dl-pick' }, q, list,
      h('label', { class: 'check' }, withAudio, ' صوت قاری هم ذخیره شود (حجم بیشتر)'),
      h('div', { class: 'dlq__row' }, h('button', { type: 'button', class: 'btn secondary small', onclick: all }, 'انتخاب همه'), h('button', { type: 'button', class: 'btn secondary small', onclick: () => { picked.clear(); drawList(); drawBtn() } }, 'هیچ‌کدام')),
      go, h('p', { class: 'note' }, `صوت هر سوره حجم دارد (دانلود همهٔ قرآن صدها مگابایت است). اگر دانلود نشد، ${VPN_HINT}`))
    drawList(); drawBtn(); close = openSheet('دانلود سوره‌ها', body)
  }

  // ——— داده و دانلودها
  async function drawData() {
    const host = root.querySelector('.data-host'); if (!host) return
    const [est, rep] = await Promise.all([usageEstimate(), savedReport()])
    if (!alive || !host.isConnected) return
    const pct = est.usage != null && est.quota ? Math.min(100, (est.usage / est.quota) * 100) : null
    const usage = h('div', { class: 'usage', dataset: { role: 'usage' } },
      pct != null ? h('progress', { max: 100, value: pct, 'aria-label': 'مصرف حافظه' }) : null,
      h('p', { class: 'note' }, pct != null ? `مصرف این سایت: ${formatBytes(est.usage)} از ${formatBytes(est.quota)} (${fa(Math.max(1, Math.round(pct)))}٪)` : 'اطلاعات حجم در این مرورگر در دسترس نیست.'),
      h('p', { class: 'note' }, `صوت ذخیره‌شده: ${formatBytes(rep.audioBytes)} · متن ذخیره‌شده: ${formatBytes(rep.textBytes)}`),
      h('p', { class: 'note' }, est.persisted ? 'ذخیرهٔ پایدار: فعال (مرورگر داده‌ها را خودکار پاک نمی‌کند).' : 'ذخیرهٔ پایدار: غیرفعال (در کمبود فضا ممکن است مرورگر داده‌ها را پاک کند).',
        est.persisted ? null : h('button', { type: 'button', class: 'btn secondary small', onclick: async () => { const ok = await requestPersistence(); toast(ok ? 'ذخیرهٔ پایدار فعال شد' : 'مرورگر درخواست را نپذیرفت', ok ? '' : 'warn'); drawData() } }, 'درخواست ذخیرهٔ پایدار')))
    const row = (r) => {
      const sName = surahByN(r.s).fa
      const textLine = r.text.length ? 'متن: ' + r.text.map((t) => `${edName(t.edition)} ${t.complete ? '✓' : `ناقص (${fa(t.count)} از ${fa(t.total)})`}`).join('، ') : 'متن: —'
      const audioLine = r.audio.length ? 'صوت: ' + r.audio.map((a) => `${edName(a.edition)} · ${fa(a.count)} آیه · ${formatBytes(a.bytes)}`).join('، ') : 'صوت: —'
      return h('li', { class: 'dl-row', dataset: { s: r.s } },
        h('div', { class: 'dl-row__info' }, h('a', { href: href(`/quran/${r.s}`), 'data-link': `/quran/${r.s}` }, h('b', null, `${fa(r.s)}. ${sName}`)), h('small', null, textLine), h('small', null, audioLine)),
        h('div', { class: 'dl-row__acts' },
          h('button', { type: 'button', class: 'btn secondary small', disabled: !r.audio.length, dataset: { act: 'del-audio' }, 'aria-label': `حذف صوت سورهٔ ${sName}`, onclick: async () => { const undo = await deleteSurahAudioUndo(r.s); toast(`صوت سورهٔ ${sName} حذف شد`, '', { label: 'بازگردانی', fn: async () => { await undo(); drawData() } }); drawData() } }, icon('trash-2', 14), 'صوت'),
          h('button', { type: 'button', class: 'btn secondary small', disabled: !r.text.length, dataset: { act: 'del-text' }, 'aria-label': `حذف متن سورهٔ ${sName}`, onclick: async () => { const undo = await deleteSurahTextUndo(r.s); toast(`متن سورهٔ ${sName} حذف شد`, '', { label: 'بازگردانی', fn: async () => { await undo(); drawData() } }); drawData() } }, icon('trash-2', 14), 'متن')))
    }
    host.replaceChildren(usage,
      h('h4', { class: 'sub' }, `سوره‌های ذخیره‌شده (${fa(rep.rows.length)})`),
      rep.rows.length ? h('ul', { class: 'dl-list' }, rep.rows.map(row)) : h('p', { class: 'empty' }, 'هنوز چیزی ذخیره نشده است. از صفحهٔ هر سوره «ذخیره برای آفلاین» را بزنید.'),
      h('button', { type: 'button', class: 'btn danger', dataset: { act: 'clear-downloads' }, disabled: !rep.rows.length, onclick: clearAll }, icon('trash-2', 18), 'پاک‌سازی همهٔ دانلودها'),
      h('p', { class: 'note' }, 'پاک‌سازی دانلودها فقط متن و صوت ذخیره‌شده را حذف می‌کند؛ گنجینه، یادداشت‌ها و تنظیمات می‌مانند و متن در صورت نیاز دوباره دریافت می‌شود.'))
  }
  async function clearAll() {
    const undo = await clearDownloadsUndo()
    toast('دانلودها پاک شد', '', { label: 'بازگردانی', fn: async () => { await undo(); toast('دانلودها بازگردانده شد'); drawData() } }); drawData()
  }

  // ——— خروجی / ورودی
  function doExport() {
    const obj = buildBackup({ favs: rawFavs(), customCats: getCustomCats(), prefs: getPrefs(), memory: { cards: getMem(), plan: getPlan() } }, parts)
    if (!obj.includes.length) { toast('حداقل یک بخش را انتخاب کنید', 'warn'); return }
    const blob = new Blob([JSON.stringify(obj, null, 2)], { type: 'application/json' })
    const a = h('a', { href: URL.createObjectURL(blob), download: `quranhub-neon-backup-${new Date().toISOString().slice(0, 10)}.json` })
    document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 4000)
    toast('فایل پشتیبان ساخته شد')
  }
  async function onFile(e) {
    const f = e.target.files?.[0]; e.target.value = ''
    if (!f) return
    if (f.size > MAX_BYTES) { toast('فایل بیش از حد بزرگ است', 'warn'); return }
    const res = parseBackup(await f.text(), { defaultCatIds: DEFAULT_CAT_IDS })
    if (!res.ok) { toast('ورود ناموفق: ' + res.error, 'warn'); return }
    openImport(res)
  }
  function openImport({ data, counts, skipped }) {
    let mode = 'merge'
    const body = h('div', { class: 'sheet__body' }), line = (t) => h('li', null, t)
    const draw = () => body.replaceChildren(
      h('ul', { class: 'import-summary', dataset: { role: 'summary' } },
        data.hasTreasury ? line(`گنجینه: ${fa(counts.ayahs)} آیه و ${fa(counts.surahs)} سوره`) : null,
        data.hasTreasury && counts.notes ? line(`یادداشت‌ها: ${fa(counts.notes)}`) : null,
        data.hasCats ? line(`دسته‌های سفارشی: ${fa(counts.cats)}`) : null,
        data.hasMemory ? line(`پیشرفت حفظ: ${fa(counts.memory)} آیه`) : null,
        data.hasPrefs ? line(`تنظیمات: ${fa(counts.prefs)} مورد`) : null,
        (skipped.ayahs + skipped.surahs + skipped.cats) ? line(`ردشده (نامعتبر): ${fa(skipped.ayahs + skipped.surahs + skipped.cats)}`) : null),
      h('div', { class: 'filterrow' },
        h('button', { type: 'button', class: 'chip' + (mode === 'merge' ? ' active' : ''), 'aria-pressed': mode === 'merge', dataset: { mode: 'merge' }, onclick: () => { mode = 'merge'; draw() } }, 'ادغام با داده‌های فعلی'),
        h('button', { type: 'button', class: 'chip' + (mode === 'replace' ? ' active' : ''), 'aria-pressed': mode === 'replace', dataset: { mode: 'replace' }, onclick: () => { mode = 'replace'; draw() } }, 'جایگزینی')),
      h('p', { class: 'note' }, mode === 'merge' ? 'آیه‌های تازه افزوده می‌شوند؛ برای آیه‌های موجود، دسته‌ها ترکیب و یادداشت فعلی حفظ می‌شود.' : 'بخش‌هایی که در فایل هست (گنجینه/دسته‌ها/تنظیمات) با محتوای فایل جایگزین می‌شود و محتوای فعلیِ آن بخش‌ها از بین می‌رود.'),
      h('button', { type: 'button', class: 'btn' + (mode === 'replace' ? ' danger' : ''), dataset: { act: 'apply-import' }, onclick: apply }, 'ورود داده‌ها'))
    let close
    const apply = async () => {
      const plan = planImport({ favs: rawFavs(), customCats: getCustomCats() }, data, mode, DEFAULT_CAT_IDS)
      if (data.hasCats) setCustomCats(plan.customCats)
      if (data.hasTreasury || data.hasCats) await replaceAllFavs(plan.favs)
      if (data.hasMemory) { if (mode === 'replace') { setMem(data.memory.cards); setPlan(data.memory.plan) } else { setMem(mergeMem(getMem(), data.memory.cards)); setPlan(mergePlan(getPlan(), data.memory.plan)) } }
      if (data.hasPrefs) setPrefs(mode === 'replace' ? { ...defaults(), ...data.prefs } : data.prefs)
      close(); toast('داده‌ها وارد شد'); if (alive) render()
    }
    draw(); close = openSheet('ورودی از فایل', body)
  }

  // ——— بازنشانی
  async function resetAll() {
    if (!(await confirmDialog({ title: 'بازنشانی تنظیمات', message: 'همهٔ تنظیمات (ظاهر، قاری، ترجمه، سرعت و…) به حالت اولیه برمی‌گردد. گنجینه، یادداشت‌ها و دانلودها حفظ می‌شود.', confirmLabel: 'بازنشانی' }))) return
    setPrefs(defaults()); sleep.clear(); toast('تنظیمات بازنشانی شد'); render()
  }
  async function clearProgress() {
    if (!memoryCount() && !getPlan().items.length) { toast('پیشرفتی برای پاک‌کردن نیست'); return }
    if (!(await confirmDialog({ title: 'پاک‌کردن پیشرفت حفظ', message: 'وضعیت همهٔ آیه‌های در حال حفظ و مسیر حفظ پاک می‌شود. گنجینه و دانلودها حفظ می‌شود.', confirmLabel: 'پاک‌کردن', danger: true }))) return
    clearMemory(); toast('پیشرفت حفظ پاک شد')
  }
  async function wipeAll() {
    if (!(await confirmDialog({ title: 'حذف همهٔ داده‌ها', message: ['گنجینه، دسته‌ها، یادداشت‌ها، تنظیمات و همهٔ دانلودها از این دستگاه پاک می‌شود و قابل بازگشت نیست.', 'اگر می‌خواهید نگه دارید، اول «خروجی گرفتن» را بزنید.'], confirmLabel: 'حذف همه', danger: true }))) return
    player.stop(); await wipeEverything(); toast('همهٔ داده‌ها پاک شد'); setTimeout(() => location.reload(), 700)
  }

  await render()
  return cleanup
}
