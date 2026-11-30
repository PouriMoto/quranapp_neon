// IndexedDB با fallback حافظه‌ای (حالت خصوصی/مرورگر بدون پشتیبانی). مقدارها structured-clone می‌شوند.
const NAME = 'quranhub-neon', VERSION = 1
export const STORES = ['meta', 'text', 'audio', 'fav']
let dbp = null
const mem = Object.fromEntries(STORES.map((s) => [s, new Map()]))
export let idbAvailable = true

function open() {
  if (dbp) return dbp
  dbp = new Promise((resolve) => {
    if (!('indexedDB' in globalThis)) { idbAvailable = false; return resolve(null) }
    let req
    try { req = indexedDB.open(NAME, VERSION) } catch { idbAvailable = false; return resolve(null) }
    req.onupgradeneeded = () => { for (const s of STORES) if (!req.result.objectStoreNames.contains(s)) req.result.createObjectStore(s) }
    req.onsuccess = () => resolve(req.result)
    req.onerror = () => { idbAvailable = false; resolve(null) }
    req.onblocked = () => { idbAvailable = false; resolve(null) }
  })
  return dbp
}
const wrap = (r) => new Promise((res, rej) => { r.onsuccess = () => res(r.result); r.onerror = () => rej(r.error) })

export async function get(store, key) {
  const db = await open()
  if (!db) return mem[store].get(key) ?? null
  try { return (await wrap(db.transaction(store).objectStore(store).get(key))) ?? null } catch { return mem[store].get(key) ?? null }
}
export async function put(store, key, value) {
  const db = await open()
  if (!db) { mem[store].set(key, value); return true }
  try { await wrap(db.transaction(store, 'readwrite').objectStore(store).put(value, key)); return true }
  catch (e) { mem[store].set(key, value); return false }
}
export async function del(store, key) {
  mem[store].delete(key)
  const db = await open(); if (!db) return
  try { await wrap(db.transaction(store, 'readwrite').objectStore(store).delete(key)) } catch { /* ignore */ }
}
export async function keys(store) {
  const db = await open()
  if (!db) return [...mem[store].keys()]
  try { return await wrap(db.transaction(store).objectStore(store).getAllKeys()) } catch { return [...mem[store].keys()] }
}
export async function entries(store) {
  const db = await open()
  if (!db) return [...mem[store].entries()]
  try {
    const os = db.transaction(store).objectStore(store)
    const [k, v] = await Promise.all([wrap(os.getAllKeys()), wrap(os.getAll())])
    return k.map((key, i) => [key, v[i]])
  } catch { return [...mem[store].entries()] }
}
export async function clear(store) {
  mem[store].clear()
  const db = await open(); if (!db) return
  try { await wrap(db.transaction(store, 'readwrite').objectStore(store).clear()) } catch { /* ignore */ }
}
/** نوشتن چند رکورد در یک تراکنش. entries: [[key, value], …] */
export async function putMany(store, entries) {
  const db = await open()
  if (!db) { for (const [k, v] of entries) mem[store].set(k, v); return true }
  try {
    await new Promise((res, rej) => {
      const tx = db.transaction(store, 'readwrite'), os = tx.objectStore(store)
      for (const [k, v] of entries) os.put(v, k)
      tx.oncomplete = res; tx.onerror = () => rej(tx.error); tx.onabort = () => rej(tx.error)
    })
    return true
  } catch { for (const [k, v] of entries) mem[store].set(k, v); return false }
}
