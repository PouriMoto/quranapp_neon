import { mirrorUrls, setMirrorStatus, MIRRORS } from '../js/data/audio-mirrors.js'
import { forBase } from '../js/data/api-fallback.js'
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? '✅ ' : '❌ ') + m) }
const u = mirrorUrls('ar.alafasy.hafs', 2, 255)
ok(u[0] === 'https://cdn.islamic.network/quran/audio/128/ar.alafasy/262.mp3', 'شمارهٔ سراسری آیه: ۲:۲۵۵ = ۲۶۲ (' + u[0] + ')')
ok(u.includes('https://everyayah.com/data/Alafasy_128kbps/002255.mp3') && u.includes('https://verses.quran.com/Alafasy/mp3/002255.mp3'), 'آدرس everyayah و quran.com')
ok(mirrorUrls('ar.abdulbasitmurattal.hafs', 1, 1)[0].endsWith('/1.mp3') && mirrorUrls('ar.abdulbasitmurattal.hafs', 114, 6)[0].endsWith('/6236.mp3'), 'اولین و آخرین آیه: ۱ و ۶۲۳۶')
const unk = mirrorUrls('ar.nobody.hafs', 1, 1); ok(unk.length === 1 && unk[0].includes('ar.nobody'), 'قاری ناشناخته: فقط islamic.network')
setMirrorStatus({ v: 1, ok: { 'ar.alafasy': ['everyayah'] } })
const f = mirrorUrls('ar.alafasy.hafs', 1, 1); ok(f.length === 1 && f[0].includes('everyayah'), 'وضعیت probe: فقط منبع سالم')
setMirrorStatus(null); ok(mirrorUrls('ar.alafasy.hafs', 1, 1).length === 3, 'بدون وضعیت: همه')
ok(MIRRORS.every((m) => m.id && m.name), 'متادیتای منابع')
ok(forBase('/surah/1/ar.alafasy.hafs', 1) === '/surah/1/ar.alafasy' && forBase('/surah/1/ar.alafasy.hafs', 0) === '/surah/1/ar.alafasy.hafs' && forBase('/surah/1/quran-simple?offset=0&limit=5', 1) === '/surah/1/quran-simple?offset=0&limit=5', 'forBase: پسوند .hafs فقط برای سرور جایگزین حذف می‌شود')
import { probeMirrors } from './probe-mirrors.mjs'
{
  const fake = async (url) => ({ status: /everyayah/.test(url) ? 404 : 206, arrayBuffer: async () => new ArrayBuffer(/quran\.com/.test(url) ? 10 : 2048) })
  const r = await probeMirrors(['ar.alafasy', 'ar.nobody'], fake)
  ok(JSON.stringify(r.ok['ar.alafasy']) === '["islamic"]' && JSON.stringify(r.ok['ar.nobody']) === '["islamic"]', 'probe-mirrors: فقط منبع سالم (۴۰۴ و فایل کوچک رد)')
  ok(r.detail.find((d) => d.reciter === 'ar.nobody' && d.mirror === 'everyayah')?.why === 'نگاشت ندارد', 'قاری بی‌نگاشت: دلیل روشن')
  const thrower = async () => { throw Object.assign(new Error('fetch failed'), { cause: { code: 'ENOTFOUND' } }) }
  ok((await probeMirrors(['ar.alafasy'], thrower)).detail.every((d) => !d.ok && d.why === 'ENOTFOUND' || d.why === 'نگاشت ندارد'), 'خطای شبکه: ok=false با کد')
}
console.log(`${pass} ✅ ${fail} ❌`); process.exit(fail ? 1 : 0)
