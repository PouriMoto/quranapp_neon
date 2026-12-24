// پیکربندی مرکزی. مقدارهای «تأییدنشده» تا S1-verify با درخواست واقعی باید چک شوند (docs/api-contract.md).
const meta = document.querySelector('meta[name="app-base"]')
export const CONFIG = {
  API_BASE: 'https://api.quranhub.com/v1',
  API_FALLBACKS: ['https://api.alquran.cloud/v1'], // جایگزین‌ها به‌ترتیب (همان ساختار پاسخ)
  BASE_PATH: typeof window.__QN_BASE === 'string' ? window.__QN_BASE : (meta?.content || '').replace(/\/$/, ''), // مثلاً '/quran-neon' روی GitHub Pages پروژه‌ای
  ARABIC_EDITION: 'quran-simple',
  DEFAULT_TRANSLATION: 'fa.fooladvand',
  DEFAULT_RECITER: 'ar.abdulbasitmurattal.hafs', // تأییدشده با probe (۲۰۲۶-۱۱-۲۸)؛ شناسهٔ بدون «.hafs» خطای ۴۰۰ می‌دهد
  FIRST_BATCH: 5,   // اولین دسته: سریع برای شروع مطالعه
  BATCH: 25,        // دسته‌های پس‌زمینه
  SITE_NAME: 'قرآن نئون',
  SYNC_URL: '',     // آدرس Web App همگام‌سازی (Apps Script، به /exec ختم می‌شود). خالی = کاربر در تنظیمات می‌گذارد. docs/sync-setup.md
}
