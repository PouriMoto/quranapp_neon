// تشخیص تراز صوت حمد روی ماشین شما (با شبکهٔ واقعی): node tests/probe-fatiha.mjs [edition]
// خروجی را برای من بفرستید تا فرضیه (صوت API بدون بسم‌الله) تأیید/اصلاح شود.
const ed = process.argv[2] || 'ar.abdulbasitmurattal.hafs', api = 'https://api.quranhub.com/v1'
const get = async (u) => { const r = await fetch(u); if (!r.ok) throw new Error(u + ' → ' + r.status); return r.json() }
const head = async (u) => { try { const r = await fetch(u, { method: 'HEAD' }); return r.headers.get('content-length') } catch { return '?' } }
for (const s of [1, 2]) {
  const j = await get(`${api}/surah/${s}/${ed}`); const ay = (j.data?.ayahs ?? j.ayahs ?? [])
  console.log(`\nسورهٔ ${s}: ${ay.length} آیه`)
  for (const x of ay.slice(0, s === 1 ? 99 : 3)) console.log(' ', x.numberInSurah, x.number, x.audio, await head(x.audio))
}
try { const j = await get(`${api}/ayah/1:1/${ed}`); console.log('\n/ayah/1:1 →', JSON.stringify(j.data ?? j).slice(0, 300)) } catch (e) { console.log(e.message) }
