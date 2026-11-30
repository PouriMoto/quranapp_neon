// سرور محلی با fallback به index.html (شبیه‌ساز 404.html گیت‌هاب‌پیجز) — فقط برای توسعه/تست
import http from 'node:http'; import fs from 'node:fs'; import path from 'node:path'
const root = path.resolve(process.argv[2] || '.'), port = +process.argv[3] || 4173
const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.woff2': 'font/woff2', '.json': 'application/json', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json', '.png': 'image/png' }
http.createServer((req, res) => {
  let p = decodeURIComponent(new URL(req.url, 'http://x').pathname)
  let f = path.join(root, p)
  if (!f.startsWith(root) || !fs.existsSync(f) || fs.statSync(f).isDirectory()) f = path.join(root, 'index.html')
  res.writeHead(200, { 'content-type': types[path.extname(f)] || 'application/octet-stream' }); fs.createReadStream(f).pipe(res)
}).listen(port, () => console.log('http://localhost:' + port))
