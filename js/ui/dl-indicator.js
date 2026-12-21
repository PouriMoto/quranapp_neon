// نشانگر سراسری دانلود: نوار نازک بالای صفحه + toast پایان/خطا (با پیام VPN). فقط مصرف‌کنندهٔ صف دانلود است.
import { initQueue, onQueue, queueState, queueResume, VPN_HINT } from '../data/downloads.js'
import { toast } from './toast.js'
import { surahByN, loadSurahs } from '../data/surahs.js'
import { fa } from '../lib/format.js'

export async function initDownloadIndicator() {
  const bar = document.createElement('div'); bar.className = 'dl-topbar'; bar.hidden = true; bar.setAttribute('role', 'progressbar'); bar.setAttribute('aria-label', 'پیشرفت دانلود')
  const fill = document.createElement('i'); bar.append(fill); document.body.append(bar)
  let lastErr = null, left0 = 0
  const draw = (st) => {
    bar.hidden = !st.active && !st.error
    bar.classList.toggle('err', !!st.error)
    bar.setAttribute('aria-valuenow', String(st.pct)); fill.style.width = (st.error ? 100 : st.pct) + '%'
    if (st.error && st.error !== lastErr) {
      lastErr = st.error
      toast(`دانلود سورهٔ ${fa(st.error.s)} ناموفق بود` + (st.error.vpn ? ' — ' + VPN_HINT : ''), 'warn', { label: 'تلاش دوباره', fn: () => queueResume() })
    } else if (!st.error) lastErr = null
    left0 = st.list.length
  }
  onQueue(draw)
  await loadSurahs().catch(() => {})
  const { onQueueDone } = await import('../data/downloads.js')
  onQueueDone?.((s) => { const left = queueState().list.length; toast(`سورهٔ ${surahByN(s)?.fa ?? fa(s)} ذخیره شد` + (left ? ` · ${fa(left)} سورهٔ دیگر در صف` : ' · دانلودها تمام شد')) })
  await initQueue()
}
