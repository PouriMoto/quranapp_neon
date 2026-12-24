// نمونه صوت همراه اپ (S18): assets/audio/sample/manifest.json + <surah>/<ayah>.mp3 — پخش بدون API/VPN.
// با tools/fetch-sample-audio.mjs ساخته می‌شود. نبودن فایل = اپ مثل قبل از API می‌خواند.
export const SAMPLE_BASE = 'assets/audio/sample'

/** اعتبارسنجی manifest: {v:1, reciter, name, ext, surahs:{"1":7,…}} → همان یا null (خالص). */
export function parseSampleManifest(j) {
  if (!j || j.v !== 1 || !/^[A-Za-z0-9_.-]{1,80}$/.test(j.reciter || '') || !/^[a-z0-9]{2,5}$/.test(j.ext || '') || !j.surahs || typeof j.surahs !== 'object') return null
  const surahs = {}
  for (const [k, c] of Object.entries(j.surahs)) { const s = +k; if (Number.isInteger(s) && s >= 1 && s <= 114 && Number.isInteger(c) && c >= 1 && c <= 286) surahs[s] = c }
  const bismillah = /^[A-Za-z0-9_.-]{1,60}$/.test(j.bismillah || '') ? j.bismillah : ''
  return Object.keys(surahs).length ? { v: 1, reciter: j.reciter, name: String(j.name || ''), ext: j.ext, surahs, bismillah } : null
}
let mp = null
export function loadSample(base = globalThis.__QN_BASE ?? '') {
  return (mp ??= fetch(`${base}/${SAMPLE_BASE}/manifest.json`).then((r) => (r.ok ? r.json() : null)).then(parseSampleManifest).catch(() => null))
}
export const resetSampleCache = () => { mp = null }
export const sampleUrl = (m, s, n, base = globalThis.__QN_BASE ?? '') => `${base}/${SAMPLE_BASE}/${s}/${n}.${m.ext}`
/** فهرست آیات نمونه برای این قاری/سوره (هم‌شکل streamSurah) یا null. */
export async function sampleItems(reciter, s) {
  const m = await loadSample()
  if (!m || m.reciter !== reciter || !m.surahs[s]) return null
  return Array.from({ length: m.surahs[s] }, (_, i) => ({ n: i + 1, text: '', audio: sampleUrl(m, s, i + 1) }))
}
export const hasSample = async (reciter, s) => !!(await sampleItems(reciter, s))
/** آدرس صوت «بسم‌الله» همراه اپ برای این قاری (یا ''). */
export async function sampleBismillah(reciter, base = globalThis.__QN_BASE ?? '') {
  const m = await loadSample(); return m && m.reciter === reciter && m.bismillah ? `${base}/${SAMPLE_BASE}/${m.bismillah}` : ''
}
