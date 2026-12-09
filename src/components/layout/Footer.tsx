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

// ── Finance tiles (live from Actual Budget via /api/finance) ──────────────────

interface FinanceSummary {
  month: string
  totalIncome: number
  totalSpent: number
  remaining: number
  netWorth: number
  accounts: { name: string; balance: number }[]
}

const usd = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n)

const FINANCE_TILE =
  'relative bg-card rounded-xl border border-border px-3 py-2.5 text-left transition-all hover:border-accent hover:shadow-sm cursor-pointer overflow-hidden'

function FinanceTiles({ onNavigate }: { onNavigate: (view: import('@/types').DashboardView) => void }) {
  const [data, setData]       = useState<FinanceSummary | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/finance')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d && !d.error) setData(d) })
      .catch(() => {/* silent */})
      .finally(() => setLoading(false))
  }, [])

  const income   = data?.totalIncome ?? 0
  const spent    = data?.totalSpent  ?? 0
  const netWorth = data?.netWorth    ?? 0
  const spentPct = income > 0 ? Math.min(100, Math.round((spent / income) * 100)) : 0
  const over     = data ? data.remaining < 0 : false
  const monthLabel = data
    ? new Date(data.month + '-02').toLocaleString('default', { month: 'long' })
    : 'This Month'

  // Largest balances first; show the top three and count the rest
  const accounts = [...(data?.accounts ?? [])].sort((x, y) => y.balance - x.balance)
  const topAccounts = accounts.slice(0, 3)
  const moreAccounts = Math.max(0, accounts.length - topAccounts.length)

  const skeleton = (
    <div className="animate-pulse space-y-1.5">
      <div className="h-4 w-16 bg-card-alt rounded" />
      <div className="h-2.5 w-10 bg-card-alt rounded" />
    </div>
  )

  return (
    <div className="grid grid-cols-3 gap-3 min-w-0">
      {/* Income & Expenses */}
      <button onClick={() => onNavigate('finance')} className={FINANCE_TILE}>
        <div className="text-[10px] font-semibold text-text-muted uppercase tracking-wider mb-0.5">
          Income &amp; Expenses
        </div>
        <div className="text-[8px] font-semibold text-text-muted uppercase mb-1">{monthLabel}</div>
        {loading ? skeleton : (
          <div className="flex gap-4">
            <div>
              <div className="text-sm font-bold" style={{ color: '#10B981' }}>
                ↑ {data ? usd(income) : '$—'}
              </div>
              <div className="text-[8px] text-text-muted">Income</div>
            </div>
            <div>
              <div className="text-sm font-bold" style={{ color: '#EF4444' }}>
                ↓ {data ? usd(spent) : '$—'}
              </div>
              <div className="text-[8px] text-text-muted">
                Expenses{data && income > 0 ? ` · ${spentPct}% of income` : ''}
              </div>
            </div>
          </div>
        )}
        {data && income > 0 && (
          <div className="absolute bottom-0 left-0 right-0 h-[3px]">
            <div
              className="h-full transition-all duration-700"
              style={{
                width: `${spentPct}%`,
                background: over ? '#f87171' : spentPct > 75 ? '#fbbf24' : '#4ade80',
              }}
            />
          </div>
        )}
      </button>

      {/* Accounts */}
      <button onClick={() => onNavigate('finance')} className={FINANCE_TILE}>
        <div className="text-[10px] font-semibold text-text-muted uppercase tracking-wider mb-1">Accounts</div>
        {loading ? skeleton : data ? (
          <div className="flex flex-col gap-0.5">
            {topAccounts.map((a) => (
              <div key={a.name} className="flex items-center gap-1.5 min-w-0">
                <span className="text-[9px] text-text-muted truncate flex-1">{a.name}</span>
                <span className="text-[11px] font-semibold text-text shrink-0">{usd(a.balance)}</span>
              </div>
            ))}
            {moreAccounts > 0 && (
              <div className="text-[8px] text-text-muted">+{moreAccounts} more</div>
            )}
          </div>
        ) : (
          <div className="text-sm font-bold text-text">$—</div>
        )}
      </button>

      {/* Total Net Worth */}
      <button
        onClick={() => onNavigate('finance')}
        className={`${FINANCE_TILE} text-center flex flex-col items-center justify-center`}
      >
        <div className="text-[9px] text-text-muted">Total Net Worth</div>
        {loading ? skeleton : (
          <>
            <div className={`text-lg font-bold leading-tight ${netWorth >= 0 ? 'text-text' : 'text-red-400'}`}>
              {data ? usd(netWorth) : '$—'}
            </div>
            <div className="text-[9px] text-text-muted">
              {data ? `across ${accounts.length} account${accounts.length === 1 ? '' : 's'}` : 'Not connected'}
            </div>
          </>
        )}
      </button>
    </div>
  )
}

// ── Main Footer ───────────────────────────────────────────────────────────────

export default function Footer({ onNavigate }: FooterProps) {
  return (
    <footer className="shrink-0 px-5 pb-3 pt-2">
      <div className="grid gap-3" style={{ gridTemplateColumns: '3fr 1.4fr 1fr 1fr' }}>

        <FinanceTiles onNavigate={onNavigate} />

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
