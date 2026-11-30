const P = 'qn.'
export function readJson(key, fallback) {
  try { const v = localStorage.getItem(P + key); return v == null ? fallback : JSON.parse(v) } catch { return fallback }
}
export function writeJson(key, value) {
  try { localStorage.setItem(P + key, JSON.stringify(value)); return true } catch { return false }
}
export function removeKey(key) { try { localStorage.removeItem(P + key) } catch { /* ignore */ } }
