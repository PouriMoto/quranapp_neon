// کلاینت Apps Script Web App. همهٔ فراخوانی‌ها POST با Content-Type: text/plain (درخواست «ساده» → بدون preflight CORS).
// ⚠️ رفتار واقعی (ریدایرکت ۳۰۲ و هدر CORS) روی استقرار واقعی با tests/probe-sync.mjs تأیید می‌شود.
export class SyncError extends Error {
  constructor(kind, message, extra = {}) { super(message); this.kind = kind; Object.assign(this, extra) } // kind: network | http | format | server
}
export const URL_RE = /^https:\/\/script\.google\.com\/(?:a\/macros\/[A-Za-z0-9.-]+\/|macros\/)s\/[A-Za-z0-9_-]{10,200}\/exec$/
export const isServiceUrl = (u) => typeof u === 'string' && URL_RE.test(u.trim())

export function createClient({ url, id, fetchImpl, timeout = 20000 }) {
  async function call(action, body = {}) {
    const f = fetchImpl ?? globalThis.fetch.bind(globalThis)
    const ctl = new AbortController(), timer = setTimeout(() => ctl.abort(), timeout)
    let r
    try { r = await f(url, { method: 'POST', headers: { 'content-type': 'text/plain;charset=utf-8' }, body: JSON.stringify({ v: 1, action, id, ...body }), redirect: 'follow', credentials: 'omit', signal: ctl.signal }) }
    catch { throw new SyncError('network', ctl.signal.aborted ? 'زمان درخواست تمام شد' : 'اتصال برقرار نشد') }
    finally { clearTimeout(timer) }
    if (!r.ok) throw new SyncError('http', 'HTTP ' + r.status, { status: r.status })
    let j; try { j = JSON.parse(await r.text()) } catch { throw new SyncError('format', 'پاسخ سرویس JSON نیست؛ آدرس را بررسی کنید و مطمئن شوید دسترسی «Anyone» است') }
    if (!j || j.ok !== true) throw new SyncError('server', j?.error || 'خطای سرویس', { code: j?.error })
    return j
  }
  return {
    ping: () => call('ping'),
    push: (ops) => call('push', { ops }),
    pull: (since, limit = 1000) => call('pull', { since, limit }),
    wipe: () => call('wipe'),
  }
}
