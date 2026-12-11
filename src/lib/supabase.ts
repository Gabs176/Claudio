import { createClient, type SupabaseClient } from '@supabase/supabase-js'
import { CITIES, CRISES, DECISIONS } from '../engine/data'
import type { CrisisType, DecisionId, Kpis, SimParams, TimePoint } from '../engine/types'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined

export const supabase: SupabaseClient | null = url && key ? createClient(url, key) : null

export interface SavedSimulation {
  id: string
  created_at: string
  title: string
  crisis_type: CrisisType
  city: string
  intensity: number
  params: SimParams & { budgetM?: number }
  decisions: DecisionId[]
  results: { kpis: Kpis; timeline?: TimePoint[] }
}

const isRecord = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value)

const isFiniteNumber = (value: unknown): value is number =>
  typeof value === 'number' && Number.isFinite(value)

function hasValidSimulationData(value: unknown): boolean {
  if (!isRecord(value)) return false
  const { params, decisions, results } = value
  if (!isRecord(params) || !isRecord(results) || !isRecord(results.kpis)) return false
  const { crisis, cityId, intensity, epicenter, responseDelayH, windDeg, seed, budgetM } = params
  const { kpis } = results
  return (
    typeof crisis === 'string' && Object.hasOwn(CRISES, crisis) && crisis === value.crisis_type &&
    CITIES.some((city) => city.id === cityId) &&
    isFiniteNumber(intensity) && intensity >= 1 && intensity <= 10 &&
    isRecord(epicenter) && isFiniteNumber(epicenter.lat) && Math.abs(epicenter.lat) <= 90 &&
    isFiniteNumber(epicenter.lng) && Math.abs(epicenter.lng) <= 180 &&
    isFiniteNumber(responseDelayH) && responseDelayH >= 0 && responseDelayH <= 24 &&
    isFiniteNumber(windDeg) && Number.isSafeInteger(seed) &&
    (budgetM === undefined || (isFiniteNumber(budgetM) && budgetM >= 10 && budgetM <= 120)) &&
    Array.isArray(decisions) && decisions.every((id) => DECISIONS.some((decision) => decision.id === id)) &&
    new Set(decisions).size === decisions.length &&
    isFiniteNumber(kpis.fallecidos) && isFiniteNumber(kpis.resiliencia)
  )
}

export async function listSimulations(): Promise<SavedSimulation[]> {
  if (!supabase) return []
  const { data, error } = await supabase
    .from('simulations')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(30)
  if (error) throw error
  return (data ?? []).filter(hasValidSimulationData) as SavedSimulation[]
}

export async function saveSimulation(row: Omit<SavedSimulation, 'id' | 'created_at'>) {
  if (!supabase) throw new Error('Supabase no está configurado')
  if (!hasValidSimulationData(row)) throw new Error('La simulación contiene datos inválidos')
  const { error } = await supabase.from('simulations').insert(row)
  if (error) throw error
}
