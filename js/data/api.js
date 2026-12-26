import { toast } from '../ui/toast.js'
import { sourcesFor, pathFor } from './sources.js'

export class ApiError extends Error {
  constructor(message, { status = 0, network = false, aborted = false } = {}) { super(message); this.status = status; this.network = network; this.aborted = aborted }
}
const sleep = (ms, signal) => new Promise((res, rej) => {
  const t = setTimeout(res, ms)
  signal?.addEventListener('abort', () => { clearTimeout(t); rej(new ApiError('لغو شد', { aborted: true })) }, { once: true })
})
const retryable = (e) => !e.status || e.status >= 500 || e.status === 429

// منبعی که اخیراً جواب داده تا ۵ دقیقه اول امتحان می‌شود (تا هر درخواست پشت سرور خراب معطل نماند)
let preferred = '', preferredAt = 0

/** GET از اولین منبعی که جواب بدهد (ترتیب و تعریف منابع: sources.js). خطای شبکه/۵xx → منبع بعدی با toast؛ ۴xx (مثلاً edition ناموجود) هم → منبع بعدی بی‌صدا. */
export async function apiGet(path, opts = {}) {
  let list = sourcesFor(path)
  if (Date.now() - preferredAt < 300000 && list.some((s) => s.id === preferred)) list = [list.find((s) => s.id === preferred), ...list.filter((s) => s.id !== preferred)]
  let first
  for (let k = 0; k < list.length; k++) {
    const src = list[k]
    try {
      // تا وقتی منبع دیگری مانده، زیاد معطل نمی‌شویم؛ منبع آخر فرصت کامل دارد
      const quick = k < list.length - 1 ? { retries: 0, timeout: 8000 } : { retries: list.length > 1 ? 1 : opts.retries }
      const r = await getFrom(src.base, pathFor(src, path), { ...opts, ...quick })
      preferred = src.id; preferredAt = Date.now(); return r
    } catch (e) {
      if (e.aborted) throw e
      first ??= e
      if (k < list.length - 1 && retryable(e)) toast('سرور پاسخ نداد؛ سرور جایگزین امتحان می‌شود. کمی صبر کنید…', 'warn')
    }
  }
  throw first
}

/** GET با timeout و تلاش مجدد (backoff) از یک پایگاه مشخص. خطاهای 4xx (جز 429) تلاش مجدد ندارند. */
async function getFrom(base, path, { signal, retries = 2, timeout = 15000 } = {}) {
  let last
  for (let i = 0; i <= retries; i++) {
    if (signal?.aborted) throw new ApiError('لغو شد', { aborted: true })
    const ctl = new AbortController()
    const onAbort = () => ctl.abort()
    signal?.addEventListener('abort', onAbort, { once: true })
    const timer = setTimeout(() => ctl.abort(), timeout)
    try {
      const r = await fetch(base + path, { headers: { accept: 'application/json' }, signal: ctl.signal })
      if (!r.ok) {
        last = new ApiError('HTTP ' + r.status, { status: r.status })
        if (!retryable(last)) throw last
      } else {
        const json = await r.json()
        if (json && typeof json.code === 'number' && json.code !== 200) throw new ApiError('API code ' + json.code, { status: json.code })
        return json
      }
    } catch (e) {
      if (signal?.aborted) throw new ApiError('لغو شد', { aborted: true })
      if (e instanceof ApiError && !retryable(e)) throw e
      last = e instanceof ApiError ? e : new ApiError(ctl.signal.aborted ? 'زمان درخواست تمام شد' : 'اتصال برقرار نشد', { network: true })
    } finally { clearTimeout(timer); signal?.removeEventListener('abort', onAbort) }
    if (i < retries) await sleep(600 * 2 ** i, signal)
  }
  throw last ?? new ApiError('خطای ناشناخته')
}
