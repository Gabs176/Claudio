export const n = (x: number) => Math.round(x).toLocaleString('es')
export const compact = (x: number) =>
  Math.abs(x) >= 1e6 ? `${(x / 1e6).toLocaleString('es', { maximumFractionDigits: 1 })} M` : Math.abs(x) >= 1e4 ? `${Math.round(x / 1e3).toLocaleString('es')} mil` : n(x)
export const money = (m: number) => (m >= 1000 ? `${(m / 1000).toLocaleString('es', { maximumFractionDigits: 1 })} mil M USD` : `${m.toLocaleString('es', { maximumFractionDigits: 1 })} M USD`)
export const hora = (t: number) => (t < 1 ? `${Math.round(t * 60)} min` : `h ${Math.round(t * 10) / 10}`)
