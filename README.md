# قرآن نئون (QuranHub Neon)
قرآن‌خوان استاتیک و local-first، مکمل haramapp. بدون build.

```
node tests/serve.mjs . 4173     # http://localhost:4173
node tests/e2e.mjs              # تست‌ها (playwright + mock API)
node tests/probe-api.mjs        # تأیید API واقعی (روی کامپیوتر خودتان)
node tests/e2e-pwa.mjs          # PWA + شبیه‌ساز GitHub Pages
```
## متن و صوت همراه اپ (بدون VPN برای کاربران)
روی کامپیوتر خودتان (با شبکهٔ آزاد یا VPN سیستم؛ Node ≥ 18) یک بار اجرا کنید و خروجی را commit کنید:
```
node tools/fetch-quran-text.mjs            # data/text-quran-simple.json و data/text-fa.fooladvand.json
node tools/fetch-sample-audio.mjs          # assets/audio/sample (عبدالباسط، سوره‌های ۱ و ۱۱۲)
node tools/fetch-quran-text.mjs --verify   # اعتبارسنجی
node tools/stamp-sw.mjs                    # همیشه بعد از تغییر فایل‌ها
```
اسکریپت‌ها ادامه‌پذیرند (قطع شد = دوباره اجرا). فایل‌های `data/` و `assets/audio/` باید در مخزن باشند (`.gitignore` آن‌ها را حذف نمی‌کند).

## انتشار روی GitHub Pages (نسخهٔ v0.1)
1. همهٔ فایل‌ها را در ریشهٔ مخزن بگذارید (شامل `.nojekyll`، `sw.js`، `manifest.webmanifest`، `404.html`).
2. Settings → Pages → یکی از دو راه: **GitHub Actions** (فایل `.github/workflows/pages.yml` آماده است) یا **Deploy from a branch → main / (root)**.
3. آدرس `https://USER.github.io/REPO/` بدون هیچ تنظیم دستی کار می‌کند: `app-base` روی `auto` است (روی github.io نام مخزن را برمی‌دارد؛ روی دامنهٔ اختصاصی یا ریشه، مبنا خالی است) و `404.html` هم خودکار است. فقط اگر مسیر دیگری می‌خواهید، `<meta name="app-base" content="/مسیر">` را دستی بگذارید.
4. **بعد از هر تغییر فایل‌ها:** `node tools/stamp-sw.mjs` (فهرست پیش‌کش و نام کش `sw.js` را نو می‌کند تا کاربران اعلان «نسخهٔ جدید» بگیرند). `node tools/stamp-sw.mjs --check` فقط بررسی می‌کند. شمارهٔ نسخه در `js/version.js`.
5. PWA فقط روی https کار می‌کند (github.io مشکلی ندارد). پس از اولین باز شدن، مرورگر پاپ‌آپ نصب را نشان می‌دهد (iOS: راهنمای «افزودن به صفحهٔ اصلی»).
(راهنماهای `docs/` و `ai-handoff.md` عمداً در `.gitignore`اند و فقط روی کامپیوتر نگه داشته می‌شوند؛ راهنمای انتشار: `docs/deploy.md`.)
