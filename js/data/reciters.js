// ثبت مرکزی قاریان: نام عربی + پوشهٔ قاری در منابع صوتی جایگزین. هر قاریِ تازه فقط اینجا اضافه می‌شود.
// id = شناسهٔ edition بدون پسوند روایت (ar.alafasy.hafs → ar.alafasy). پوشه‌های everyayah از حافظه‌اند؛ tests/probe-mirrors.mjs درستی‌شان را می‌سنجد.
// qcom فقط برای مواردی است که در مستندات رسمی Quran.com دیده شد.
export const RECITERS = [
  { id: 'ar.abdulbasitmurattal', ar: 'عبد الباسط عبد الصمد (مرتل)', everyayah: 'Abdul_Basit_Murattal_192kbps' },
  { id: 'ar.abdulbasitmujawwad', ar: 'عبد الباسط عبد الصمد (مجوّد)', everyayah: 'Abdul_Basit_Mujawwad_128kbps', qcom: 'AbdulBaset/Mujawwad' },
  { id: 'ar.abdulsamad', ar: 'عبد الباسط عبد الصمد' },
  { id: 'ar.alafasy', ar: 'مشاري راشد العفاسي', everyayah: 'Alafasy_128kbps', qcom: 'Alafasy' },
  { id: 'ar.husary', ar: 'محمود خليل الحصري', everyayah: 'Husary_128kbps' },
  { id: 'ar.husarymujawwad', ar: 'محمود خليل الحصري (مجوّد)', everyayah: 'Husary_Mujawwad_128kbps' },
  { id: 'ar.minshawi', ar: 'محمد صديق المنشاوي (مرتل)', everyayah: 'Minshawy_Murattal_128kbps' },
  { id: 'ar.minshawimujawwad', ar: 'محمد صديق المنشاوي (مجوّد)', everyayah: 'Minshawy_Mujawwad_192kbps' },
  { id: 'ar.abdurrahmaansudais', ar: 'عبد الرحمن السديس', everyayah: 'Abdurrahmaan_As-Sudais_192kbps' },
  { id: 'ar.saoodshuraym', ar: 'سعود الشريم', everyayah: 'Saood_ash-Shuraym_128kbps' },
  { id: 'ar.mahermuaiqly', ar: 'ماهر المعيقلي', everyayah: 'MaherAlMuaiqly128kbps' },
  { id: 'ar.hudhaify', ar: 'علي بن عبد الرحمن الحذيفي', everyayah: 'Hudhaify_128kbps' },
  { id: 'ar.muhammadayyoub', ar: 'محمد أيوب', everyayah: 'Muhammad_Ayyoub_128kbps' },
  { id: 'ar.muhammadjibreel', ar: 'محمد جبريل', everyayah: 'Muhammad_Jibreel_128kbps' },
  { id: 'ar.abdullahbasfar', ar: 'عبد الله بصفر', everyayah: 'Abdullah_Basfar_192kbps' },
  { id: 'ar.shaatree', ar: 'أبو بكر الشاطري', everyayah: 'Abu_Bakr_Ash-Shaatree_128kbps' },
  { id: 'ar.hanirifai', ar: 'هاني الرفاعي', everyayah: 'Hani_Rifai_192kbps' },
  { id: 'ar.ahmedajamy', ar: 'أحمد بن علي العجمي', everyayah: 'Ahmed_ibn_Ali_al-Ajamy_128kbps_ketaballah.net' },
  { id: 'ar.ibrahimakhdar', ar: 'إبراهيم الأخضر', everyayah: 'Ibrahim_Akhdar_32kbps' },
  { id: 'ar.aymanswoaid', ar: 'أيمن سويد', everyayah: 'Ayman_Sowaid_64kbps' },
  { id: 'ar.abdullahawadaljuhani', ar: 'عبد الله عواد الجهني' },
  { id: 'ar.parhizgar', ar: 'شهريار برهيزكار' },
  { id: 'ar.yasseraldossari', ar: 'ياسر الدوسري' },
  { id: 'ar.nasseralqatami', ar: 'ناصر القطامي' },
  { id: 'ar.salahalbudair', ar: 'صلاح البدير' },
]
const BY_ID = new Map(RECITERS.map((r) => [r.id, r]))
export const baseId = (id) => String(id).split('.').slice(0, 2).join('.')
export const reciterMeta = (id) => BY_ID.get(baseId(id)) ?? null
/** نام عربی قاری؛ اگر نبود fallback (معمولاً نام انگلیسی API) یا شناسه. */
export const arabicName = (id, fallback = '') => reciterMeta(id)?.ar ?? (fallback || id)
