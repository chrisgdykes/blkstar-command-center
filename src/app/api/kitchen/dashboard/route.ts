import { guard } from '@/lib/auth'
import { NextResponse } from 'next/server'
import { kitchenDb } from '@/lib/kitchenDb'
import { allProfiles, targetsFor } from '@/lib/kitchenProfile'

const ISO = /^\d{4}-\d{2}-\d{2}$/
const REC = 'id, name, emoji, servings, kcal, protein, carbs, fat'

// GET ?date= → every person's day: targets, what they ate, what they planned.
export async function GET(request: Request) {
  const denied = await guard()
  if (denied) return denied
  const date = new URL(request.url).searchParams.get('date')
  if (!date || !ISO.test(date)) return NextResponse.json({ error: 'date=YYYY-MM-DD required' }, { status: 400 })
  const sb = kitchenDb()
  const profiles = await allProfiles(sb)
  const [entries, days, planned] = await Promise.all([
    sb.from('kitchen_journal').select(`profile_id, slot, servings, name, kcal, protein, carbs, fat, created_at, recipe:kitchen_recipes(${REC})`).eq('entry_date', date).order('created_at'),
    sb.from('kitchen_days').select('profile_id, day_type').eq('plan_date', date),
    sb.from('kitchen_meals').select(`profile_id, slot, servings, recipe:kitchen_recipes(${REC})`).eq('plan_date', date),
  ])
  const err = entries.error || days.error || planned.error
  if (err) return NextResponse.json({ error: err.message }, { status: 500 })
  const people = profiles.map((p) => {
    const day = (days.data ?? []).find((d: { profile_id: string }) => d.profile_id === p.id) as { day_type: 'gym' | 'rest' } | undefined
    const type = day?.day_type ?? 'rest'
    return {
      slug: p.slug, name: p.name, color: p.color, is_standin: p.is_standin,
      day_type: type, has_plan: !!day, targets: targetsFor(p, type),
      entries: (entries.data ?? []).filter((e: { profile_id: string }) => e.profile_id === p.id),
      planned: (planned.data ?? []).filter((m: { profile_id: string }) => m.profile_id === p.id),
    }
  })
  return NextResponse.json({ date, people })
}
