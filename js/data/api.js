import { CONFIG } from '../config.js'

export class ApiError extends Error {
  constructor(message, { status = 0, network = false, aborted = false } = {}) { super(message); this.status = status; this.network = network; this.aborted = aborted }
}
const sleep = (ms, signal) => new Promise((res, rej) => {
  const t = setTimeout(res, ms)
  signal?.addEventListener('abort', () => { clearTimeout(t); rej(new ApiError('لغو شد', { aborted: true })) }, { once: true })
})

/** GET با timeout و تلاش مجدد (backoff). خطاهای 4xx (جز 429) تلاش مجدد ندارند. */
export async function apiGet(path, { signal, retries = 2, timeout = 15000 } = {}) {
  let last
  for (let i = 0; i <= retries; i++) {
    if (signal?.aborted) throw new ApiError('لغو شد', { aborted: true })
    const ctl = new AbortController()
    const onAbort = () => ctl.abort()
    signal?.addEventListener('abort', onAbort, { once: true })
    const timer = setTimeout(() => ctl.abort(), timeout)
    try {
      const r = await fetch(CONFIG.API_BASE + path, { headers: { accept: 'application/json' }, signal: ctl.signal })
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
