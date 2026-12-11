import { cityById, decisionCost } from './data'
import type { Cell, DecisionId, Kpis, SimEvent, SimParams, SimResult, TimePoint } from './types'

export const HOURS = 72
const GRID = 15

/** Generador pseudoaleatorio determinista (misma semilla = misma simulación) */
export function mulberry32(seed: number) {
  let a = seed >>> 0
  return () => {
    a = (a + 0x6d2b79f5) >>> 0
    let t = a
    t = Math.imul(t ^ (t >>> 15), t | 1)
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61)
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

/** Ruido suave: rejilla gruesa 5x5 interpolada */
function valueNoise(rng: () => number) {
  const n = 5
  const g = Array.from({ length: n * n }, () => rng())
  return (u: number, v: number) => {
    const x = Math.min(n - 1.001, Math.max(0, u * (n - 1)))
    const y = Math.min(n - 1.001, Math.max(0, v * (n - 1)))
    const x0 = Math.floor(x), y0 = Math.floor(y)
    const fx = x - x0, fy = y - y0
    const a = g[y0 * n + x0], b = g[y0 * n + x0 + 1]
    const c = g[(y0 + 1) * n + x0], d = g[(y0 + 1) * n + x0 + 1]
    return a * (1 - fx) * (1 - fy) + b * fx * (1 - fy) + c * (1 - fx) * fy + d * fx * fy
  }
}

const clamp = (x: number, lo = 0, hi = 1) => Math.min(hi, Math.max(lo, x))
/** Rampa 0→1 que empieza en `start` y tarda `dur` horas */
const ramp = (t: number, start: number, dur: number) => (t < start ? 0 : clamp((t - start) / Math.max(dur, 0.01)))

const fmtN = (n: number) => Math.round(n).toLocaleString('es')

export interface SimOptions {
  lite?: boolean
}

export function simulate(p: SimParams, decisions: DecisionId[], opts: SimOptions = {}): SimResult {
  const city = cityById(p.cityId)
  const d = new Set(decisions)
  const rng = mulberry32(p.seed)
  const I = clamp(p.intensity / 10, 0.05, 1)
  const R = city.radiusKm
  const cellKm = (2 * R) / GRID
  const kmLat = 1 / 110.574
  const kmLng = 1 / (111.32 * Math.cos((city.lat * Math.PI) / 180))

  const nPop = valueNoise(rng)
  const nVul = valueNoise(rng)
  const nSoil = valueNoise(rng)
  const nElev = valueNoise(rng)

  // ---------- Celdas de la ciudad ----------
  const cells: Cell[] = []
  const xs: number[] = [], ys: number[] = [], vul: number[] = [], elev: number[] = []
  let wSum = 0
  const weights: number[] = []
  for (let i = 0; i < GRID; i++) {
    for (let j = 0; j < GRID; j++) {
      const x = -R + (j + 0.5) * cellKm
      const y = R - (i + 0.5) * cellKm
      const u = j / (GRID - 1), v = i / (GRID - 1)
      const r = Math.hypot(x, y)
      const w = Math.exp(-((r / (R * 0.6)) ** 2)) * (0.4 + nPop(u, v))
      weights.push(w)
      wSum += w
      xs.push(x); ys.push(y)
      vul.push(city.vulnerability * (0.7 + 0.6 * nVul(u, v)))
      elev.push(nElev(u, v))
      cells.push({
        lat: city.lat + y * kmLat,
        lng: city.lng + x * kmLng,
        latSize: cellKm * kmLat,
        lngSize: cellKm * kmLng,
        pop: 0,
      })
    }
  }
  cells.forEach((c, k) => (c.pop = (weights[k] / wSum) * city.population))
  const pop = cells.map((c) => c.pop)
  const nC = cells.length

  const ex = (p.epicenter.lng - city.lng) / kmLng
  const ey = (p.epicenter.lat - city.lat) / kmLat
  const distE = xs.map((x, k) => Math.hypot(x - ex, ys[k] - ey))

  // ---------- Tiempos de respuesta ----------
  const delay = p.responseDelayH * (d.has('logistica') ? 0.6 : 1)
  const boost = d.has('logistica') ? 1.25 : 1
  const alertT = d.has('comunicacion') ? Math.min(delay, 0.5) : delay
  const hospitalT = delay + 8
  const shelterT = delay + 4
  const energyT = delay + 2
  const containmentT = p.crisis === 'apagon' ? alertT : delay
  const evacCompliance = d.has('comunicacion') ? 0.85 : 0.65

  // ---------- Severidad estática por celda ----------
  let sev0: number[] = new Array(nC).fill(0)
  const events: SimEvent[] = []
  const crisisName = { terremoto: 'Terremoto', inundacion: 'Lluvias torrenciales', apagon: 'Fallo en la red eléctrica', emergencia: 'Fuga de gas tóxico' }[p.crisis]
  events.push({ t: 0, tipo: 'crisis', texto: `${crisisName} en ${city.name}.` })

  // sectores eléctricos (apagón)
  const sectorOf = xs.map((x, k) => {
    const a = Math.atan2(ys[k], x)
    return Math.floor(((a + Math.PI) / (2 * Math.PI)) * 6) % 6
  })
  const sectorDownAt: number[] = new Array(6).fill(Infinity)
  const sectorUpAt: number[] = new Array(6).fill(0)

  if (p.crisis === 'terremoto') {
    const reach = R * (0.2 + 0.55 * I)
    sev0 = distE.map((dist, k) => clamp(I ** 1.2 * Math.exp(-dist / reach) * (0.7 + 0.6 * nSoil(k % GRID / (GRID - 1), Math.floor(k / GRID) / (GRID - 1)))))
  } else if (p.crisis === 'inundacion') {
    // río que cruza la ciudad pasando por el punto elegido
    const ang = rng() * Math.PI
    const dx = Math.cos(ang), dy = Math.sin(ang)
    sev0 = xs.map((x, k) => {
      const distRiver = Math.abs((x - ex) * dy - (ys[k] - ey) * dx)
      return clamp(I * 1.5 - elev[k] * 0.9 - (distRiver / R) * (1.6 - I * 0.6))
    })
  } else if (p.crisis === 'apagon') {
    const epiSector = (() => {
      const a = Math.atan2(ey, ex)
      return Math.floor(((a + Math.PI) / (2 * Math.PI)) * 6) % 6
    })()
    const total = Math.max(1, Math.ceil(I * 6))
    const initial = Math.max(1, Math.ceil(total / 2))
    const cascadeAt = 1.5
    const contained = d.has('contencion') && containmentT <= cascadeAt
    const finalDown = contained ? initial : total
    const baseDur = 4 + 60 * I ** 1.4
    for (let s = 0; s < finalDown; s++) {
      const sec = (epiSector + s) % 6
      sectorDownAt[sec] = s < initial ? 0 : cascadeAt
      const repairBoost = d.has('energia') ? 0.45 : 1
      // la reparación solo acelera una vez que arranca la respuesta
      const natural = baseDur * (0.6 + 0.6 * rng())
      const repairStart = Math.max(0, energyT - sectorDownAt[sec])
      const withCrews = repairStart + (natural - repairStart) * repairBoost / boost
      sectorUpAt[sec] = sectorDownAt[sec] + Math.max(2, d.has('energia') ? Math.min(natural, withCrews) : natural)
    }
    if (finalDown > initial) {
      events.push({ t: cascadeAt, tipo: 'alerta', texto: `Fallo en cascada: caen ${finalDown - initial} sectores más de la red.` })
    } else if (contained && total > initial) {
      events.push({ t: cascadeAt, tipo: 'exito', texto: 'El deslastre de carga evitó el fallo en cascada.' })
    }
    sev0 = sectorOf.map((s) => (sectorDownAt[s] < Infinity ? 1 : 0))
  } else {
    const wr = (p.windDeg * Math.PI) / 180
    const wx = Math.sin(wr), wy = Math.cos(wr)
    const L = R * (0.3 + 0.9 * I)
    sev0 = xs.map((x, k) => {
      const rx = x - ex, ry = ys[k] - ey
      const along = rx * wx + ry * wy
      const cross = Math.abs(rx * wy - ry * wx)
      const near = Math.exp(-Math.hypot(rx, ry) / 1.2)
      const width = 0.8 + Math.max(0, along) * 0.3
      const plume = along > -0.5 ? Math.exp(-Math.max(0, along) / L) * Math.exp(-(cross ** 2) / (2 * width ** 2)) : 0
      return clamp(I * Math.max(near, plume) * 1.2)
    })
  }

  // ---------- Bucle temporal ----------
  const cap0 = city.population * 0.0005
  const meanSev = sev0.reduce((a, s, k) => a + s * pop[k], 0) / city.population
  const hospDamage = p.crisis === 'terremoto' ? clamp(meanSev * 1.2, 0, 0.6) : p.crisis === 'inundacion' ? clamp(meanSev * 0.5, 0, 0.3) : 0

  let fallecidos = 0, heridosTot = 0, heridosActivos = 0, atrapados = 0
  let maxAfectados = 0, maxDesplazados = 0, maxSinLuz = 0, picoOcup = 0
  let horasLuz = 0 // persona-horas sin electricidad
  let leak = 1
  const peakS: number[] = new Array(nC).fill(0)
  const frames: number[][] = []
  const timeline: TimePoint[] = []
  const aftershockT = 8 + Math.floor(rng() * 22)
  let hospFull = false, peakFloodLogged = false, allPowerLogged = false
  let D0 = 0

  const decisionsLogged = new Set<string>()
  const logDecision = (t: number, id: DecisionId, start: number, texto: string) => {
    if (d.has(id) && t >= start && !decisionsLogged.has(id)) {
      decisionsLogged.add(id)
      events.push({ t: Math.round(start * 10) / 10, tipo: 'respuesta', texto })
    }
  }

  for (let t = 0; t <= HOURS; t++) {
    logDecision(t, 'comunicacion', alertT, 'Se emite la alerta masiva a la población.')
    logDecision(t, 'evacuacion', alertT + 1, p.crisis === 'terremoto' ? 'Comienza el desalojo de edificios dañados.' : 'Comienza la evacuación de las zonas de riesgo.')
    logDecision(t, 'rescate', delay + 1, 'Llegan los equipos de búsqueda y rescate.')
    logDecision(t, 'contencion', containmentT, {
      terremoto: 'Se corta el suministro de gas en la zona afectada.',
      inundacion: 'Se levantan diques temporales y se activan bombas.',
      apagon: 'Se aísla la red para frenar la propagación.',
      emergencia: 'Un equipo especializado trabaja para sellar la fuga.',
    }[p.crisis])
    logDecision(t, 'hospitales', hospitalT, 'Hospitales de campaña operativos.')
    logDecision(t, 'albergues', shelterT, 'Abren los albergues con agua y alimentos.')
    logDecision(t, 'energia', energyT, 'Generadores instalados en hospitales; cuadrillas reparando la red.')
    logDecision(t, 'logistica', delay, 'Fuerzas armadas apoyan con helicópteros y camiones.')

    // capacidad hospitalaria
    let cap = cap0 * (1 - hospDamage)
    if (d.has('hospitales')) cap += cap0 * 1.2 * ramp(t, hospitalT, 12) * boost

    // evacuación / protección
    const evac = d.has('evacuacion') ? evacCompliance * ramp(t, alertT + 1, 8 / boost) : 0
    const shelterInPlace = d.has('comunicacion') && p.crisis === 'emergencia' ? 0.5 * ramp(t, alertT, 1) : 0

    let afectados = 0, desplazados = 0, sinLuz = 0
    const frame: number[] = new Array(nC)
    let dDeaths = 0, dInj = 0

    if (p.crisis === 'terremoto') {
      for (let k = 0; k < nC; k++) {
        const s = sev0[k]
        frame[k] = s
        if (s > 0.25) afectados += pop[k]
        desplazados += pop[k] * s ** 2 * 0.6
        if (s > 0.45) sinLuz += pop[k] * (1 - Math.max(0.5 * ramp(t, 12, 60), d.has('energia') ? 0.7 * ramp(t, energyT, 24) : 0))
      }
      if (t === 0) {
        for (let k = 0; k < nC; k++) {
          const s = sev0[k]
          dDeaths += pop[k] * vul[k] * 0.0025 * s ** 3
          dInj += pop[k] * vul[k] * 0.02 * s ** 2 * (d.has('comunicacion') && t >= alertT ? 0.95 : 1)
          atrapados += pop[k] * vul[k] * 0.008 * s ** 3
        }
        D0 = dDeaths
      } else {
        const rescueRate = 0.02 + (d.has('rescate') ? 0.09 * ramp(t, delay + 1, 6) * boost : 0)
        const dieRate = 0.012 * (1 + t / 48)
        const rescued = atrapados * rescueRate
        const died = atrapados * dieRate
        atrapados = Math.max(0, atrapados - rescued - died)
        dDeaths += died
        dInj += rescued
        // incendios por fugas de gas
        if (t <= 12) dDeaths += D0 * 0.012 * (d.has('contencion') && t >= delay ? 0.25 : 1)
        if (t === aftershockT) {
          const f = d.has('evacuacion') ? 1 - evac * 0.8 : 1
          dDeaths += D0 * 0.1 * f
          dInj += D0 * 0.6 * f
          events.push({ t, tipo: 'alerta', texto: `Réplica fuerte de magnitud ${(3.5 + p.intensity * 0.35).toFixed(1)}${d.has('evacuacion') ? '; el desalojo previo limita los daños.' : ' sobre edificios aún ocupados.'}` })
        }
      }
    } else if (p.crisis === 'inundacion') {
      const peak = 1 - (d.has('contencion') ? 0.3 * ramp(t, delay, 6) : 0)
      const water = t <= 40 ? Math.min(1, t / 20) : Math.max(0.15, 1 - (t - 40) / (d.has('contencion') && t >= delay ? 22 : 45))
      if (t === 20 && !peakFloodLogged) {
        peakFloodLogged = true
        events.push({ t, tipo: 'alerta', texto: 'El río alcanza su nivel máximo; las zonas bajas quedan anegadas.' })
      }
      const protect = Math.max(evac, 0.1, d.has('comunicacion') ? 0.25 * ramp(t, alertT, 4) : 0)
      for (let k = 0; k < nC; k++) {
        const s = clamp(sev0[k] * water * peak)
        frame[k] = s
        peakS[k] = Math.max(peakS[k], s)
        if (s > 0.1) afectados += pop[k]
        desplazados += pop[k] * peakS[k] * 0.6
        if (s > 0.35) sinLuz += pop[k] * (d.has('energia') ? 1 - 0.6 * ramp(t, delay + 6, 18) : 1)
        dDeaths += pop[k] * vul[k] * s ** 2 * (1 - protect) * 0.000025 * (d.has('rescate') ? 1 - 0.55 * ramp(t, delay + 1, 4) : 1)
      }
      dInj += dDeaths * 7
    } else if (p.crisis === 'apagon') {
      for (let k = 0; k < nC; k++) {
        const s = sectorOf[k]
        const off = t >= sectorDownAt[s] && t < sectorUpAt[s]
        const fading = t >= sectorUpAt[s] - 4 && t < sectorUpAt[s] ? (sectorUpAt[s] - t) / 4 : 1
        frame[k] = off ? fading : 0
        if (off) sinLuz += pop[k]
        if (off) afectados += pop[k]
      }
      if (t > 4) {
        const hospitalProtection = d.has('hospitales') && t >= hospitalT ? 0.5 : 1
        const energyProtection = d.has('energia') && t >= energyT ? 0.6 : 1
        const shelterProtection = d.has('albergues') && t >= shelterT ? 0.75 : 1
        const prot = hospitalProtection * energyProtection * shelterProtection
        dDeaths += sinLuz * city.vulnerability * 2.2e-7 * prot
      }
      dInj += sinLuz * 4e-6 * (d.has('comunicacion') && t >= alertT ? 0.6 : 1)
      if (t > 0 && sinLuz === 0 && !allPowerLogged && sectorUpAt.some((u) => u > 0)) {
        allPowerLogged = true
        events.push({ t, tipo: 'exito', texto: 'Se restablece el suministro eléctrico en toda la ciudad.' })
      }
    } else {
      const hl = 14 * (d.has('contencion') ? 1 - 0.65 * ramp(t, delay + 1, 3) : 1)
      const T = Math.min(1, t / 2) * leak
      if (t >= 2) leak *= Math.exp(-1 / Math.max(hl, 1))
      const protect = 1 - (1 - evac) * (1 - shelterInPlace)
      for (let k = 0; k < nC; k++) {
        const s = clamp(sev0[k] * T)
        frame[k] = s
        if (s > 0.08) afectados += pop[k]
        desplazados += pop[k] * (sev0[k] > 0.3 ? evac : 0)
        dInj += pop[k] * s * (1 - protect) * 0.0007
        dDeaths += pop[k] * vul[k] * s ** 2 * (1 - protect) * 0.00002
      }
      if (t === 3) events.push({ t, tipo: 'alerta', texto: `La nube tóxica avanza ${Math.round(R * (0.3 + 0.9 * I))} km a favor del viento.` })
    }

    // heridos y saturación hospitalaria
    heridosActivos += dInj
    heridosTot += dInj
    const sinAtender = Math.max(0, heridosActivos - cap)
    dDeaths += sinAtender * 0.0015
    heridosActivos = Math.max(0, heridosActivos - Math.min(heridosActivos, cap) * 0.03)
    const ocup = cap > 0 ? heridosActivos / cap : 0
    if (ocup > 1 && !hospFull) {
      hospFull = true
      events.push({ t, tipo: 'alerta', texto: `Hospitales saturados: ${Math.round(ocup * 100)} % de su capacidad.` })
    }

    // desplazados sin refugio
    const albergados = desplazados * (0.15 + (d.has('albergues') ? 0.7 * ramp(t, shelterT, 12) : 0))
    dDeaths += Math.max(0, desplazados - albergados) * 1.5e-6

    fallecidos += dDeaths
    maxAfectados = Math.max(maxAfectados, afectados)
    maxDesplazados = Math.max(maxDesplazados, desplazados)
    maxSinLuz = Math.max(maxSinLuz, sinLuz)
    picoOcup = Math.max(picoOcup, ocup)
    horasLuz += sinLuz

    if (!opts.lite) frames.push(frame)
    timeline.push({
      t,
      fallecidos: Math.round(fallecidos),
      heridos: Math.round(heridosTot),
      atrapados: Math.round(atrapados),
      afectados: Math.round(afectados),
      sinLuz: Math.round(sinLuz),
      desplazados: Math.round(desplazados),
      albergados: Math.round(albergados),
      ocupacionHosp: Math.round(ocup * 100),
    })
  }

  if (p.crisis === 'apagon' && !allPowerLogged) {
    events.push({ t: HOURS, tipo: 'alerta', texto: 'A las 72 h todavía hay sectores sin electricidad.' })
  }

  // ---------- Economía y recuperación ----------
  const gdpH = city.gdpPerCapita / 8760
  let perdidas = 0
  if (p.crisis === 'terremoto') perdidas = sev0.reduce((a, s, k) => a + pop[k] * s ** 2 * city.gdpPerCapita * 1.4, 0) * (d.has('contencion') ? 0.85 : 1)
  else if (p.crisis === 'inundacion') perdidas = peakS.reduce((a, s, k) => a + pop[k] * s ** 2 * city.gdpPerCapita * 0.5, 0)
  else if (p.crisis === 'apagon') perdidas = horasLuz * gdpH * 1.6
  else perdidas = sev0.reduce((a, s, k) => a + pop[k] * s * city.gdpPerCapita * 0.04, 0)
  perdidas += horasLuz * gdpH * (p.crisis === 'apagon' ? 0 : 0.5)
  const perdidasM = perdidas / 1e6
  const costoRespuestaM = decisions.reduce((a, id) => a + decisionCost(id, city), 0)

  const base = { terremoto: 150 * I ** 1.5, inundacion: 50 * I, apagon: 2, emergencia: 25 * I }[p.crisis]
  let recuperacionDias = base + (p.crisis === 'apagon' ? Math.max(...sectorUpAt) / 24 : 0)
  const red: Partial<Record<DecisionId, number>> = { albergues: 0.1, energia: 0.12, logistica: 0.15, contencion: 0.15, hospitales: 0.05, rescate: 0.05 }
  for (const id of decisions) recuperacionDias *= 1 - (red[id] ?? 0)
  recuperacionDias = Math.max(1, recuperacionDias)

  const deathsPer100k = (fallecidos / city.population) * 1e5
  const lossRatio = (perdidasM + costoRespuestaM) / ((city.population * city.gdpPerCapita) / 1e6)
  const resiliencia = Math.round(
    100 - 55 * (1 - Math.exp(-deathsPer100k / 12)) - 25 * (1 - Math.exp(-recuperacionDias / 90)) - 20 * (1 - Math.exp(-lossRatio * 40)),
  )

  const kpis: Kpis = {
    fallecidos: Math.round(fallecidos),
    heridos: Math.round(heridosTot),
    afectados: Math.round(maxAfectados),
    desplazados: Math.round(maxDesplazados),
    maxSinLuz: Math.round(maxSinLuz),
    picoOcupacionHosp: Math.round(picoOcup * 100),
    perdidasM: Math.round(perdidasM),
    costoRespuestaM: Math.round(costoRespuestaM * 10) / 10,
    costoTotalM: Math.round(perdidasM + costoRespuestaM),
    recuperacionDias: Math.round(recuperacionDias),
    resiliencia,
  }

  events.push({
    t: HOURS,
    tipo: kpis.resiliencia >= 60 ? 'exito' : 'alerta',
    texto: `Balance a 72 h: ${fmtN(kpis.fallecidos)} fallecidos y ${fmtN(kpis.heridos)} heridos. Índice de resiliencia ${kpis.resiliencia}/100.`,
  })
  events.sort((a, b) => a.t - b.t)

  // ---------- Puntos de interés ----------
  const prng = mulberry32(p.seed ^ 0x9e3779b9)
  const randPoint = (spread: number) => {
    const a = prng() * Math.PI * 2, r = Math.sqrt(prng()) * R * spread
    return { lat: city.lat + Math.sin(a) * r * kmLat, lng: city.lng + Math.cos(a) * r * kmLng }
  }
  const hospitals = Array.from({ length: 7 }, () => randPoint(0.8))
  const shelters = d.has('albergues') ? Array.from({ length: 6 }, () => randPoint(0.9)) : []

  return { params: p, decisions: [...decisions], cells, frames, timeline, events, kpis, hospitals, shelters }
}
