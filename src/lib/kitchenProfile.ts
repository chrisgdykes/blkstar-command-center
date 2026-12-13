import type { SupabaseClient } from '@supabase/supabase-js'

export type KitchenProfile = {
  id: string; slug: string; name: string; color: string | null; is_owner: boolean; is_standin: boolean
  gym_kcal: number; gym_protein: number; gym_carbs: number; gym_fat: number
  rest_kcal: number; rest_protein: number; rest_carbs: number; rest_fat: number
}

export const targetsFor = (p: KitchenProfile, t: 'gym' | 'rest') =>
  t === 'gym'
    ? { kcal: Number(p.gym_kcal), protein: Number(p.gym_protein), carbs: Number(p.gym_carbs), fat: Number(p.gym_fat) }
    : { kcal: Number(p.rest_kcal), protein: Number(p.rest_protein), carbs: Number(p.rest_carbs), fat: Number(p.rest_fat) }

export async function allProfiles(sb: SupabaseClient): Promise<KitchenProfile[]> {
  const { data } = await sb.from('kitchen_profiles').select('*').order('is_owner', { ascending: false }).order('name')
  return (data ?? []) as KitchenProfile[]
}

// The Command Center's own menu/shopping views belong to the owner.
export async function ownerId(sb: SupabaseClient): Promise<string | null> {
  const { data } = await sb.from('kitchen_profiles').select('id').eq('is_owner', true).maybeSingle()
  return data?.id ?? null
}
