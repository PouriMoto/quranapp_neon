// تنها جای تعریف «از کجا داده می‌گیریم» (API متن/فهرست و منابع صوت). بدون وابستگی به DOM تا ابزارهای Node هم استفاده کنند.
// ترتیب = اولویت. سرور خودمان (QuranHub) اول است؛ اگر تا چند ثانیه جواب ندهد Al Quran Cloud امتحان می‌شود. شناسهٔ ذخیره‌شده در اپ (prefs/IDB/دانلود) شکل QuranHub است (ar.x.hafs)؛
// هر منبع در edition() آن را به شکل خودش درمی‌آورد.
import { AYAH_COUNTS } from './surah-static.js'
import { RECITERS, baseId } from './reciters.js'

export const API_SOURCES = [
  { id: 'quranhub', name: 'QuranHub', base: 'https://api.quranhub.com/v1', edition: (id) => id, search: true },
  { id: 'alquran', name: 'Al Quran Cloud', base: 'https://api.alquran.cloud/v1', edition: (id) => id.replace(/\.hafs$/, ''), fix: (p) => p.replace(/\/$/, ''), search: false },
]
/** مسیر /surah|ayah/…/{edition}؟ را با شناسهٔ edition همان منبع می‌سازد. */
export const pathFor = (src, path) => (src.fix?.(path) ?? path).replace(/^(\/(?:surah|ayah)\/[^/?]+\/)([^?]+)/, (_, p, ed) => p + src.edition(ed))
/** منابعی که این مسیر را پشتیبانی می‌کنند (جستجو فقط منبعی که قرارداد /search/{q}?language= دارد). */
export const sourcesFor = (path) => API_SOURCES.filter((s) => s.search || !path.startsWith('/search/'))
/** فهرست edition صوتی منبع جایگزین بدون «.hafs» است؛ به شکل ذخیره‌شدهٔ اپ برمی‌گردانیم. */
export const canonicalAudioId = (id) => (/^[a-z]{2}\.[a-z0-9]+$/.test(id) ? id + '.hafs' : id)

// ——— منابع صوت آیه (بر لینک صوتِ خود API مقدم‌اند؛ لینک API فقط پشتیبان است). ترتیب = اولویت بر اساس سرعت سنجیدهٔ شما (everyayah سریع‌تر بود).
const pad = (n) => String(n).padStart(3, '0')
const globalNo = (s, n) => AYAH_COUNTS.slice(0, s - 1).reduce((a, b) => a + b, 0) + n
const meta = (r) => RECITERS.find((x) => x.id === baseId(r))
export const AUDIO_MIRRORS = [
  { id: 'everyayah', name: 'everyayah.com', url: (r, s, n) => meta(r)?.everyayah ? `https://everyayah.com/data/${meta(r).everyayah}/${pad(s)}${pad(n)}.mp3` : null },
  { id: 'islamic', name: 'islamic.network', cors: false, /* بدون هدر CORS (probe-net): فقط پخش، نه fetch/دانلود */ url: (r, s, n) => `https://cdn.islamic.network/quran/audio/128/${baseId(r)}/${globalNo(s, n)}.mp3` },
  { id: 'qcom', name: 'verses.quran.com', url: (r, s, n) => meta(r)?.qcom ? `https://verses.quran.com/${meta(r).qcom}/mp3/${pad(s)}${pad(n)}.mp3` : null },
]
