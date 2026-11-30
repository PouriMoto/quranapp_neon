import { $ } from '../lib/dom.js'
import { fa } from '../lib/format.js'
const QUOTES = [
  ['فَإِنَّ مَعَ الْعُسْرِ يُسْرًا', 'پس یقیناً با دشواری، آسانی است.', 'سوره شرح · آیه ۵'],
  ['وَاصْبِرْ وَمَا صَبْرُكَ إِلَّا بِاللَّهِ', 'و شکیبایی کن؛ شکیبایی تو جز به یاری خدا نیست.', 'سوره نحل · آیه ۱۲۷'],
  ['إِنَّ اللَّهَ مَعَ الصَّابِرِينَ', 'همانا خدا با شکیبایان است.', 'سوره بقره · آیه ۱۵۳'],
  ['لَا تَقْنَطُوا مِن رَّحْمَةِ اللَّهِ', 'از رحمت خدا نومید نشوید.', 'سوره زمر · آیه ۵۳'],
]
/** صفحهٔ شروع: فقط تا آماده‌شدن داده (حداقل کوتاه برای جلوگیری از چشمک؛ حداکثر ۶ ثانیه). */
export async function runBoot(ready) {
  const boot = $('#boot'); if (!boot) return
  let i = Math.floor(Math.random() * QUOTES.length), pct = 12
  const draw = () => { const q = QUOTES[i]; $('#bootQuote').textContent = q[0]; $('#bootTranslation').textContent = q[1]; $('#bootRef').textContent = q[2] }
  const setPct = (p, msg) => { pct = p; $('#bootProgress').style.width = p + '%'; $('#bootPercent').textContent = fa(p) + '٪'; if (msg) $('#bootSub').textContent = msg }
  draw(); setPct(pct, 'در حال آماده‌سازی…')
  const t = setInterval(() => { i = (i + 1) % QUOTES.length; draw() }, 2600)
  const reduce = document.documentElement.dataset.motion === 'reduce'
  const min = new Promise((r) => setTimeout(r, reduce ? 0 : 900))
  const max = new Promise((r) => setTimeout(r, 6000))
  const prog = setInterval(() => setPct(Math.min(90, pct + 9)), 250)
  await Promise.race([Promise.all([ready.catch(() => {}), min]), max])
  clearInterval(prog); clearInterval(t); setPct(100, 'آماده‌ایم')
  boot.classList.add('hide'); setTimeout(() => boot.remove(), 800)
}
