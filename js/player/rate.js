export const RATES = [0.75, 1, 1.25, 1.5, 2]
export const nextRate = (r) => RATES[(RATES.indexOf(r) + 1) % RATES.length] ?? 1
export const sanitizeRate = (v) => (RATES.includes(v) ? v : 1)
export const rateLabel = (r) => `${r.toLocaleString('fa-IR')}×`
