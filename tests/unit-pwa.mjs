// نگهبان انتشار: sw.js با فایل‌ها هم‌خوان، manifest/آیکون‌ها سالم، مسیرهای مطلق/مخرب نیست. node tests/unit-pwa.mjs
import { fileURLToPath } from 'node:url'
import fs from 'node:fs'; import path from 'node:path'; import { execFileSync } from 'node:child_process'
const R = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
let pass = 0, fail = 0
const ok = (c, m) => { c ? pass++ : fail++; console.log((c ? '✅ ' : '❌ ') + m) }
let stamped = true; try { execFileSync('node', [path.join(R, 'tools/stamp-sw.mjs'), '--check'], { stdio: 'pipe' }) } catch { stamped = false }
ok(stamped, 'sw.js به‌روز است (اگر ❌: node tools/stamp-sw.mjs)')
const sw = fs.readFileSync(path.join(R, 'sw.js'), 'utf8'); const files = JSON.parse(/const FILES = (\[[\s\S]*?\])\n/.exec(sw)[1])
ok(files.every((f) => fs.existsSync(path.join(R, f))), 'همهٔ فایل‌های پیش‌کش وجود دارند')
const jsAll = (d) => fs.readdirSync(path.join(R, d), { withFileTypes: true }).flatMap((e) => e.isDirectory() ? jsAll(d + '/' + e.name) : [d + '/' + e.name])
ok(jsAll('js').every((f) => files.includes(f)) && jsAll('css').every((f) => files.includes(f)), 'همهٔ js/css در پیش‌کش')
ok(files.includes('index.html') && files.includes('manifest.webmanifest') && !files.some((f) => /^(tests|docs|apps-script)\//.test(f)), 'پوسته هست؛ tests/docs/apps-script نیست')
const ver = /VERSION = '([^']+)'/.exec(fs.readFileSync(path.join(R, 'js/version.js'), 'utf8'))[1]
ok(/VERSION = '(.+)'/.exec(sw)[1] === ver && ver === '0.2.4', 'نسخهٔ sw.js = js/version.js = 0.2')
const man = JSON.parse(fs.readFileSync(path.join(R, 'manifest.webmanifest'), 'utf8'))
ok(man.icons.every((i) => fs.existsSync(path.join(R, i.src)) && !i.src.startsWith('/')), 'آیکون‌های manifest موجود و نسبی')
ok([man.start_url, man.scope, man.id, ...man.shortcuts.map((s) => s.url)].every((u) => u.startsWith('./')), 'manifest: همه مسیرها نسبی (سازگار با زیرپوشهٔ GitHub Pages)')
const png = (f) => { const b = fs.readFileSync(path.join(R, f)); return [b.readUInt32BE(16), b.readUInt32BE(20)] }
ok(png('assets/icons/icon-192.png').join() === '192,192' && png('assets/icons/icon-512.png').join() === '512,512' && png('assets/icons/icon-maskable-512.png').join() === '512,512', 'اندازهٔ واقعی آیکون‌ها')
ok(fs.existsSync(path.join(R, '.nojekyll')) && fs.existsSync(path.join(R, '404.html')), '.nojekyll و 404.html')
const idx = fs.readFileSync(path.join(R, 'index.html'), 'utf8')
ok(!/(href|src)="\/[^\/]/.test(idx), 'index.html: بدون href/src مطلق (/…)')
const bad = jsAll('js').concat(jsAll('css')).filter((f) => /(?:fetch\(|src=|href=|url\()\s*['"]?\/(?!\/)[a-z]/i.test(fs.readFileSync(path.join(R, f), 'utf8')))
ok(bad.length === 0, 'js/css: بدون آدرس مطلق به ریشه ' + bad.join(','))
ok(/segments = \/\\\.github\\\.io\$\/i\.test/.test(fs.readFileSync(path.join(R, '404.html'), 'utf8')), '404.html: تشخیص خودکار زیرپوشه')
ok(!files.some((f) => /^assets\/audio\//.test(f)), 'نمونه صوت در پیش‌کش SW نیست (با اولین پخش کش می‌شود)')
console.log(`\n${pass} passed, ${fail} failed`); process.exit(fail ? 1 : 0)
