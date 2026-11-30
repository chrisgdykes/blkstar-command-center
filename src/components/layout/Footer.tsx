'use client'

import { useEffect, useState } from 'react'
import type { DashboardView } from '@/types'

interface FooterProps {
  onNavigate: (view: DashboardView, date?: Date) => void
}

// SVG circular progress ring
function RingProgress({
  pct,
  color,
  size = 44,
  stroke = 4,
}: {
  pct: number
  color: string
  size?: number
  stroke?: number
}) {
  const r = (size - stroke) / 2
  const circ = 2 * Math.PI * r
  const dash = (pct / 100) * circ
  const cx = size / 2
  return (
    <svg width={size} height={size} className="-rotate-90">
      <circle cx={cx} cy={cx} r={r} fill="none" stroke="currentColor" strokeWidth={stroke} className="text-border opacity-40" />
      <circle
        cx={cx}
        cy={cx}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={`${dash} ${circ}`}
        style={{ transition: 'stroke-dasharray 0.6s ease' }}
      />
    </svg>
  )
}

interface PersonRing {
  name: string
  kcal: number
  kcalGoal: number
  minutes: number
  minGoal: number
  color: string
}

function FitnessRing({ person }: { person: PersonRing }) {
  const kcalPct = Math.min(100, Math.round((person.kcal / person.kcalGoal) * 100))
  const minPct  = Math.min(100, Math.round((person.minutes / person.minGoal) * 100))
  return (
    <div className="flex flex-col items-center gap-0.5">
      <div className="relative" style={{ width: 44, height: 44 }}>
        <RingProgress pct={kcalPct} color={person.color} size={44} stroke={4} />
        <div className="absolute inset-0 flex items-center justify-center">
          <RingProgress pct={minPct} color={person.color} size={30} stroke={3.5} />
        </div>
        <div className="absolute inset-0 flex items-center justify-center">
          <span className="text-[8px] font-bold" style={{ color: person.color }}>
            {kcalPct}%
          </span>
        </div>
      </div>
      <div className="text-[9px] font-semibold text-text-muted uppercase tracking-wider leading-none">
        {person.name}
      </div>
      <div className="text-[8px] text-text-muted leading-none">{person.kcal} kcal</div>
      <div className="text-[8px] text-text-muted leading-none">{person.minutes} min</div>
    </div>
  )
}

const FITNESS_DATA: PersonRing[] = [
  { name: 'Chris', kcal: 450, kcalGoal: 600, minutes: 45, minGoal: 60, color: '#22c55e' },
  { name: 'Eryn',  kcal: 320, kcalGoal: 500, minutes: 30, minGoal: 50, color: '#a855f7' },
]

// ── Rover tile ────────────────────────────────────────────────────────────────

interface RoverData {
  monthJobs: number
  monthIncome: number
  upcomingJobs: number
  upcomingIncome: number
  nextJob: { title: string; date: string; earnings: number } | null
}

function RoverTile({ onNavigate }: { onNavigate: (view: import('@/types').DashboardView) => void }) {
  const [data, setData]       = useState<RoverData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError]     = useState(false)

  useEffect(() => {
    let cancelled = false
    fetch('/api/rover')
      .then((r) => {
        if (!r.ok) throw new Error(r.statusText)
        return r.json() as Promise<RoverData>
      })
      .then((d) => { if (!cancelled) { setData(d); setLoading(false) } })
      .catch(() => { if (!cancelled) { setError(true); setLoading(false) } })
    return () => { cancelled = true }
  }, [])

  const fmt = (n: number) =>
    n >= 1000 ? `$${(n / 1000).toFixed(1)}k` : `$${n}`

  if (loading) {
    return (
      <div className="bg-card rounded-xl border border-border px-3 py-2.5 text-left cursor-default">
        <div className="text-[10px] font-semibold text-text-muted uppercase tracking-wider mb-1">Rover</div>
        <div className="text-lg font-bold text-text leading-tight animate-pulse">🐕</div>
        <div className="text-[10px] text-text-muted mt-0.5">Loading…</div>
      </div>
    )
  }

  if (error || !data) {
    return (
      <div onClick={() => onNavigate('rover')} className="bg-card rounded-xl border border-border px-3 py-2.5 text-left cursor-pointer transition-all hover:border-accent hover:shadow-sm">
        <div className="text-[10px] font-semibold text-text-muted uppercase tracking-wider mb-1">Rover</div>
        <div className="text-lg font-bold text-text leading-tight">🐕</div>
        <div className="text-[10px] text-text-muted mt-0.5">Not connected</div>
      </div>
    )
  }

  if (data.monthJobs === 0) {
    return (
      <div onClick={() => onNavigate('rover')} className="bg-card rounded-xl border border-border px-3 py-2.5 text-left cursor-pointer transition-all hover:border-accent hover:shadow-sm">
        <div className="text-[10px] font-semibold text-text-muted uppercase tracking-wider mb-1">Rover</div>
        <div className="text-lg font-bold text-text leading-tight">🐕</div>
        <div className="text-[10px] text-text-muted mt-0.5">No jobs this month</div>
      </div>
    )
  }

  return (
    <div onClick={() => onNavigate('rover')} className="bg-card rounded-xl border border-border px-3 py-2.5 text-left cursor-pointer transition-all hover:border-accent hover:shadow-sm">
      <div className="text-[10px] font-semibold text-text-muted uppercase tracking-wider mb-1">Rover</div>
      <div className="text-lg font-bold text-text leading-tight">{fmt(data.monthIncome)}</div>
      <div className="text-[10px] text-text-muted mt-0.5">
        {data.monthJobs} job{data.monthJobs !== 1 ? 's' : ''} this month
      </div>
      {data.nextJob && (
        <div className="text-[9px] text-text-muted mt-1 leading-tight truncate" title={data.nextJob.title}>
          Next: {data.nextJob.date}
        </div>
      )}
    </div>
  )
}

// ── Finance Pill (replaces 3 static tiles) ───────────────────────────────────

interface FinanceSummary {
  month: string
  totalIncome: number
  totalSpent: number
  remaining: number
  netWorth: number
  accounts: { name: string; balance: number }[]
}

function FinancePill({ onNavigate }: { onNavigate: (view: import('@/types').DashboardView) => void }) {
  const [data, setData]       = useState<FinanceSummary | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/finance')
      .then((r) => r.ok ? r.json() : null)
      .then((d) => { if (d && !d.error) setData(d) })
      .catch(() => {/* silent */})
      .finally(() => setLoading(false))
  }, [])

  const fmt = (n: number) =>
    new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n)

  const spent    = data?.totalSpent  ?? 0
  const income   = data?.totalIncome ?? 0
  const netWorth = data?.netWorth    ?? 0
  const spentPct = income > 0 ? Math.min(100, Math.round((spent / income) * 100)) : 0
  const over     = data ? data.remaining < 0 : false
  const monthLabel = data
    ? new Date(data.month + '-02').toLocaleString('default', { month: 'short', year: '2-digit' })
    : '—'

  return (
    <button
      onClick={() => onNavigate('finance')}
      className="relative bg-card rounded-xl border border-border px-4 py-2.5 text-left transition-all hover:border-accent hover:shadow-sm cursor-pointer overflow-hidden"
    >
      {/* Header row */}
      <div className="flex items-center justify-between mb-2">
        <div className="text-[10px] font-semibold text-text-muted uppercase tracking-wider">Finance</div>
        <div className="text-[9px] font-mono text-text-muted/60">{monthLabel}</div>
      </div>

      {loading ? (
        <div className="flex gap-6 animate-pulse">
          {['Income', 'Spent', 'Net Worth'].map(l => (
            <div key={l}>
              <div className="h-4 w-14 bg-card-alt rounded mb-1" />
              <div className="text-[9px] text-text-muted">{l}</div>
            </div>
          ))}
        </div>
      ) : (
        <div className="flex items-end gap-0">
          {/* Income */}
          <div className="flex-1 min-w-0">
            <div className="text-base font-bold text-text leading-tight">{data ? fmt(income) : '$—'}</div>
            <div className="text-[9px] text-text-muted mt-0.5">Income</div>
          </div>

          <div className="text-text-muted/30 text-xs px-2 pb-3">·</div>

          {/* Spent */}
          <div className="flex-1 min-w-0">
            <div className={`text-base font-bold leading-tight ${over ? 'text-red-400' : 'text-text'}`}>
              {data ? fmt(spent) : '$—'}
            </div>
            <div className="flex items-center gap-1 mt-0.5">
              <div className="text-[9px] text-text-muted">Spent</div>
              {data && (
                <span className={`text-[8px] font-mono px-1 rounded ${over ? 'text-red-400 bg-red-400/10' : 'text-accent bg-accent/10'}`}>
                  {spentPct}%
                </span>
              )}
            </div>
          </div>

          <div className="text-text-muted/30 text-xs px-2 pb-3">·</div>

          {/* Net Worth */}
          <div className="flex-1 min-w-0">
            <div className={`text-base font-bold leading-tight ${netWorth >= 0 ? 'text-accent' : 'text-red-400'}`}>
              {data ? fmt(netWorth) : '$—'}
            </div>
            <div className="text-[9px] text-text-muted mt-0.5">Net Worth</div>
          </div>

          {/* Spending bar — full width below the 3 stats */}
          {data && (
            <div className="absolute bottom-0 left-0 right-0 h-[3px] rounded-b-xl overflow-hidden">
              <div
                className="h-full rounded-b-xl transition-all duration-700"
                style={{
                  width: `${spentPct}%`,
                  background: over ? '#f87171' : spentPct > 75 ? '#fbbf24' : '#4ade80',
                }}
              />
            </div>
          )}
        </div>
      )}
    </button>
  )
}

// ── Main Footer ───────────────────────────────────────────────────────────────

export default function Footer({ onNavigate }: FooterProps) {
  return (
    <footer className="shrink-0 px-5 pb-3 pt-2">
      <div className="grid gap-3" style={{ gridTemplateColumns: '3fr 1.4fr 1fr 1fr' }}>

        <FinancePill onNavigate={onNavigate} />

        <button
          onClick={() => onNavigate('fitness')}
          className="bg-card rounded-xl border border-border px-3 py-2 text-left transition-all hover:border-accent hover:shadow-sm cursor-pointer"
        >
          <div className="text-[10px] font-semibold text-text-muted uppercase tracking-wider mb-1.5">Fitness</div>
          <div className="flex justify-around items-end">
            {FITNESS_DATA.map((p) => (
              <FitnessRing key={p.name} person={p} />
            ))}
          </div>
        </button>

        <RoverTile onNavigate={onNavigate} />

        <button className="bg-card rounded-xl border border-border px-3 py-2.5 text-left cursor-default">
          <div className="text-[10px] font-semibold text-text-muted uppercase tracking-wider mb-1">Open Time</div>
          <div className="text-lg font-bold text-text leading-tight">—h</div>
          <div className="text-[10px] text-text-muted mt-0.5">Available today</div>
        </button>

      </div>
    </footer>
  )
}
