import { CONFIG } from '../config.js'
import { toast } from '../ui/toast.js'
import { forBase, supportsFallback } from './api-fallback.js'

export class ApiError extends Error {
  constructor(message, { status = 0, network = false, aborted = false } = {}) { super(message); this.status = status; this.network = network; this.aborted = aborted }
}
const sleep = (ms, signal) => new Promise((res, rej) => {
  const t = setTimeout(res, ms)
  signal?.addEventListener('abort', () => { clearTimeout(t); rej(new ApiError('لغو شد', { aborted: true })) }, { once: true })
})

// ——— چند API: اگر سرور اصلی جواب نداد، به‌ترتیب جایگزین‌ها (با همان ساختار) امتحان می‌شوند؛ بعد از موفقیت، همان تا ۵ دقیقه ترجیح داده می‌شود.
let preferred = 0, preferredAt = 0
const bases = () => [CONFIG.API_BASE, ...(CONFIG.API_FALLBACKS || [])]

/** GET با timeout و تلاش مجدد (backoff) و جایگزینی خودکار سرور. خطاهای 4xx (جز 429) تلاش مجدد ندارند. */
export async function apiGet(path, opts = {}) {
  const all = bases(), order = supportsFallback(path) ? all.map((_, i) => i) : [0]
  if (Date.now() - preferredAt > 300000) preferred = 0
  const start = order.includes(preferred) ? preferred : 0
  const seq = [start, ...order.filter((i) => i !== start)]
  let last
  for (let k = 0; k < seq.length; k++) {
    const i = seq[k]
    try {
      const r = await apiGetFrom(all[i], forBase(path, i), { ...opts, retries: seq.length > 1 ? Math.min(opts.retries ?? 2, 1) : opts.retries })
      if (i !== preferred) { preferred = i; preferredAt = Date.now() }
      return r
    } catch (e) {
      last = e
      if (e.aborted || (e.status && e.status < 500 && e.status !== 429)) throw e
      if (k < seq.length - 1) toast('سرور اصلی پاسخ نداد؛ سرور جایگزین امتحان می‌شود. کمی صبر کنید…', 'warn')
    }
  }
  throw last
}
async function apiGetFrom(base, path, { signal, retries = 2, timeout = 15000 } = {}) {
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
        const retry = r.status >= 500 || r.status === 429
        last = new ApiError('HTTP ' + r.status, { status: r.status })
        if (!retry) throw last
      } else {
        const json = await r.json()
        if (json && typeof json.code === 'number' && json.code !== 200) throw new ApiError('API code ' + json.code, { status: json.code })
        return json
      }
    } catch (e) {
      if (signal?.aborted) throw new ApiError('لغو شد', { aborted: true })
      if (e instanceof ApiError && e.status && !(e.status >= 500 || e.status === 429)) throw e
      last = e instanceof ApiError ? e : new ApiError(ctl.signal.aborted ? 'زمان درخواست تمام شد' : 'اتصال برقرار نشد', { network: true })
    } finally { clearTimeout(timer); signal?.removeEventListener('abort', onAbort) }
    if (i < retries) await sleep(600 * 2 ** i, signal)
  }
  throw last ?? new ApiError('خطای ناشناخته')
}
