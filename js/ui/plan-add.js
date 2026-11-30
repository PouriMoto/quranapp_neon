// افزودن آیه/سوره به مسیر حفظ از هر صفحه (جستجو، قرآن، گنجینه). منطق خالص در memorize/engine.js.
import { AYAH_COUNTS } from '../data/surah-static.js'
import { getPlan, setPlan } from '../state/memory.js'
import { addAyahToPlan, addRangeToPlan, inPlan } from '../memorize/engine.js'
import { surahByN } from '../data/surahs.js'
import { fa } from '../lib/format.js'
import { toast } from './toast.js'
import { navigate } from '../app/router.js'

const countOf = (s) => AYAH_COUNTS[s - 1] ?? 0
export const ayahInPlan = (s, n) => inPlan(getPlan(), s, n)
export const surahInPlan = (s) => { const p = getPlan(); return Array.from({ length: countOf(s) }, (_, i) => i + 1).every((n) => inPlan(p, s, n)) }
const go = { label: 'مسیر حفظ', fn: () => navigate('/memorize') }
function report(r, okText) {
  if (r.status === 'added' || r.status === 'extended') { setPlan(r.plan); toast(okText(r.status), '', go) }
  else if (r.status === 'exists') toast('این مورد از قبل در مسیر حفظ هست')
  else if (r.status === 'full') toast('مسیر حفظ پر است؛ چند بازه را در صفحهٔ حفظ ادغام یا حذف کنید', 'warn')
  return r.status
}
const nm = (s) => surahByN(s)?.fa ?? `سوره ${fa(s)}`
export const addAyahToMemorize = (s, n) => report(addAyahToPlan(getPlan(), s, n, countOf), (st) => (st === 'added' ? `آیهٔ ${fa(n)} ${nm(s)} به مسیر حفظ افزوده شد` : 'به بازهٔ مسیر حفظ اضافه شد'))
export const addSurahToMemorize = (s) => report(addRangeToPlan(getPlan(), s, 1, countOf(s), countOf), () => `${nm(s)} به مسیر حفظ افزوده شد`)
