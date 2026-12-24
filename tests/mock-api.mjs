// Mock با ساختار حدسی شبیه alquran.cloud — فقط برای تست؛ ساختار واقعی QuranHub هنوز تأیید نشده (docs/api-contract.md).
import { AYAH_COUNTS } from '../js/data/surah-static.js'
export const wav = (() => { const sr = 8000, n = sr * 0.6, b = Buffer.alloc(44 + n * 2); b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(sr, 24); b.writeUInt32LE(sr * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40); return b })()
const KNOWN = new Set(['quran-simple', 'fa.fooladvand', 'fa.makarem', 'ar.abdulbasitmurattal.hafs', 'ar.alafasy.hafs'])
const globalNo = (s, n) => AYAH_COUNTS.slice(0, s - 1).reduce((a, b) => a + b, 0) + n
export function installMock(ctx, opts = {}) {
  const log = []
  const o = { supportsOffset: true, failSurah: null, searchFail: null, searchDelay: 0, networkDown: false, hits: {}, ...opts }
  return Promise.all([
    opts.advClosed ? null : ctx.addInitScript(() => { try { localStorage.setItem('qn.adv.open', 'true') } catch {} }), // بخش «پیشرفتهٔ» تنظیمات در تست‌ها باز باشد
    ctx.route('https://api.quranhub.com/**', (route) => serve(route, 'quranhub')),
    ctx.route('https://api.alquran.cloud/**', (route) => serve(route, 'alquran')),
    ctx.route(/^https:\/\/(cdn\.islamic\.network|everyayah\.com|verses\.quran\.com)\//, (r) => { log.push('MIRROR:' + r.request().url()); return o.mirrorsUp ? r.fulfill({ status: 200, contentType: 'audio/wav', headers: { 'access-control-allow-origin': '*' }, body: wav }) : r.abort('internetdisconnected') }),
    ctx.route('https://cdn.mock/**', (r) => r.fulfill({ status: 200, contentType: 'audio/wav', headers: { 'access-control-allow-origin': '*' }, body: wav })),
  ]).then(() => ({ log, opts: o }))
  async function serve(route, host) {
      if (o.networkDown || o[host + 'Down']) return route.abort('internetdisconnected')
      o.hits[host] = (o.hits[host] || 0) + 1
      const u = new URL(route.request().url()); let p = u.pathname.replace('/v1', '')
      if (host === 'alquran') p = p.replace(/^(\/surah\/\d+\/ar\.[a-z0-9]+)$/, '$1.hafs').replace(/^\/(edition|surah)$/, '/$1/') // سرور اول: بدون .hafs و بدون «/» پایانی
      log.push(p + u.search)
      const json = (d, status = 200) => route.fulfill({ status, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(d) })
      if (p === '/surah/' || p === '/surah') return json({ code: 200, data: AYAH_COUNTS.map((c, i) => ({ number: i + 1, name: `سورة ${i + 1}`, englishName: `Surah ${i + 1}`, numberOfAyahs: c, revelationType: i % 5 ? 'Meccan' : 'Medinan' })) })
      if (p === '/edition/') return json({ code: 200, data: [
        { identifier: 'quran-simple', format: 'text', language: 'ar', type: 'quran', name: 'Simple' },
        { identifier: 'fa.fooladvand', format: 'text', language: 'fa', type: 'translation', name: 'فولادوند' },
        { identifier: 'fa.makarem', format: 'text', language: 'fa', type: 'translation', name: 'مکارم' },
        // مثل API واقعی (probe ۲۰۲۶-۱۱-۲۸): شناسهٔ صوتی با «.hafs» و ورودی تکراری
        { identifier: 'ar.abdulbasitmurattal.hafs', format: 'audio', language: 'ar', type: 'versebyverse', englishName: 'Abdul Basit Murattal' },
        { identifier: 'ar.abdulbasitmurattal.hafs', format: 'audio', language: 'ar', type: 'versebyverse', englishName: 'Abdul Basit Murattal' },
        { identifier: 'ar.alafasy.hafs', format: 'audio', language: 'ar', type: 'versebyverse', englishName: 'Alafasy' },
        { identifier: 'fa.hedayatfarfooladvand.hafs', format: 'audio', language: 'fa', type: 'translation', englishName: 'Hedayatfar' }] })
      const sm = p.match(/^\/search\/(.+)$/)
      if (sm) {
        // مثل probe: ترجمه با حروف عربی؛ edition پیش‌فرض fa.ayati. جستجو حساس به ي/ك عربی (⚠️ حدس)
        const kw = decodeURIComponent(sm[1]); log.push('SEARCH:' + kw)
        { const d = o.searchDelayFor?.[kw] ?? o.searchDelay; if (d) await new Promise((r) => setTimeout(r, d)) }
        if (o.searchFail) return json({ code: o.searchFail }, o.searchFail)
        const DB = [[2, 153, 'ای كسانی كه ایمان آورده‌اید از صبر و نماز یاری جویید'], [2, 155, 'و قطعا شما را به چیزی از ترس و گرسنگی آزمایش می‌كنیم و صبر پیشگان را مژده ده'], [3, 200, 'صبر كنید و پایداری ورزید'], [103, 3, 'جز كسانی كه ایمان آوردند و صبر و حق را سفارش كردند'], [1, 3, 'بخشنده مهربان'], [55, 1, 'رحمان'], [107, 4, 'پس وای بر نمازگزاران']]
        for (let i = 0; i < 30; i++) DB.push([4, 10 + i, `آیهٔ پرتکرار ${i} شکر`])
        const hits = DB.map(([a, b2, t]) => [a, b2, t.replace(/ی/g, 'ي').replace(/ک/g, 'ك')]).filter(([, , t]) => t.includes(kw))
        if (!hits.length) return json({ code: 404, status: 'NOT FOUND', data: 'No matches' }, 404)
        return json({ code: 200, status: 'OK', data: { keyword: kw, count: hits.length, ayahs: hits.map(([s, n, text]) => ({ number: globalNo(s, n), text, numberInSurah: n, surah: { number: s, name: `سورة ${s}`, englishName: `Surah ${s}` }, juz: 1, page: 1 })), surahs: [], edition: { identifier: 'fa.ayati', language: 'fa', name: 'آیتی', format: 'text', type: 'translation' } } })
      }
      const m = p.match(/^\/surah\/(\d+)\/(.+)$/)
      if (m) {
        const s = +m[1], ed = m[2]
        if (!KNOWN.has(ed)) return json({ code: 400, status: 'Error', data: 'Something went wrong: Edition not found' }, 400)
        if (o.failSurah === s) return json({ code: 500 }, 500)
        const all = Array.from({ length: AYAH_COUNTS[s - 1] }, (_, i) => ({ number: globalNo(s, i + 1), numberInSurah: i + 1, text: ed === 'quran-simple' ? (i === 0 && s === 1 ? '\uFEFF' : '') + (i === 0 && s !== 1 ? 'بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ ' : '') + `آیه ${i + 1} از ${s}` : ed.startsWith('fa.') ? `ترجمه ${s}:${i + 1} كه` : '', ...(ed.startsWith('ar.') ? { audio: `https://cdn.mock/${ed}/${globalNo(s, i + 1)}.wav` } : {}) }))
        if (s === 1 && ed.startsWith('ar.') && o.fatihaTexts !== false) { // مثل API واقعی (فرضیه): عبدالباسط بدون بسم‌الله شمرده می‌شود، العفاسی هم‌تراز متن
          const T = ed.startsWith('ar.alafasy') ? ['بِسْمِ ٱللَّهِ ٱلرَّحْمَٰنِ ٱلرَّحِيمِ', 'ٱلْحَمْدُ لِلَّهِ', 'ٱلرَّحْمَٰنِ', 'مَٰلِكِ', 'إِيَّاكَ', 'ٱهْدِنَا', 'صِرَٰطَ ٱلَّذِينَ أَنْعَمْتَ عَلَيْهِمْ غَيْرِ ٱلْمَغْضُوبِ'] : ['ٱلْحَمْدُ لِلَّهِ رَبِّ ٱلْعَٰلَمِينَ', 'ٱلرَّحْمَٰنِ ٱلرَّحِيمِ', 'مَٰلِكِ يَوْمِ ٱلدِّينِ', 'إِيَّاكَ نَعْبُدُ', 'ٱهْدِنَا ٱلصِّرَٰطَ', 'صِرَٰطَ ٱلَّذِينَ أَنْعَمْتَ عَلَيْهِمْ', 'غَيْرِ ٱلْمَغْضُوبِ عَلَيْهِمْ وَلَا ٱلضَّآلِّينَ']
          all.forEach((x, i) => { x.text = T[i] ?? '' })
        }
        let ay = all
        if (o.supportsOffset && u.searchParams.has('limit')) { const off = +u.searchParams.get('offset') || 0; ay = all.slice(off, off + +u.searchParams.get('limit')) }
        return json({ code: 200, data: { number: s, name: `سورة ${s}`, numberOfAyahs: all.length, ayahs: ay } })
      }
      return json({ code: 404 }, 404)
  }
}
