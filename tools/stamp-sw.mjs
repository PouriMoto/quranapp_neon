// فهرست پیش‌کش و نام کش sw.js را از روی فایل‌های واقعی می‌سازد. بعد از هر تغییر فایل‌ها اجرا شود.
// node tools/stamp-sw.mjs [--check]   (--check: فقط بررسی؛ اگر کهنه باشد خطا می‌دهد)
import { fileURLToPath } from 'node:url'
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const DIRS = ['css', 'js', 'fonts', 'assets', 'data'].filter((d) => fs.existsSync(path.join(root, d)))
const SKIP = /^assets\/audio\// // نمونه صوت حجیم است؛ با اولین پخش کش می‌شود (sw.js)
const ROOT_FILES = ['index.html', 'manifest.webmanifest']
const walk = (d) => fs.readdirSync(path.join(root, d), { withFileTypes: true }).flatMap((e) => e.isDirectory() ? walk(path.join(d, e.name)) : [path.join(d, e.name)])
const files = [...ROOT_FILES, ...DIRS.flatMap(walk)].map((f) => f.split(path.sep).join('/')).filter((f) => !SKIP.test(f) && !/(^|\/)\./.test(f)).sort()
const version = /VERSION = '([^']+)'/.exec(fs.readFileSync(path.join(root, 'js/version.js'), 'utf8'))[1]
const h = crypto.createHash('sha1'); for (const f of files) { h.update(f); h.update(fs.readFileSync(path.join(root, f))) }
const hash = h.digest('hex').slice(0, 8)
const block = `/* STAMP:BEGIN */\nconst VERSION = '${version}'\nconst HASH = '${hash}'\nconst FILES = ${JSON.stringify(files, null, 1).replace(/\n\s*/g, ' ').replace('[ ', '[\n  ').replace(/", /g, '",\n  ').replace(' ]', '\n]')}\n/* STAMP:END */`
const p = path.join(root, 'sw.js'), src = fs.readFileSync(p, 'utf8')
const next = src.replace(/\/\* STAMP:BEGIN \*\/[\s\S]*\/\* STAMP:END \*\//, block)
if (process.argv.includes('--check')) { if (next !== src) { console.error('sw.js کهنه است: node tools/stamp-sw.mjs'); process.exit(1) } console.log('sw.js به‌روز است', version, hash, files.length + ' فایل'); process.exit(0) }
fs.writeFileSync(p, next); console.log('stamped', version, hash, files.length + ' فایل')
