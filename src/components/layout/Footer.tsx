'use client'

import { useEffect, useMemo, useState, useSyncExternalStore } from 'react'
import type { DashboardView } from '@/types'
import { DEMO_INDICES, MY_STOCKS, ROTATE_SECONDS, demoQuote, type Quote } from '@/config/market'

interface FooterProps {
  onNavigate: (view: DashboardView, date?: Date) => void
}

const UP = '#4ADE80'
const DOWN = '#F87171'

const usd = (n: number) =>
  new Intl.NumberFormat('en-US', { style: 'currency', currency: 'USD', maximumFractionDigits: 0 }).format(n)

// ── Finance cards (live from Actual Budget via /api/finance) ──────────────────

interface FinanceSummary {
  month: string
  totalIncome: number
  totalSpent: number
  remaining: number
  netWorth: number
  accounts: { name: string; balance: number }[]
}

interface FinanceCardProps {
  title: string
  month: string
  amount: string
  amountClass?: string
  pill: string
  pillClass: string
  chips: string[]
  foot: string
  loading: boolean
  onClick: () => void
}

function FinanceCard({ title, month, amount, amountClass = 'text-text', pill, pillClass, chips, foot, loading, onClick }: FinanceCardProps) {
  return (
    <button
      onClick={onClick}
      className="bg-card rounded-2xl border border-border px-2.5 py-2.5 text-left transition-all hover:border-accent hover:shadow-sm cursor-pointer min-w-0 flex flex-col gap-1 overflow-hidden"
    >
      <div className="flex items-center justify-between gap-1">
        <span className="text-xs font-bold text-text truncate">{title}</span>
        <span className="text-[9px] text-text-secondary border border-border rounded-full px-1.5 py-px shrink-0">{month}</span>
      </div>

      {loading ? (
        <div className="animate-pulse space-y-1.5 pt-1">
          <div className="h-5 w-24 bg-card-alt rounded" />
          <div className="h-3 w-16 bg-card-alt rounded" />
        </div>
      ) : (
        <>
          <div className={`text-[22px] font-bold leading-tight tabular-nums whitespace-nowrap ${amountClass}`}>{amount}</div>
          <div className="flex items-end justify-between gap-1.5 min-w-0">
            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full whitespace-nowrap ${pillClass}`}>{pill}</span>
            <div className="flex flex-col items-end gap-0.5 min-w-0">
              {chips.map((c) => (
                <span key={c} className="flex items-center gap-1 text-[10px] text-text-secondary max-w-full">
                  <span className="w-3 h-3 rounded-full bg-accent/20 shrink-0" />
                  <span className="truncate">{c}</span>
                </span>
              ))}
            </div>
          </div>
          <div className="text-[10px] text-text-secondary truncate">{foot}</div>
        </>
      )}
    </button>
  )
}

function FinanceCards({ onNavigate }: { onNavigate: (view: DashboardView) => void }) {
  const [data, setData] = useState<FinanceSummary | null>(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/finance')
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => { if (d && !d.error) setData(d) })
      .catch(() => {/* silent */})
      .finally(() => setLoading(false))
  }, [])

  const go = () => onNavigate('finance')
  const income = data?.totalIncome ?? 0
  const spent = data?.totalSpent ?? 0
  const spentPct = income > 0 ? Math.min(999, Math.round((spent / income) * 100)) : 0
  const month = data ? new Date(data.month + '-02').toLocaleString('default', { month: 'short' }) : 'Month'

  // Largest balances first; show the top two and count the rest
  const accounts = [...(data?.accounts ?? [])].sort((x, y) => y.balance - x.balance)
  const topTwo = accounts.slice(0, 2)
  const left = data ? (data.remaining < 0 ? `${usd(Math.abs(data.remaining))} over` : `${usd(data.remaining)} left`) : ''

  const NEUTRAL = 'bg-card-alt text-text-secondary'
  const GOOD = 'bg-emerald-500/15 text-emerald-500'
  const BAD = 'bg-red-500/15 text-red-500'

  return (
    <div className="grid grid-cols-3 gap-2.5 min-w-0">
      <FinanceCard
        title="Net Worth"
        month={month}
        amount={data ? usd(data.netWorth) : '$—'}
        amountClass={data && data.netWorth < 0 ? 'text-red-400' : 'text-text'}
        pill={data ? `${accounts.length} acct${accounts.length === 1 ? '' : 's'}` : 'Offline'}
        pillClass={NEUTRAL}
        chips={topTwo.map((a) => `${a.name} ${usd(a.balance)}`)}
        foot={data ? (accounts.length > 2 ? `Top 2 of ${accounts.length} accounts` : 'All accounts') : 'Not connected'}
        loading={loading}
        onClick={go}
      />
      <FinanceCard
        title="Income"
        month={month}
        amount={data ? usd(income) : '$—'}
        pill={`↑ ${month}`}
        pillClass={data ? GOOD : NEUTRAL}
        chips={data ? [left] : []}
        foot={data ? 'Earned so far' : 'Not connected'}
        loading={loading}
        onClick={go}
      />
      <FinanceCard
        title="Spent"
        month={month}
        amount={data ? usd(spent) : '$—'}
        pill={data && income > 0 ? `${spentPct}%` : '—'}
        pillClass={data && data.remaining < 0 ? BAD : NEUTRAL}
        chips={data && income > 0 ? ['of income'] : []}
        foot={data ? 'Spent so far' : 'Not connected'}
        loading={loading}
        onClick={go}
      />
    </div>
  )
}

// ── Market Watch: three rotating stock cards + scrolling ticker ───────────────
// Numbers are DEMO until a live data source is connected (see src/config/market.ts).

function Sparkline({ spark, color }: { spark: number[]; color: string }) {
  const pts = spark.length > 1 ? spark : [1, 1]
  const min = Math.min(...pts)
  const max = Math.max(...pts)
  const span = max - min || 1
  const coords = pts.map((v, i) => `${((i / (pts.length - 1)) * 100).toFixed(1)},${(28 - ((v - min) / span) * 24).toFixed(1)}`)
  const line = coords.join(' ')
  return (
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="w-full h-8" aria-hidden="true">
      <polygon points={`${line} 100,30 0,30`} fill={color} fillOpacity="0.14" />
      <polyline points={line} fill="none" stroke={color} strokeWidth="1.5" strokeLinejoin="round" vectorEffect="non-scaling-stroke" />
    </svg>
  )
}

const fmtPct = (n: number) => `${n >= 0 ? '+' : ''}${n.toFixed(2)}%`
const fmtChg = (n: number) => `${n >= 0 ? '+' : ''}${n.toFixed(2)}`
const fmtPrice = (n: number) => n.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

function StockCard({ quote }: { quote: Quote }) {
  const up = quote.change >= 0
  const color = up ? UP : DOWN
  return (
    <div className="bg-[#171A20] rounded-xl p-2 min-w-0 flex flex-col justify-between">
      <div className="flex justify-between gap-1">
        <div className="min-w-0">
          <div className="text-xs font-bold text-white">
            <span className="text-[9px]" style={{ color }}>{up ? '▲' : '▼'}</span> {quote.symbol}
          </div>
          <div className="text-[9px] text-gray-400 truncate">{quote.name}</div>
        </div>
        <div className="text-right text-[10px] font-bold leading-snug whitespace-nowrap" style={{ color }}>
          {fmtPct(quote.changePct)}
          <br />
          {fmtChg(quote.change)}
        </div>
      </div>
      <Sparkline spark={quote.spark} color={color} />
      <div className="text-[15px] text-white text-center tabular-nums">${fmtPrice(quote.price)}</div>
    </div>
  )
}

function TickerItems({ items }: { items: Quote[] }) {
  return (
    <>
      {items.map((it) => (
        <span key={it.symbol} className="px-3.5 whitespace-nowrap">
          <b className="text-white">{it.symbol}</b>{' '}
          <span className="text-gray-400">{fmtPrice(it.price)}</span>{' '}
          <span style={{ color: it.change >= 0 ? UP : DOWN }}>{fmtPct(it.changePct)}</span>
        </span>
      ))}
    </>
  )
}

function MarketWatch() {
  const stocks = useMemo(() => MY_STOCKS.map(demoQuote), [])
  const pages = stocks.length > 3 ? Math.ceil(stocks.length / 3) : 1
  const [page, setPage] = useState(0)

  useEffect(() => {
    if (pages < 2) return
    const id = setInterval(() => setPage((p) => (p + 1) % pages), ROTATE_SECONDS * 1000)
    return () => clearInterval(id)
  }, [pages])

  // Three cards at a time; wrap around so the last group is always full
  const visible = stocks.length <= 3
    ? stocks
    : [0, 1, 2].map((i) => stocks[(page * 3 + i) % stocks.length])
  const tickerItems = [...DEMO_INDICES, ...stocks]

  return (
    <div className="flex flex-col gap-1.5 min-w-0">
      <div className="grid grid-cols-3 gap-1.5 h-[104px]">
        {visible.map((q) => (
          <StockCard key={q.symbol} quote={q} />
        ))}
      </div>
      <div className="bg-black rounded-md h-6 flex items-center overflow-hidden">
        <div className="shrink-0 h-full px-2 flex items-center text-[9px] font-bold tracking-wider text-gray-400 bg-[#111]">
          MARKET · DEMO
        </div>
        <div className="flex-1 min-w-0 overflow-hidden" aria-label="Market ticker">
          <div className="ticker-track font-mono text-[11px]">
            <TickerItems items={tickerItems} />
            <span aria-hidden="true" className="contents"><TickerItems items={tickerItems} /></span>
          </div>
        </div>
        {pages > 1 && (
          <div className="shrink-0 px-2 flex gap-1" aria-hidden="true">
            {Array.from({ length: pages }).map((_, i) => (
              <span key={i} className="w-1.5 h-1.5 rounded-full" style={{ background: i === page ? '#FFFFFF' : '#4B5563' }} />
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

// ── Fitness · this week (DEMO data until a workout source is connected) ───────

const WEEK_LETTERS = ['M', 'T', 'W', 'T', 'F', 'S', 'S']

interface WeekPerson {
  name: string
  color: string
  goal: number
  done: number[]
}

const WEEK_DEMO: WeekPerson[] = [
  { name: 'Chris', color: '#22c55e', goal: 5, done: [1, 1, 0, 1, 1, 0, 0] },
  { name: 'Eryn', color: '#a855f7', goal: 4, done: [1, 0, 1, 1, 0, 0, 0] },
]

function FitnessWeek({ onNavigate }: { onNavigate: (view: DashboardView) => void }) {
  // Monday = 0. Server snapshot is -1 so server and client markup match on hydration.
  const today = useSyncExternalStore(
    () => () => {},
    () => (new Date().getDay() + 6) % 7,
    () => -1,
  )

  return (
    <button
      onClick={() => onNavigate('fitness')}
      className="bg-card rounded-2xl border border-border px-3 py-2.5 text-left transition-all hover:border-accent hover:shadow-sm cursor-pointer min-w-0 flex flex-col gap-1.5"
    >
      <div className="text-[10px] font-semibold text-text-muted uppercase tracking-wider">
        Fitness · this week
        <span className="ml-1.5 text-[8px] font-normal normal-case text-text-muted/70">(demo)</span>
      </div>
      {WEEK_DEMO.map((p) => {
        const done = p.done.map((d, i) => d === 1 && today >= 0 && i <= today)
        const count = done.filter(Boolean).length
        let streak = 0
        for (let i = today >= 0 ? (done[today] ? today : today - 1) : -1; i >= 0 && done[i]; i--) streak++
        return (
          <div key={p.name} className="flex flex-col gap-1">
            <div className="flex items-baseline justify-between gap-1 min-w-0">
              <span className="text-[11px] font-bold" style={{ color: p.color }}>{p.name}</span>
              <span className="text-[10px] text-text-secondary truncate">
                {count} of {p.goal}{streak > 0 ? ` · ${streak}-day streak` : ''}
              </span>
            </div>
            <div className="grid grid-cols-7 gap-1">
              {WEEK_LETTERS.map((l, i) => (
                <div key={i} className="flex flex-col items-center gap-0.5">
                  <span
                    className={`w-4 h-4 rounded-full border-[1.5px] ${i === today ? 'ring-2 ring-accent ring-offset-1 ring-offset-card' : ''}`}
                    style={{ background: done[i] ? p.color : 'transparent', borderColor: done[i] ? p.color : 'var(--border)' }}
                  />
                  <span className="text-[9px] text-text-secondary">{l}</span>
                </div>
              ))}
            </div>
          </div>
        )
      })}
    </button>
  )
}

// ── Main Footer ───────────────────────────────────────────────────────────────

export default function Footer({ onNavigate }: FooterProps) {
  return (
    <footer className="shrink-0 px-5 pb-3 pt-2">
      <div
        className="grid gap-3 h-[140px]"
        style={{ gridTemplateColumns: 'minmax(0, 1fr) minmax(0, 0.95fr) 230px' }}
      >
        <FinanceCards onNavigate={onNavigate} />
        <MarketWatch />
        <FitnessWeek onNavigate={onNavigate} />
      </div>
    </footer>
  )
}
