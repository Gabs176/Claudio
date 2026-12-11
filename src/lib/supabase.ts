import { createClient, type SupabaseClient } from '@supabase/supabase-js'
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

export async function listSimulations(): Promise<SavedSimulation[]> {
  if (!supabase) return []
  const { data, error } = await supabase
    .from('simulations')
    .select('*')
    .order('created_at', { ascending: false })
    .limit(30)
  if (error) throw error
  return data as SavedSimulation[]
}

export async function saveSimulation(row: Omit<SavedSimulation, 'id' | 'created_at'>) {
  if (!supabase) throw new Error('Supabase no está configurado')
  const { error } = await supabase.from('simulations').insert(row)
  if (error) throw error
}
