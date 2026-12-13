'use client'

import { useEffect, useState } from 'react'

interface Rec { name: string; emoji: string | null; servings: number; kcal: number; protein: number; carbs: number; fat: number }
interface Entry { slot: string; servings: number; recipe: Rec | null; name: string | null; kcal: number | null; protein: number | null; carbs: number | null; fat: number | null; created_at: string }
interface Planned { slot: string; recipe: Rec | null }
interface Person {
  slug: string; name: string; color: string | null; is_standin: boolean
  day_type: 'gym' | 'rest'; has_plan: boolean
  targets: { kcal: number; protein: number; carbs: number; fat: number }
  entries: Entry[]; planned: Planned[]
}

const r = (n: number) => Math.round(n)
const mac = (e: Entry) => e.recipe
  ? { kcal: e.recipe.kcal * e.servings, p: e.recipe.protein * e.servings, c: e.recipe.carbs * e.servings, f: e.recipe.fat * e.servings }
  : { kcal: e.kcal ?? 0, p: e.protein ?? 0, c: e.carbs ?? 0, f: e.fat ?? 0 }
const sum = (es: Entry[]) => es.reduce((a, e) => { const x = mac(e); return { kcal: a.kcal + x.kcal, p: a.p + x.p, c: a.c + x.c, f: a.f + x.f } }, { kcal: 0, p: 0, c: 0, f: 0 })

function Ring({ value, target }: { value: number; target: number }) {
  const R = 26, C = 2 * Math.PI * R
  const pct = target ? Math.min(1, value / target) : 0
  return (
    <svg viewBox="0 0 64 64" className="w-16 h-16 shrink-0">
      <circle cx="32" cy="32" r={R} fill="none" stroke="currentColor" className="text-card-alt" strokeWidth="6" />
      <circle cx="32" cy="32" r={R} fill="none" stroke="currentColor" className="text-accent" strokeWidth="6" strokeLinecap="round"
        strokeDasharray={`${C * pct} ${C}`} transform="rotate(-90 32 32)" />
      <text x="32" y="36" textAnchor="middle" fontSize="13" fontWeight="700" fill="currentColor" className="text-text">{r(value)}</text>
    </svg>
  )
}

function Bar({ label, value, target, color }: { label: string; value: number; target: number; color: string }) {
  const pct = target ? Math.min(100, (value / target) * 100) : 0
  return (
    <div>
      <div className="flex justify-between text-[9px] mb-0.5">
        <span className="font-bold text-text-muted uppercase tracking-wider">{label}</span>
        <span className="text-text font-semibold">{r(value)}<span className="text-text-muted"> / {r(target)}</span></span>
      </div>
      <div className="h-1.5 rounded-full bg-card-alt overflow-hidden"><div className="h-full rounded-full" style={{ width: `${pct}%`, background: color }} /></div>
    </div>
  )
}

function Detail({ p }: { p: Person }) {
  const tot = sum(p.entries), tg = p.targets
  const onPlan = p.entries.length > 0 && Math.abs(tot.kcal - tg.kcal) <= tg.kcal * 0.1 && tot.p >= tg.protein * 0.9
  return (
    <div>
      <div className="flex items-center gap-3">
        <Ring value={tot.kcal} target={tg.kcal} />
        <div className="flex-1 min-w-0 flex flex-col gap-1.5">
          <Bar label="Protein" value={tot.p} target={tg.protein} color="#12855E" />
          <Bar label="Carbs" value={tot.c} target={tg.carbs} color="#C2551F" />
          <Bar label="Fat" value={tot.f} target={tg.fat} color="#8A4FA8" />
        </div>
      </div>
      <div className="flex items-center mt-2 text-[10px] text-text-muted">
        <span>of {r(tg.kcal)} kcal · {p.day_type} day{p.has_plan ? '' : ' · no plan'}</span>
        <span className={`ml-auto font-bold uppercase text-[8px] ${p.entries.length === 0 ? 'text-text-muted' : onPlan ? 'text-[#12855E]' : 'text-[#E0A100]'}`}>
          {p.entries.length === 0 ? 'Not started' : onPlan ? 'On plan' : 'Off plan'}
        </span>
      </div>
    </div>
  )
}

export default function NutritionPeople({ onNavigate, children }: { onNavigate: () => void; children?: React.ReactNode }) {
  const [people, setPeople] = useState<Person[] | null>(null)
  const [who, setWho] = useState<string | null>(null)
  useEffect(() => {
    const d = new Date(), p = (n: number) => String(n).padStart(2, '0')
    const today = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
    fetch(`/api/kitchen/dashboard?date=${today}`)
      .then((x) => (x.ok ? x.json() : null))
      .then((b) => setPeople(b?.people ?? []))
      .catch(() => setPeople([]))
  }, [])
  const current = people?.find((x) => x.slug === who) ?? people?.[0]
  return (
    <div className="bg-card rounded-xl border border-border p-3">
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-xs font-bold text-text-muted uppercase tracking-wider">Nutrition · Today</h2>
        <button onClick={onNavigate} className="text-[10px] text-accent font-semibold">Open →</button>
      </div>
      {people === null ? (
        <div className="h-[100px] rounded-lg bg-card-alt animate-pulse" />
      ) : !current ? (
        <div className="text-xs text-text-muted">No nutrition data yet.</div>
      ) : (
        <>
          {people.length > 1 && (
            <div className="flex gap-1 p-0.5 rounded-lg bg-card-alt mb-2.5">
              {people.map((x) => (
                <button key={x.slug} onClick={() => setWho(x.slug)}
                  className={`flex-1 rounded-md py-1 text-[11px] font-bold transition-colors ${current.slug === x.slug ? 'bg-accent text-white' : 'text-text-muted hover:text-text'}`}>
                  {x.name}{x.is_standin && <span className="font-medium opacity-70"> · stand-in</span>}
                </button>
              ))}
            </div>
          )}
          <Detail p={current} />
        </>
      )}
      {children && <div className="mt-3 pt-3 border-t border-border">{children}</div>}
    </div>
  )
}
