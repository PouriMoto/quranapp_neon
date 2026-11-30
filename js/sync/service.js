// چسب مرورگر برای همگام‌سازی (S10): پیکربندی، زمان‌بندی، وضعیت، اتصال به لایهٔ state. منطق در engine/store/records/client.
// local-first: همهٔ تغییرات اول محلی ذخیره می‌شوند؛ صف خروجی بی‌صدا و در پس‌زمینه می‌رود. بدون ثبت‌نام: هویت = «کلید همگام‌سازی» تصادفی.
import { readJson, writeJson, removeKey } from '../lib/storage.js'
import { Emitter } from '../lib/events.js'
import * as idb from '../lib/idb.js'
import { CONFIG } from '../config.js'
import { createClient, isServiceUrl, SyncError } from './client.js'
import { createEngine } from './engine.js'
import { SyncStore } from './store.js'
import { setSink } from './tracker.js'
import { ID_RE, groupChanges } from './records.js'
import { rawFavs, applyRemoteFavs } from '../state/favorites.js'
import { getMem, getPlan, applyRemoteMem, applyRemotePlan } from '../state/memory.js'
import { getCustomCats, applyRemoteCats } from '../state/categories.js'

const ev = new Emitter()
const DEBOUNCE = 3000, PERIOD = 90000, MAX_BACKOFF = 300000
let cfg = null, store = null, engine = null, client = null
let timer = null, fails = 0, started = false
const st = { status: 'off', last: 0, error: '', errorKind: '' } // status: off | idle | syncing | offline | error

export const newKey = () => { const b = crypto.getRandomValues(new Uint8Array(18)); return btoa(String.fromCharCode(...b)).replace(/\+/g, '-').replace(/\//g, '_') } // ۲۴ نویسه، ۱۴۴ بیت
export const serviceUrl = () => cfg?.url || CONFIG.SYNC_URL || ''
export const getConfig = () => (cfg ? { ...cfg } : null)
export const syncState = () => ({ ...st, on: !!cfg?.on, url: cfg?.url ?? '', id: cfg?.id ?? '', pending: store?.pendingCount ?? 0, fixedUrl: !!CONFIG.SYNC_URL })
export const onSyncStatus = (fn) => ev.on('status', fn)
/** پس از اعمال داده‌های دریافتی از ابر (برای رفرش صفحه‌هایی که نسخهٔ حافظه‌ای دارند، مثل جلسهٔ حفظ). */
export const onSyncApplied = (fn) => ev.on('applied', fn)
const emit = () => ev.emit('status', syncState())

const adapters = {
  read: () => ({ favs: rawFavs(), mem: getMem(), plan: getPlan(), cats: getCustomCats() }),
  apply(changes) {
    const g = groupChanges(changes)
    if (g.catPut.length || g.catDel.length) applyRemoteCats(g.catPut, g.catDel)
    if (Object.keys(g.memPut).length || g.memDel.length) applyRemoteMem(g.memPut, g.memDel)
    if (g.rangePut.length || g.rangeDel.length || g.settings) applyRemotePlan(g)
    if (g.favPut.length || g.favDel.length) applyRemoteFavs(g.favPut, g.favDel)
    ev.emit('applied', g)
  },
}
const idbPersist = { load: () => idb.get('meta', 'sync'), save: (s) => idb.put('meta', 'sync', s) }

function setStatus(status, error = '', errorKind = '') { st.status = status; st.error = error; st.errorKind = errorKind; emit() }
function schedule(ms) {
  if (!started) return
  clearTimeout(timer); timer = setTimeout(() => syncNow({ quiet: true }), ms)
}
const onLocal = (key, value) => { store.touch(key, value); emit(); schedule(DEBOUNCE) }

/** یک دور همگام‌سازی. خطا پرتاب نمی‌شود؛ نتیجه {ok, ...} یا {ok:false, error}. */
export async function syncNow({ quiet = false } = {}) {
  if (!started || !engine) return { ok: false, error: 'off' }
  if (!navigator.onLine) { setStatus('offline'); return { ok: false, error: 'offline' } }
  setStatus('syncing')
  try {
    const r = await engine.sync()
    fails = 0; st.last = Date.now(); cfg.last = st.last; writeJson('sync', cfg)
    setStatus('idle'); schedule(PERIOD)
    return { ok: true, ...r }
  } catch (e) {
    fails++
    const kind = e instanceof SyncError ? e.kind : 'server'
    setStatus(kind === 'network' && !navigator.onLine ? 'offline' : 'error', e?.message || 'خطا', kind)
    schedule(Math.min(MAX_BACKOFF, 5000 * 2 ** Math.min(fails, 6)))
    return { ok: false, error: e?.message || 'خطا', kind }
  }
}

const onOnline = () => { if (started) { fails = 0; syncNow({ quiet: true }) } }
const onVisible = () => { if (started && document.visibilityState === 'visible' && Date.now() - (st.last || 0) > 20000) syncNow({ quiet: true }) }
const onOffline = () => started && setStatus('offline')

async function start() {
  client = createClient({ url: cfg.url, id: cfg.id })
  store = await new SyncStore(idbPersist).init()
  engine = createEngine({ store, client, adapters })
  started = true; st.last = cfg.last || 0
  engine.reconcile(); setSink(onLocal)
  addEventListener('online', onOnline); addEventListener('offline', onOffline); document.addEventListener('visibilitychange', onVisible)
  setStatus(navigator.onLine ? 'idle' : 'offline')
}
function stop() {
  started = false; clearTimeout(timer); setSink(null)
  removeEventListener('online', onOnline); removeEventListener('offline', onOffline); document.removeEventListener('visibilitychange', onVisible)
}

/** در شروع برنامه (main.js). اگر پیش‌تر روشن شده بود، بی‌صدا از سر گرفته می‌شود. */
export async function initSync() {
  const c = readJson('sync', null)
  if (!isServiceUrl(c?.url) || !ID_RE.test(c?.id ?? '')) return
  cfg = c; emit()
  if (!c.on) return // خاموش: کلید می‌ماند تا «روشن‌کردن دوباره»
  await start(); schedule(1500)
}

/** روشن‌کردن: آدرس و کلید را می‌سنجد (ping)، سپس شروع و اولین همگام‌سازی. key خالی = کلید تازه. */
export async function enableSync({ url, key } = {}) {
  url = (url || serviceUrl()).trim(); key = (key || '').trim() || newKey()
  if (!isServiceUrl(url)) return { ok: false, error: 'آدرس سرویس معتبر نیست (باید آدرس Web App در script.google.com و به /exec ختم شود)' }
  if (!ID_RE.test(key)) return { ok: false, error: 'کلید همگام‌سازی نامعتبر است (۱۶ تا ۶۴ نویسهٔ حرف/عدد/خط‌تیره)' }
  try { await createClient({ url, id: key }).ping() } catch (e) { return { ok: false, error: e?.message || 'سرویس پاسخ نداد', kind: e?.kind } }
  if (started) { await store?.flush(); stop() }
  if (!cfg || cfg.id !== key) await idb.del('meta', 'sync') // کلید تازه = ساعت/صف/نشانگر تازه
  cfg = { url, id: key, on: true, last: 0 }; writeJson('sync', cfg)
  await start()
  const r = await syncNow()
  return { ...r, key }
}

/** خاموش‌کردن: ارسال/دریافت متوقف می‌شود؛ داده‌های محلی و ابری و کلید باقی می‌مانند (می‌شود دوباره روشن کرد). */
export async function disableSync() {
  if (!cfg) return
  await store?.flush(); stop()
  cfg = { ...cfg, on: false }; writeJson('sync', cfg); setStatus('off')
}
/** فراموشی کامل از این دستگاه (کلید، صف و ساعت‌ها). با wipe=true داده‌های ابری این کلید هم پاک می‌شود. */
export async function forgetSync({ wipe = false } = {}) {
  let res = { ok: true }
  if (wipe && cfg) { try { await createClient({ url: cfg.url, id: cfg.id }).wipe() } catch (e) { return { ok: false, error: e?.message || 'پاک‌کردن ابر ناموفق بود' } } }
  stop(); await store?.reset().catch(() => {}); await idb.del('meta', 'sync')
  removeKey('sync'); cfg = null; store = null; engine = null; client = null; fails = 0; st.last = 0
  setStatus('off'); return res
}
/** برای «حذف همهٔ داده‌های برنامه»: بدون تماس با ابر و بدون ارسال حذف‌ها. */
export function haltSyncForWipe() { stop(); store?.discard(); cfg = null; store = null; engine = null }
