import type { City, CrisisType, DecisionId } from './types'

export const CITIES: City[] = [
  { id: 'cdmx', name: 'Ciudad de México', country: 'México', lat: 19.4326, lng: -99.1332, population: 9_200_000, radiusKm: 14, vulnerability: 0.9, gdpPerCapita: 21_000 },
  { id: 'madrid', name: 'Madrid', country: 'España', lat: 40.4168, lng: -3.7038, population: 3_300_000, radiusKm: 9, vulnerability: 0.5, gdpPerCapita: 40_000 },
  { id: 'santiago', name: 'Santiago', country: 'Chile', lat: -33.4489, lng: -70.6693, population: 6_200_000, radiusKm: 12, vulnerability: 0.6, gdpPerCapita: 25_000 },
  { id: 'lima', name: 'Lima', country: 'Perú', lat: -12.0464, lng: -77.0428, population: 10_000_000, radiusKm: 14, vulnerability: 1.0, gdpPerCapita: 15_000 },
  { id: 'bogota', name: 'Bogotá', country: 'Colombia', lat: 4.711, lng: -74.0721, population: 7_900_000, radiusKm: 12, vulnerability: 0.85, gdpPerCapita: 17_000 },
  { id: 'buenosaires', name: 'Buenos Aires', country: 'Argentina', lat: -34.6037, lng: -58.3816, population: 3_100_000, radiusKm: 9, vulnerability: 0.65, gdpPerCapita: 23_000 },
]

export const cityById = (id: string): City => CITIES.find((c) => c.id === id) ?? CITIES[0]

export interface CrisisInfo {
  id: CrisisType
  nombre: string
  icono: string
  color: string
  descripcion: string
  intensidadLabel: (i: number) => string
}

export const CRISES: Record<CrisisType, CrisisInfo> = {
  terremoto: {
    id: 'terremoto',
    nombre: 'Terremoto',
    icono: '🌋',
    color: '#f97316',
    descripcion: 'Sismo con derrumbes, personas atrapadas, incendios y réplicas.',
    intensidadLabel: (i) => `Magnitud ${(4 + i * 0.48).toFixed(1)}`,
  },
  inundacion: {
    id: 'inundacion',
    nombre: 'Inundación',
    icono: '🌊',
    color: '#38bdf8',
    descripcion: 'Lluvias extremas que desbordan el cauce y anegan las zonas bajas.',
    intensidadLabel: (i) => `${Math.round(40 + i * 28)} mm de lluvia en 24 h`,
  },
  apagon: {
    id: 'apagon',
    nombre: 'Apagón',
    icono: '⚡',
    color: '#facc15',
    descripcion: 'Fallo de la red eléctrica que puede propagarse en cascada.',
    intensidadLabel: (i) => `${Math.ceil((i / 10) * 6)} de 6 sectores eléctricos`,
  },
  emergencia: {
    id: 'emergencia',
    nombre: 'Fuga química',
    icono: '☣️',
    color: '#a3e635',
    descripcion: 'Escape de gas tóxico en una planta industrial; la nube viaja con el viento.',
    intensidadLabel: (i) => `Nivel de fuga ${i}/10`,
  },
}

export interface DecisionInfo {
  id: DecisionId
  icono: string
  costoBaseM: number
  nombre: (c: CrisisType) => string
  detalle: (c: CrisisType) => string
}

export const DECISIONS: DecisionInfo[] = [
  {
    id: 'comunicacion',
    icono: '📢',
    costoBaseM: 2,
    nombre: () => 'Alertas y comunicación pública',
    detalle: (c) =>
      c === 'emergencia'
        ? 'Alerta masiva para confinarse con puertas y ventanas cerradas.'
        : 'Alerta temprana por celular, radio y redes; acelera la evacuación y reduce el pánico.',
  },
  {
    id: 'evacuacion',
    icono: '🚌',
    costoBaseM: 8,
    nombre: (c) => (c === 'terremoto' ? 'Desalojo de edificios dañados' : 'Evacuación de zonas de riesgo'),
    detalle: (c) =>
      c === 'terremoto'
        ? 'Saca a la gente de edificios dañados antes de las réplicas.'
        : 'Traslada a la población de las zonas más expuestas.',
  },
  {
    id: 'rescate',
    icono: '🦺',
    costoBaseM: 12,
    nombre: () => 'Equipos de búsqueda y rescate',
    detalle: (c) =>
      c === 'terremoto'
        ? 'Brigadas para liberar a personas atrapadas en las primeras 72 h.'
        : 'Brigadas y lanchas para rescatar a personas aisladas o heridas.',
  },
  {
    id: 'hospitales',
    icono: '🏥',
    costoBaseM: 15,
    nombre: () => 'Hospitales de campaña',
    detalle: () => 'Amplía la capacidad sanitaria y evita que los hospitales colapsen.',
  },
  {
    id: 'albergues',
    icono: '⛺',
    costoBaseM: 9,
    nombre: () => 'Albergues y suministros',
    detalle: () => 'Refugio, agua y comida para desplazados y personas vulnerables.',
  },
  {
    id: 'energia',
    icono: '🔌',
    costoBaseM: 10,
    nombre: () => 'Generadores y reparación eléctrica',
    detalle: () => 'Generadores en hospitales y cuadrillas para restablecer la red.',
  },
  {
    id: 'contencion',
    icono: '🛡️',
    costoBaseM: 7,
    nombre: (c) =>
      ({
        terremoto: 'Corte de gas y control de incendios',
        inundacion: 'Diques y bombeo',
        apagon: 'Deslastre de carga (evitar cascada)',
        emergencia: 'Sellar la fuga y neutralizar',
      })[c],
    detalle: (c) =>
      ({
        terremoto: 'Cierra las redes de gas y despliega bomberos para evitar incendios.',
        inundacion: 'Barreras temporales y bombas que bajan el nivel del agua.',
        apagon: 'Aísla sectores sanos para que el fallo no se propague.',
        emergencia: 'Equipos especializados que detienen el escape del gas.',
      })[c],
  },
  {
    id: 'logistica',
    icono: '🚁',
    costoBaseM: 14,
    nombre: () => 'Apoyo logístico de fuerzas armadas',
    detalle: () => 'Helicópteros y camiones: la respuesta llega antes y rinde más.',
  },
]

export const decisionById = (id: DecisionId): DecisionInfo => DECISIONS.find((d) => d.id === id)!

/** Coste escalado al tamaño de la ciudad, en millones de USD */
export const decisionCost = (id: DecisionId, city: City): number =>
  Math.round(decisionById(id).costoBaseM * Math.sqrt(city.population / 5_000_000) * 10) / 10
