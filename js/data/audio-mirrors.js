// منابع جایگزین صوت آیه (v0.2.4). اگر لینک صوت API باز نشد، پلیر/دانلود به‌ترتیب اینها را امتحان می‌کند.
// ساخت آدرس خالص و قابل‌تست است؛ سلامت هر منبع را tests/probe-mirrors.mjs روی ماشین شما می‌سنجد و data/mirrors-status.json را می‌سازد.
// نکته: در همهٔ این منابع سورهٔ ۱ با شمارش متن هم‌تراز است (آیهٔ ۱ = بسم‌الله)، پس برای حمد نیازی به تراز نیست.
import { AYAH_COUNTS } from './surah-static.js'
import { baseId } from './reciter-names.js'

const pad = (n) => String(n).padStart(3, '0')
const globalNo = (s, n) => AYAH_COUNTS.slice(0, s - 1).reduce((a, b) => a + b, 0) + n

// پوشهٔ قاری در everyayah.com (از حافظه؛ با probe-mirrors راستی‌آزمایی شود)
export const EVERYAYAH = {
  'ar.abdulbasitmurattal': 'Abdul_Basit_Murattal_192kbps', 'ar.abdulbasitmujawwad': 'Abdul_Basit_Mujawwad_128kbps', 'ar.alafasy': 'Alafasy_128kbps',
  'ar.husary': 'Husary_128kbps', 'ar.husarymujawwad': 'Husary_Mujawwad_128kbps', 'ar.minshawi': 'Minshawy_Murattal_128kbps', 'ar.minshawimujawwad': 'Minshawy_Mujawwad_192kbps',
  'ar.abdurrahmaansudais': 'Abdurrahmaan_As-Sudais_192kbps', 'ar.saoodshuraym': 'Saood_ash-Shuraym_128kbps', 'ar.mahermuaiqly': 'MaherAlMuaiqly128kbps',
  'ar.hudhaify': 'Hudhaify_128kbps', 'ar.muhammadayyoub': 'Muhammad_Ayyoub_128kbps', 'ar.muhammadjibreel': 'Muhammad_Jibreel_128kbps',
  'ar.abdullahbasfar': 'Abdullah_Basfar_192kbps', 'ar.shaatree': 'Abu_Bakr_Ash-Shaatree_128kbps', 'ar.hanirifai': 'Hani_Rifai_192kbps',
  'ar.ahmedajamy': 'Ahmed_ibn_Ali_al-Ajamy_128kbps_ketaballah.net', 'ar.ibrahimakhdar': 'Ibrahim_Akhdar_32kbps', 'ar.aymanswoaid': 'Ayman_Sowaid_64kbps',
}
// پوشه در verses.quran.com (فقط مواردی که در مستندات رسمی دیده شد)
export const QURANCOM = { 'ar.alafasy': 'Alafasy', 'ar.abdulbasitmujawwad': 'AbdulBaset/Mujawwad' }

export const MIRRORS = [
  { id: 'islamic', name: 'islamic.network', url: (r, s, n) => `https://cdn.islamic.network/quran/audio/128/${baseId(r)}/${globalNo(s, n)}.mp3` },
  { id: 'everyayah', name: 'everyayah.com', url: (r, s, n) => EVERYAYAH[baseId(r)] ? `https://everyayah.com/data/${EVERYAYAH[baseId(r)]}/${pad(s)}${pad(n)}.mp3` : null },
  { id: 'qcom', name: 'verses.quran.com', url: (r, s, n) => QURANCOM[baseId(r)] ? `https://verses.quran.com/${QURANCOM[baseId(r)]}/mp3/${pad(s)}${pad(n)}.mp3` : null },
]

let status = null // {ok:{<baseId>:[mirrorId…]}} از data/mirrors-status.json
export function setMirrorStatus(j) {
  status = j && j.v === 1 && j.ok && typeof j.ok === 'object' ? j.ok : null
}
export async function loadMirrorStatus(base = globalThis.__QN_BASE ?? '') {
  try { const r = await fetch(`${base}/data/mirrors-status.json`); if (r.ok) setMirrorStatus(await r.json()) } catch { /* اختیاری */ }
}
/** آدرس‌های جایگزین آیهٔ (s,n) به ترتیب اولویت؛ منبعی که probe آن را خراب دیده حذف می‌شود. */
export function mirrorUrls(reciter, s, n) {
  const known = status?.[baseId(reciter)]
  return MIRRORS.filter((m) => !known || known.includes(m.id)).map((m) => m.url(reciter, s, n)).filter(Boolean)
}
