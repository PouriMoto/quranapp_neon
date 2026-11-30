// اجرا روی کامپیوتر خودتان (نه سندباکس): node tests/probe-api.mjs
// ساختار واقعی QuranHub را چاپ می‌کند تا docs/api-contract.md تأیید شود. خروجی را برای AI بفرستید.
const B = 'https://api.quranhub.com/v1'
const get = async (p) => { const r = await fetch(B + p); const t = await r.text(); let j; try { j = JSON.parse(t) } catch { j = t.slice(0, 200) } return { status: r.status, j } }
const shape = (o, d = 0) => (o && typeof o === 'object' && d < 3 ? (Array.isArray(o) ? `[${o.length}] ` + (o[0] ? JSON.stringify(shape(o[0], d + 1)) : '') : Object.fromEntries(Object.entries(o).slice(0, 14).map(([k, v]) => [k, shape(v, d + 1)]))) : typeof o === 'string' ? o.slice(0, 60) : o)
for (const p of ['/surah/', '/surah/1/quran-simple', '/surah/2/quran-simple?offset=0&limit=5', '/surah/1/fa.fooladvand', '/surah/1/ar.abdulbasitmurattal.hafs', '/edition/', '/ayah/2:255/fa.fooladvand', '/search/' + encodeURIComponent('صبر') + '?language=fa']) {
  try { const { status, j } = await get(p); console.log('\n##', p, status); console.log(JSON.stringify(shape(j), null, 1).slice(0, 1400)) } catch (e) { console.log('\n##', p, 'ERROR', e.message) }
}
const e = (await get('/edition/')).j; const l = e?.data ?? e
if (Array.isArray(l)) { console.log('\nفارسی متن:', l.filter((x) => x.language === 'fa' && x.format === 'text').map((x) => x.identifier).join(', ')); console.log('صوتی:', l.filter((x) => x.format === 'audio').map((x) => x.identifier).join(', ')) }
