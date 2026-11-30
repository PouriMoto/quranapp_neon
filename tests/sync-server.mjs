// سرور آزمایشی: همان Core.gs واقعی در vm + ذخیره‌سازی حافظه‌ای؛ برای تست واحد و e2e (دو «دستگاه» با یک سرور).
import fs from 'node:fs'; import vm from 'node:vm'; import path from 'node:path'; import { fileURLToPath } from 'node:url'
const here = path.dirname(fileURLToPath(import.meta.url))
export const SERVICE_URL = 'https://script.google.com/macros/s/AKfycbTESTTESTTEST/exec'
export function createSyncServer({ clock = () => Date.now() } = {}) {
  const ctx = vm.createContext({ JSON, Math, Date, Array, Object, String, Number, isFinite, parseInt }); // محیط کم‌دسترس
  vm.runInContext(fs.readFileSync(path.join(here, '../apps-script/Core.gs'), 'utf8'), ctx, { filename: 'Core.gs' })
  const tabs = new Map(), log = []
  const store = {
    read: (id) => (tabs.get(id) ?? []).map((r) => ({ ...r })),
    write: (id, rows) => { const t = tabs.get(id) ?? []; for (const r of rows) { const i = t.findIndex((x) => x.k === r.k); i >= 0 ? (t[i] = { ...r }) : t.push({ ...r }) } tabs.set(id, t) },
    wipe: (id) => tabs.delete(id),
  }
  const state = { down: false, delay: 0, html: false, status: 200 }
  return {
    tabs, log, state, ctx,
    handle: (req) => JSON.parse(JSON.stringify(ctx.qnHandle(JSON.parse(JSON.stringify(req)), store, clock()))),
    rows: (id) => (tabs.get(id) ?? []).map((r) => ({ ...r })),
    /** نصب روی context پلی‌رایت: پاسخ مثل Web App (text/plain→JSON، CORS باز) */
    async install(browserCtx) {
      await browserCtx.route('https://script.google.com/**', async (route) => {
        const req = route.request(), cors = { 'access-control-allow-origin': '*' }
        log.push(req.method() + ' ' + req.headers()['content-type'])
        if (state.down) return route.abort('internetdisconnected')
        if (state.delay) await new Promise((r) => setTimeout(r, state.delay))
        if (state.html) return route.fulfill({ status: 200, contentType: 'text/html', headers: cors, body: '<html>Sign in</html>' })
        if (state.status !== 200) return route.fulfill({ status: state.status, headers: cors, body: 'err' })
        let body; try { body = JSON.parse(req.postData() || '{}') } catch { body = null }
        log.push(body?.action)
        return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(this.handle(body)) })
      })
    },
  }
}
