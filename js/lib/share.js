import { CONFIG } from '../config.js'
import { toast } from '../ui/toast.js'
export const surahUrl = (s, ayah) => `${location.origin}${CONFIG.BASE_PATH}/quran/${s}${ayah ? `?ayah=${ayah}` : ''}`
/** لینک شنیدن: باز شدن آیه + دعوت به پخش (مرورگر بدون لمس کاربر اجازهٔ پخش خودکار نمی‌دهد). */
export const ayahListenUrl = (s, n) => `${surahUrl(s, n)}&play=1`
export async function shareLink(url, title, text = '') {
  if (navigator.share) {
    try { await navigator.share({ title, text, url }); return 'shared' } catch (e) { if (e?.name === 'AbortError') return 'cancel' }
  }
  try { await navigator.clipboard.writeText(url); toast('لینک کپی شد'); return 'copied' }
  catch {
    const t = Object.assign(document.createElement('textarea'), { value: url }); document.body.append(t); t.select()
    try { document.execCommand('copy'); toast('لینک کپی شد') } catch { toast('کپی نشد؛ لینک: ' + url) } t.remove(); return 'copied'
  }
}
export async function copyText(text, msg = 'کپی شد') {
  try { await navigator.clipboard.writeText(text); toast(msg) } catch { toast('کپی در این مرورگر پشتیبانی نشد', 'warn') }
}
/** اشتراک متن (Web Share یا کپی). */
export async function shareText(text, title) {
  if (navigator.share) {
    try { await navigator.share({ title, text }); return 'shared' } catch (e) { if (e?.name === 'AbortError') return 'cancel' }
  }
  await copyText(text, 'متن اشتراک کپی شد'); return 'copied'
}
