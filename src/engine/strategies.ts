import { cityById, decisionById, decisionCost, DECISIONS } from './data'
import { simulate } from './simulate'
import type { DecisionId, Kpis, SimParams } from './types'

export interface Strategy {
  id: 'vidas' | 'equilibrada' | 'eficiente'
  titulo: string
  subtitulo: string
  decisions: DecisionId[]
  kpis: Kpis
  razones: { id: DecisionId; texto: string; vidas: number }[]
}

export interface StrategyReport {
  baseline: Kpis
  strategies: Strategy[]
  evaluadas: number
}

/**
 * Motor de decisión: evalúa todas las combinaciones de medidas que caben en el presupuesto
 * (2^8 = 256 simulaciones completas) y elige las mejores según tres criterios distintos.
 */
export function generateStrategies(p: SimParams, budgetM: number): StrategyReport {
  const city = cityById(p.cityId)
  const ids = DECISIONS.map((d) => d.id)
  const results: { decisions: DecisionId[]; kpis: Kpis }[] = []

  for (let mask = 0; mask < 1 << ids.length; mask++) {
    const set = ids.filter((_, i) => mask & (1 << i))
    const cost = set.reduce((a, id) => a + decisionCost(id, city), 0)
    if (cost > budgetM + 1e-9) continue
    results.push({ decisions: set, kpis: simulate(p, set, { lite: true }).kpis })
  }

  const baseline = results.find((r) => r.decisions.length === 0)!.kpis
  const vsl = (city.gdpPerCapita * 70) / 1e6 // valor estadístico de una vida, M USD

  const chosen = new Set<string>()
  const keyOf = (ds: DecisionId[]) => ds.join(',')
  /** mejor plan según `score`, evitando repetir un plan ya elegido si hay alternativa */
  const best = (score: (k: Kpis) => number) => {
    const sorted = [...results].sort((a, b) => score(a.kpis) - score(b.kpis))
    const pick = sorted.find((r) => !chosen.has(keyOf(r.decisions)) && Number.isFinite(score(r.kpis))) ?? sorted[0]
    chosen.add(keyOf(pick.decisions))
    return pick
  }

  const vidas = best((k) => k.fallecidos * 1e6 + k.costoRespuestaM)
  const equilibrada = best((k) => k.fallecidos * vsl + k.costoTotalM + k.recuperacionDias * 0.5)
  const saved = (k: Kpis) => baseline.fallecidos - k.fallecidos
  const minGain = saved(vidas.kpis) * 0.6
  const eficiente = best((k) => (saved(k) >= minGain && k.costoRespuestaM > 0 ? -saved(k) / k.costoRespuestaM : Infinity))

  const explain = (decisions: DecisionId[], kpis: Kpis) =>
    decisions
      .map((id) => {
        const without = simulate(p, decisions.filter((x) => x !== id), { lite: true }).kpis
        const vidasId = without.fallecidos - kpis.fallecidos
        const dias = without.recuperacionDias - kpis.recuperacionDias
        const info = decisionById(id)
        const partes: string[] = []
        if (vidasId > 0) partes.push(`salva ~${vidasId.toLocaleString('es')} vidas`)
        if (dias > 0) partes.push(`acorta la recuperación ${dias} días`)
        const pico = without.picoOcupacionHosp - kpis.picoOcupacionHosp
        if (pico > 5) partes.push(`baja la saturación hospitalaria ${pico} puntos`)
        if (partes.length === 0) partes.push('refuerza el resto de medidas')
        return { id, vidas: vidasId, texto: `${info.nombre(p.crisis)}: ${partes.join(', ')}.` }
      })
      .sort((a, b) => b.vidas - a.vidas)

  const make = (id: Strategy['id'], titulo: string, subtitulo: string, r: { decisions: DecisionId[]; kpis: Kpis }): Strategy => ({
    id,
    titulo,
    subtitulo,
    decisions: r.decisions,
    kpis: r.kpis,
    razones: explain(r.decisions, r.kpis),
  })

  return {
    baseline,
    evaluadas: results.length,
    strategies: [
      make('vidas', 'Máxima protección', 'Salva el mayor número de vidas posible con el presupuesto.', vidas),
      make('equilibrada', 'Equilibrada', 'Mejor balance entre vidas, coste económico y recuperación.', equilibrada),
      make('eficiente', 'Eficiente', 'La que más vidas salva por cada millón invertido.', eficiente),
    ],
  }
}
