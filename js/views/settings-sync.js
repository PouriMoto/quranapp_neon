// بخش «همگام‌سازی ابری (اختیاری)» در تنظیمات (S10). بدون ثبت‌نام؛ هویت = کلید تصادفی. منطق در sync/service.js.
import { h, icon } from '../lib/dom.js'
import { fa } from '../lib/format.js'
import { syncState, onSyncStatus, enableSync, disableSync, forgetSync, syncNow } from '../sync/service.js'
import { copyText } from '../lib/share.js'
import { confirmDialog } from '../ui/confirm.js'
import { toast } from '../ui/toast.js'

const KIND_TEXT = { network: 'اتصال برقرار نیست؛ خودکار دوباره تلاش می‌شود.', http: 'سرویس پاسخ درستی نداد؛ آدرس و دسترسی «Anyone» را بررسی کنید.' }
const ERR = { bad_id: 'کلید نامعتبر است.', busy: 'سرویس مشغول است؛ کمی بعد تلاش می‌شود.', server_error: 'خطای داخلی سرویس.', too_many_ops: 'درخواست بزرگ است.' }
export function ago(ms, now = Date.now()) {
  if (!ms) return 'هنوز انجام نشده'
  const d = Math.max(0, now - ms)
  if (d < 45000) return 'همین حالا'
  if (d < 3600000) return `${fa(Math.round(d / 60000))} دقیقه پیش`
  if (d < 86400000) return `${fa(Math.round(d / 3600000))} ساعت پیش`
  return `${fa(Math.round(d / 86400000))} روز پیش`
}

/** → {el, destroy}. sec(title, ...kids) سازندهٔ بخش‌های صفحهٔ تنظیمات است. */
export function syncSection(sec) {
  const host = h('div', { class: 'sync', dataset: { role: 'sync' } })
  let reveal = false, busy = false, tick = null
  const urlIn = h('input', { type: 'url', class: 'field-search', dir: 'ltr', placeholder: 'https://script.google.com/macros/s/…/exec', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'آدرس سرویس همگام‌سازی', dataset: { f: 'url' } })
  const keyIn = h('input', { type: 'text', class: 'field-search', dir: 'ltr', placeholder: 'خالی = ساخت کلید تازه', autocomplete: 'off', spellcheck: 'false', 'aria-label': 'کلید همگام‌سازی', dataset: { f: 'key' } })
  const msg = h('p', { class: 'note', role: 'status', 'aria-live': 'polite', dataset: { role: 'sync-msg' } })
  const say = (t, warn = false) => { msg.textContent = t; msg.classList.toggle('warn-note', warn) }

  const statusText = (s) => {
    if (s.status === 'syncing') return 'در حال همگام‌سازی…'
    if (s.status === 'offline') return 'آفلاین؛ تغییرات در صف می‌ماند و با اتصال می‌رود.'
    if (s.status === 'error') return KIND_TEXT[s.errorKind] ?? ERR[s.error] ?? s.error ?? 'خطا'
    return 'متصل'
  }
  async function turnOn() {
    if (busy) return; busy = true; draw(); say('در حال اتصال…')
    const r = await enableSync({ url: urlIn.value, key: keyIn.value })
    busy = false
    if (!r.ok && !r.key) { draw(); say(r.error, true); return }
    reveal = !keyIn.value.trim(); draw(); say('')
    r.ok ? toast('همگام‌سازی روشن شد') : say(r.error, true)
  }
  const act = (a, label, ic, fn, cls = 'secondary', extra = {}) => h('button', { type: 'button', class: 'btn ' + cls, dataset: { act: a }, disabled: busy || null, onclick: fn, ...extra }, ic ? icon(ic, 18) : null, label)

  function draw() {
    const s = syncState()
    const dot = h('span', { class: 'sync-dot sync-dot--' + (s.on ? s.status : 'off'), 'aria-hidden': 'true' })
    const head = h('p', { class: 'sync-head', dataset: { role: 'sync-status', status: s.on ? s.status : 'off' } }, dot, s.on ? statusText(s) : 'خاموش')
    const kids = [h('p', { class: 'note' }, 'اختیاری. با آن گنجینه، یادداشت‌ها و پیشرفت حفظ در یک برگهٔ Google Sheets شخصی شما نگه‌داری و بین دستگاه‌ها همگام می‌شود. ثبت‌نام لازم نیست؛ اپ همیشه اول روی همین دستگاه ذخیره می‌کند و ارسال بی‌صدا در پس‌زمینه انجام می‌شود.'), head]
    if (s.on) {
      kids.push(h('p', { class: 'note', dataset: { role: 'sync-detail' } }, `در صف ارسال: ${fa(s.pending)} · آخرین همگام‌سازی: ${ago(s.last)}`))
      const keyBox = h('div', { class: 'sync-key' },
        h('code', { dir: 'ltr', dataset: { role: 'sync-key' } }, reveal ? s.id : '•'.repeat(24)),
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': reveal ? 'پنهان‌کردن کلید' : 'نمایش کلید', 'aria-pressed': reveal, dataset: { act: 'reveal' }, onclick: () => { reveal = !reveal; draw() } }, icon('eye', 18)),
        h('button', { type: 'button', class: 'icon-btn', 'aria-label': 'کپی کلید', dataset: { act: 'copy-key' }, onclick: () => copyText(s.id, 'کلید کپی شد') }, icon('copy', 18)))
      kids.push(h('div', { class: 'field' }, h('span', null, 'کلید همگام‌سازی'), keyBox), h('p', { class: 'note' }, 'این کلید مثل رمز عبور است: هر کس آن را داشته باشد به داده‌های همگام‌شدهٔ شما دسترسی دارد. برای دستگاه دیگر، همین کلید و آدرس سرویس را در همین بخش وارد کنید.'))
      kids.push(h('div', { class: 'row-actions sync-actions' },
        act('sync-now', 'همگام‌سازی اکنون', 'rotate-ccw', async () => { say(''); const r = await syncNow(); r.ok ? say(`انجام شد: ${fa(r.pushed)} ارسال، ${fa(r.applied)} دریافت.`) : say(KIND_TEXT[r.kind] ?? r.error, true) }, 'btn', { disabled: busy || s.status === 'syncing' || null }),
        act('sync-off', 'خاموش‌کردن', null, async () => { await disableSync(); say('خاموش شد؛ داده‌ها روی دستگاه و ابر می‌ماند.'); draw() })))
      kids.push(act('sync-forget', 'حذف کلید و داده‌های ابری', 'trash-2', forget, 'danger'))
    } else {
      if (s.id) {
        kids.push(h('p', { class: 'note' }, 'کلید قبلی روی این دستگاه مانده است.'), h('div', { class: 'row-actions' },
          act('sync-resume', 'روشن‌کردن دوباره', null, async () => { busy = true; draw(); const r = await enableSync({ url: s.url, key: s.id }); busy = false; draw(); r.ok ? toast('همگام‌سازی روشن شد') : say(r.error, true) }, 'btn'),
          act('sync-forget', 'فراموش‌کردن کلید', 'trash-2', forget, 'secondary')))
      } else {
        if (!s.fixedUrl) kids.push(h('label', { class: 'field' }, h('span', null, 'آدرس سرویس (Web App)'), urlIn), h('p', { class: 'note' }, 'راه‌اندازی در یک ربع ساعت با راهنمای sync-setup (همراه پروژه)'))
        kids.push(h('label', { class: 'field' }, h('span', null, 'کلید همگام‌سازی (برای اتصال به دستگاه دیگر)'), keyIn),
          h('div', { class: 'row-actions' }, act('sync-on', busy ? 'در حال اتصال…' : 'روشن‌کردن همگام‌سازی', 'upload', turnOn, 'btn')))
      }
    }
    kids.push(msg)
    host.replaceChildren(...kids)
  }
  async function forget() {
    const wipe = await confirmDialog({ title: 'حذف کلید و داده‌های ابری', message: 'کلید از این دستگاه پاک می‌شود و داده‌های همین کلید در Google Sheets هم حذف می‌شود. داده‌های روی خود دستگاه و دستگاه‌های دیگر دست‌نخورده می‌ماند؛ بدون کلید دیگر همگام نمی‌شوند.', confirmLabel: 'حذف' })
    if (!wipe) return
    busy = true; draw(); const r = await forgetSync({ wipe: true }); busy = false; reveal = false; draw()
    r.ok ? toast('کلید و داده‌های ابری حذف شد') : say(r.error + ' — کلید حذف نشد.', true)
  }
  draw()
  const off = onSyncStatus(() => { if (!busy) draw() })
  tick = setInterval(() => { const d = host.querySelector('[data-role=sync-detail]'); if (d) { const s = syncState(); d.textContent = `در صف ارسال: ${fa(s.pending)} · آخرین همگام‌سازی: ${ago(s.last)}` } }, 30000)
  return { el: sec('همگام‌سازی ابری (اختیاری)', host), destroy: () => { off?.(); clearInterval(tick) } }
}
