// خالص: قواعد سرور جایگزین API (بدون وابستگی به DOM).
/** شناسهٔ edition برای سرور جایگزین: پسوند روایت «.hafs» ندارد (Al Quran Cloud). سرور اصلی (۰) دست‌نخورده. */
export const forBase = (path, i) => (i === 0 ? path : path.replace(/(\/ar\.[a-z0-9]+)\.hafs/g, '$1'))
/** قرارداد جستجو در سرورها فرق دارد؛ فقط سرور اصلی. */
export const supportsFallback = (path) => !path.startsWith('/search/')
