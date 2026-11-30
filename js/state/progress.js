import { readJson, writeJson } from '../lib/storage.js'
/** آخرین موقعیت مطالعه {s, n, t} */
export const getLast = () => readJson('last', null)
export const setLast = (s, n) => writeJson('last', { s, n, t: Date.now() })
