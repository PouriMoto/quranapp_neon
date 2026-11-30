// نرمال‌سازی تحمل‌پذیر (مثل POC): ساختار دقیق پاسخ QuranHub هنوز با درخواست واقعی تأیید نشده است.
export const pick = (o, ...keys) => { for (const k of keys) if (o?.[k] != null) return o[k]; return '' }
export const dataOf = (x) => x?.data ?? x?.results ?? x
export function listOf(x) {
  const d = dataOf(x)
  return Array.isArray(d) ? d : (d?.surahs || d?.ayahs || d?.verses || d?.results || [])
}
export function ayahsOf(payload) {
  const d = dataOf(payload)
  if (Array.isArray(d)) return d
  return d?.ayahs || d?.verses || d?.surah?.ayahs || []
}
export const totalOf = (payload) => Number(pick(dataOf(payload), 'numberOfAyahs', 'number_of_ayahs', 'ayahCount')) || 0
/** آیهٔ نرمال‌شده: {n: شمارهٔ آیه در سوره، text, audio} */
export function ayahItem(a, i, offset = 0) {
  return {
    n: Number(pick(a, 'numberInSurah', 'number_in_surah', 'ayahNumber', 'ayah_number')) || offset + i + 1,
    text: String(pick(a, 'text', 'textArabic', 'text_uthmani', 'translation') || '').replace(/^\uFEFF/, ''),
    audio: pick(a, 'audio', 'audioUrl', 'audio_url') || '',
  }
}
export function surahMeta(s) {
  const type = String(pick(s, 'revelationType', 'revelation_type')).toLowerCase()
  return {
    n: Number(pick(s, 'number', 'id', 'surahNumber')) || 0,
    ar: pick(s, 'name', 'arabicName', 'arabic_name'),
    en: pick(s, 'englishName', 'english_name'),
    count: Number(pick(s, 'numberOfAyahs', 'number_of_ayahs', 'ayahCount')) || 0,
    type: type.includes('mecc') || type.includes('mak') ? 'meccan' : type.includes('medin') ? 'medinan' : '',
  }
}
