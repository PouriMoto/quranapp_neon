// پل بین لایهٔ state و همگام‌سازی. تا وقتی همگام‌سازی روشن نشده sink تهی است و track هیچ کاری نمی‌کند (هزینه صفر).
let sink = null
export const setSink = (fn) => { sink = fn }
export const isTracking = () => !!sink
/** key: کلید رکورد (records.js)، value: مقدار یا null برای حذف. */
export function track(key, value) { if (sink) { try { sink(key, value) } catch (e) { console.error(e) } } }
export const trackAll = (changes) => { if (sink) for (const c of changes) track(c.key, c.value) }
