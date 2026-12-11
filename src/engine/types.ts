export type CrisisType = 'terremoto' | 'inundacion' | 'apagon' | 'emergencia'

export type DecisionId =
  | 'comunicacion'
  | 'evacuacion'
  | 'rescate'
  | 'hospitales'
  | 'albergues'
  | 'energia'
  | 'contencion'
  | 'logistica'

export interface City {
  id: string
  name: string
  country: string
  lat: number
  lng: number
  population: number
  radiusKm: number
  /** 0.3 (muy preparada) – 1.1 (muy vulnerable) */
  vulnerability: number
  gdpPerCapita: number
}

export interface SimParams {
  crisis: CrisisType
  cityId: string
  /** 1–10 */
  intensity: number
  epicenter: { lat: number; lng: number }
  /** horas hasta que arranca la respuesta oficial */
  responseDelayH: number
  /** dirección hacia la que sopla el viento, en grados (0 = norte) */
  windDeg: number
  seed: number
}

export interface Cell {
  lat: number
  lng: number
  latSize: number
  lngSize: number
  pop: number
}

export interface TimePoint {
  t: number
  fallecidos: number
  heridos: number
  atrapados: number
  afectados: number
  sinLuz: number
  desplazados: number
  albergados: number
  ocupacionHosp: number
}

export interface SimEvent {
  t: number
  tipo: 'crisis' | 'alerta' | 'respuesta' | 'exito'
  texto: string
}

export interface Kpis {
  fallecidos: number
  heridos: number
  afectados: number
  desplazados: number
  maxSinLuz: number
  picoOcupacionHosp: number
  perdidasM: number
  costoRespuestaM: number
  costoTotalM: number
  recuperacionDias: number
  resiliencia: number
}

export interface SimResult {
  params: SimParams
  decisions: DecisionId[]
  cells: Cell[]
  /** severidad 0–1 por celda, una fila por hora (solo si no es "lite") */
  frames: number[][]
  timeline: TimePoint[]
  events: SimEvent[]
  kpis: Kpis
  hospitals: { lat: number; lng: number }[]
  shelters: { lat: number; lng: number }[]
}
