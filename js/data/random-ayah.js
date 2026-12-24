// آیهٔ تصادفی روی همهٔ ۶۲۳۶ آیه (هر آیه هم‌احتمال). خالص: rng قابل تزریق برای تست. prev: از تکرار پیاپی جلوگیری می‌کند.
import { AYAH_COUNTS } from './surah-static.js'
export const TOTAL_AYAHS = AYAH_COUNTS.reduce((a, b) => a + b, 0)
export function randomAyah(rng = Math.random, prev = null) {
  for (let t = 0; t < 5; t++) {
    let k = Math.min(TOTAL_AYAHS - 1, Math.floor(rng() * TOTAL_AYAHS)), s = 0
    while (k >= AYAH_COUNTS[s]) k -= AYAH_COUNTS[s++]
    const r = { s: s + 1, n: k + 1 }
    if (!prev || prev.s !== r.s || prev.n !== r.n) return r
  }
  return { s: prev.s === 1 ? 2 : 1, n: 1 }
}
