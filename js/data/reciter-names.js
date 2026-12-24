// نام قاریان به رسم‌الخط عربی (S19). کلید = شناسهٔ edition بدون پسوند روایت (ar.alafasy.hafs → ar.alafasy). ناشناخته = نام انگلیسی API.
export const RECITER_AR = {
  'ar.abdulbasitmurattal': 'عبد الباسط عبد الصمد (مرتل)', 'ar.abdulbasitmujawwad': 'عبد الباسط عبد الصمد (مجوّد)', 'ar.abdulsamad': 'عبد الباسط عبد الصمد',
  'ar.abdullahbasfar': 'عبد الله بصفر', 'ar.abdurrahmaansudais': 'عبد الرحمن السديس', 'ar.abdullahawadaljuhani': 'عبد الله عواد الجهني',
  'ar.shaatree': 'أبو بكر الشاطري', 'ar.ahmedajamy': 'أحمد بن علي العجمي', 'ar.alafasy': 'مشاري راشد العفاسي', 'ar.hanirifai': 'هاني الرفاعي',
  'ar.husary': 'محمود خليل الحصري', 'ar.husarymujawwad': 'محمود خليل الحصري (مجوّد)', 'ar.hudhaify': 'علي بن عبد الرحمن الحذيفي',
  'ar.ibrahimakhdar': 'إبراهيم الأخضر', 'ar.mahermuaiqly': 'ماهر المعيقلي', 'ar.minshawi': 'محمد صديق المنشاوي (مرتل)', 'ar.minshawimujawwad': 'محمد صديق المنشاوي (مجوّد)',
  'ar.muhammadayyoub': 'محمد أيوب', 'ar.muhammadjibreel': 'محمد جبريل', 'ar.saoodshuraym': 'سعود الشريم', 'ar.aymanswoaid': 'أيمن سويد',
  'ar.parhizgar': 'شهريار برهيزكار', 'ar.yasseraldossari': 'ياسر الدوسري', 'ar.nasseralqatami': 'ناصر القطامي', 'ar.salahalbudair': 'صلاح البدير',
}
export const baseId = (id) => String(id).split('.').slice(0, 2).join('.')
/** نام عربی قاری؛ اگر نبود fallback (معمولاً نام انگلیسی API). */
export const arabicName = (id, fallback = '') => RECITER_AR[id] ?? RECITER_AR[baseId(id)] ?? (fallback || id)
