'use client'

import { useEffect, useState } from 'react'

interface Category {
  name: string
  group: string
  budgeted: number
  spent: number
}

interface Account {
  name: string
  type: string
  offBudget: boolean
  balance: number
}

interface UpcomingBill {
  name: string
  amount: number
  date: string
}

interface Task {
  id: string
  content: string
  due?: { date: string; datetime?: string }
  priority: number
}

interface TaskStats {
  due_today: number
  due_tomorrow: number
  total: number
  completed: number
}

interface CalEvent {
  id: string
  title: string
  start_at: string
  end_at: string
  all_day: boolean
  calendar_name: string
  calendar_color: string
  life_area: string
}

interface FinanceSummary {
  month: string
  totalBudgeted: number
  totalSpent: number
  remaining: number
  totalIncome: number
  categories: Category[]
  accounts: Account[]
  netWorth: number
  upcomingBills: UpcomingBill[]
}

function fmt(n: number) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    maximumFractionDigits: 0,
  }).format(n)
}

function fmtDate(dateStr: string) {
  const d = new Date(dateStr + 'T00:00:00')
  return d.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
}

function fmtDateShort(dateStr: string) {
  const d = new Date(dateStr + 'T00:00:00')
  const mon = d.toLocaleDateString('en-US', { month: 'short' }).toUpperCase()
  const day = d.getDate()
  return { mon, day }
}

function daysUntil(dateStr: string) {
  const today = new Date()
  today.setHours(0, 0, 0, 0)
  const target = new Date(dateStr + 'T00:00:00')
  const diff = Math.round((target.getTime() - today.getTime()) / 86400000)
  if (diff === 0) return 'Today'
  if (diff === 1) return 'Tomorrow'
  if (diff < 0) return `${Math.abs(diff)}d ago`
  return `in ${diff}d`
}

// Account card gradient by account type/name — savings checked before checking
function getCardStyle(account: Account): string {
  if (account.balance < 0) {
    return 'linear-gradient(135deg, #2e0a0a, #4a1010)'
  }
  const name = account.name.toLowerCase()
  if (name.includes('hsa') || name.includes('health')) {
    return 'linear-gradient(135deg, #0a2a2a, #0f4a3a)'
  }
  if (name.includes('invest') || name.includes('brokerage') || name.includes('401') || name.includes('ira')) {
    return 'linear-gradient(135deg, #1a0a2e, #2d1052)'
  }
  if (account.offBudget) {
    return 'linear-gradient(135deg, #1a0a2e, #2d1052)'
  }
  if (name.includes('saving') || name.includes('sav')) {
    return 'linear-gradient(135deg, #0a1a2e, #0f2a4a)'
  }
  if (name.includes('check') || name.includes('chk') || account.type === 'checking') {
    return 'linear-gradient(135deg, #0a2318, #143d28)'
  }
  if (name.includes('credit') || name.includes('card') || account.type === 'credit') {
    return 'linear-gradient(135deg, #2e0a0a, #4a1010)'
  }
  return 'linear-gradient(135deg, #0a1a2e, #0f2a4a)'
}

function getAccountRole(account: Account): string {
  const name = account.name.toLowerCase()
  if (name.includes('hsa')) return 'HSA Benefits'
  if (name.includes('invest') || name.includes('brokerage')) return 'Investment'
  if (name.includes('401')) return '401(k)'
  if (name.includes('ira')) return 'IRA'
  if (name.includes('credit') || name.includes('card') || account.type === 'credit') return 'Credit Card'
  if (name.includes('saving') || name.includes('sav')) return 'Savings'
  if (name.includes('check') || name.includes('chk') || account.type === 'checking') return 'Checking'
  if (account.offBudget) return 'Off Budget'
  return account.type || 'Account'
}

export default function FinanceView({ onBack }: { onBack: () => void }) {
  const [data, setData] = useState<FinanceSummary | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [loading, setLoading] = useState(true)

  // Tasks
  const [taskStats, setTaskStats] = useState<TaskStats | null>(null)
  const [upcomingTasks, setUpcomingTasks] = useState<Task[]>([])
  const [tasksLoading, setTasksLoading] = useState(true)

  // Calendar
  const [todayEvents, setTodayEvents] = useState<CalEvent[]>([])
  const [calLoading, setCalLoading] = useState(true)

  useEffect(() => {
    fetch('/api/finance')
      .then((r) => r.json())
      .then((d) => {
        if (d.error) setError(d.error)
        else setData(d)
      })
      .catch((e) => setError(e.message))
      .finally(() => setLoading(false))
  }, [])

  useEffect(() => {
    fetch('/api/tasks')
      .then((r) => r.ok ? r.json() : null)
      .then((d) => {
        if (d?.stats) setTaskStats(d.stats)
        if (d?.tasks) {
          const today = new Date().toISOString().split('T')[0]
          const tomorrow = new Date(Date.now() + 86400000).toISOString().split('T')[0]
          const upcoming = (d.tasks as Task[]).filter(
            (t) => t.due && (t.due.date === today || t.due.date === tomorrow)
          ).slice(0, 6)
          setUpcomingTasks(upcoming)
        }
      })
      .catch(() => {/* silent */})
      .finally(() => setTasksLoading(false))
  }, [])

  useEffect(() => {
    fetch('/api/google-calendar')
      .then((r) => r.ok ? r.json() : null)
      .then((d) => {
        if (d?.events) {
          const now = new Date()
          const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate())
          const todayEnd = new Date(todayStart.getTime() + 86400000)
          const events = (d.events as CalEvent[])
            .filter((e) => {
              const start = new Date(e.start_at)
              return start >= todayStart && start < todayEnd
            })
            .sort((a, b) => a.start_at.localeCompare(b.start_at))
            .slice(0, 8)
          setTodayEvents(events)
        }
      })
      .catch(() => {/* silent */})
      .finally(() => setCalLoading(false))
  }, [])

  const now = new Date()
  const dayName = now.toLocaleDateString('en-US', { weekday: 'long' })
  const dayNum = now.getDate()
  const monthYear = now.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  const monthLabel = data
    ? new Date(data.month + '-02').toLocaleString('default', { month: 'long', year: 'numeric' })
    : monthYear

  const spentPct = data ? Math.min(100, (data.totalSpent / (data.totalBudgeted || 1)) * 100) : 0
  const incomePct = data && data.totalIncome > 0
    ? Math.round(((data.totalIncome - data.totalSpent) / data.totalIncome) * 100)
    : 0

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        height: '100%',
        background: 'var(--plane, #0d1210)',
        color: 'var(--ink, #e8f2ec)',
        overflowY: 'auto',
        fontFamily: '"Plus Jakarta Sans", system-ui, sans-serif',
      }}
    >
      {/* Top bar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 12,
          padding: '16px 24px 0',
          flexShrink: 0,
        }}
      >
        <button
          onClick={onBack}
          style={{
            background: 'none',
            border: 'none',
            color: 'var(--muted, #5d7d6a)',
            cursor: 'pointer',
            fontSize: 13,
            fontFamily: '"IBM Plex Mono", monospace',
            letterSpacing: '.04em',
          }}
        >
          ← Back
        </button>
        <div style={{ flex: 1 }} />
        <div
          style={{
            fontFamily: '"IBM Plex Mono", monospace',
            fontSize: 10,
            letterSpacing: '.12em',
            textTransform: 'uppercase',
            color: 'var(--muted, #5d7d6a)',
            background: 'rgba(255,255,255,.06)',
            border: '1px solid rgba(255,255,255,.1)',
            borderRadius: 999,
            padding: '5px 12px',
          }}
        >
          {monthLabel.toUpperCase()}
        </div>
      </div>

      <div style={{ padding: '16px 24px 48px', display: 'flex', flexDirection: 'column', gap: 20 }}>

        {/* ── HERO ROW: date + stat tiles ── */}
        <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr 1fr 1fr', gap: 14 }}>
          {/* Date block */}
          <div
            style={{
              background: 'rgba(255,255,255,.04)',
              border: '1px solid rgba(255,255,255,.07)',
              borderRadius: 16,
              padding: '20px 22px',
              minWidth: 130,
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between',
            }}
          >
            <div
              style={{
                fontFamily: '"IBM Plex Mono", monospace',
                fontSize: 10,
                letterSpacing: '.16em',
                textTransform: 'uppercase',
                color: 'var(--accent, #4ade80)',
                marginBottom: 4,
              }}
            >
              {dayName}
            </div>
            <div style={{ fontSize: 60, fontWeight: 800, letterSpacing: '-.05em', lineHeight: 1 }}>
              {dayNum}
            </div>
            <div style={{ fontSize: 13, fontWeight: 600, color: 'rgba(255,255,255,.5)', marginTop: 6 }}>
              {monthYear}
            </div>
          </div>

          {/* Income tile */}
          <StatTile
            label="Income"
            value={data ? fmt(data.totalIncome) : '—'}
            sub="received this month"
            badge={data && data.totalIncome > 0 ? `▲ ${incomePct}% left` : null}
            badgeColor="green"
            loading={loading}
          />

          {/* Spent tile */}
          <StatTile
            label="Spent"
            value={data ? fmt(data.totalSpent) : '—'}
            sub={data ? `of ${fmt(data.totalBudgeted)} budgeted` : 'of budget'}
            badge={data ? `▼ ${Math.round(spentPct)}% used` : null}
            badgeColor={spentPct > 90 ? 'red' : spentPct > 70 ? 'yellow' : 'neutral'}
            loading={loading}
          />

          {/* Remaining tile */}
          <StatTile
            label="Remaining"
            value={data ? fmt(Math.abs(data.remaining)) : '—'}
            sub={data && data.remaining < 0 ? 'over budget' : 'left in budget'}
            badge={data ? (data.remaining >= 0 ? '→ on track' : '⚠ over') : null}
            badgeColor={data && data.remaining < 0 ? 'red' : 'neutral'}
            accent={data ? (data.remaining >= 0 ? 'var(--accent, #4ade80)' : '#f87171') : undefined}
            loading={loading}
          />
        </div>

        {/* ── ACCOUNTS: credit card style ── */}
        {data && (
          <div>
            <SectionHeader label="Accounts" chip={`${data.accounts.length} active`} chipColor="green" />
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: 12 }}>
              {data.accounts.map((account) => (
                <AccountCard key={account.name} account={account} />
              ))}
            </div>
          </div>
        )}

        {/* ── MID ROW: spending meters + upcoming bills ── */}
        {data && (
          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1.5fr) minmax(0,1fr)', gap: 16 }}>
            {/* Spending by category */}
            <Card>
              <CardTop
                eyebrow={monthLabel}
                title="Spending by Category"
                chip={`${fmt(data.totalSpent)} spent`}
              />
              <div style={{ display: 'flex', flexDirection: 'column', gap: 13 }}>
                {data.categories
                  .filter((c) => c.spent > 0)
                  .slice(0, 7)
                  .map((cat) => {
                    const pct = cat.budgeted > 0
                      ? Math.min(100, (cat.spent / cat.budgeted) * 100)
                      : 100
                    const color = pct > 90 ? '#f87171' : pct > 70 ? '#fbbf24' : 'var(--accent, #4ade80)'
                    return (
                      <div key={cat.name}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12.5, marginBottom: 5 }}>
                          <span style={{ fontWeight: 600 }}>{cat.name}</span>
                          <span style={{ fontFamily: '"IBM Plex Mono", monospace', fontSize: 11, color: 'rgba(255,255,255,.4)' }}>
                            {fmt(cat.spent)}{cat.budgeted > 0 ? ` / ${fmt(cat.budgeted)}` : ''}
                          </span>
                        </div>
                        <div style={{ height: 6, borderRadius: 999, background: 'rgba(255,255,255,.08)', overflow: 'hidden' }}>
                          <div style={{ height: '100%', width: `${pct}%`, borderRadius: 999, background: color }} />
                        </div>
                      </div>
                    )
                  })}
              </div>
            </Card>

            {/* Upcoming bills */}
            <Card>
              <CardTop
                eyebrow="Next 14 days"
                title="Upcoming Bills"
                chip={data.upcomingBills.length > 0 ? `${data.upcomingBills.length} due` : 'None'}
                chipColor={data.upcomingBills.length > 0 ? 'yellow' : 'neutral'}
              />
              {data.upcomingBills.length === 0 ? (
                <div style={{ fontSize: 12, color: 'rgba(255,255,255,.3)', fontStyle: 'italic' }}>
                  No scheduled bills found
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column' }}>
                  {data.upcomingBills.slice(0, 6).map((bill, i) => {
                    const { mon, day } = fmtDateShort(bill.date)
                    const when = daysUntil(bill.date)
                    const urgent = when === 'Today' || when === 'Tomorrow'
                    return (
                      <div
                        key={i}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: 10,
                          padding: '9px 0',
                          borderBottom: i < data.upcomingBills.length - 1 ? '1px solid rgba(255,255,255,.07)' : 'none',
                        }}
                      >
                        <div
                          style={{
                            fontFamily: '"IBM Plex Mono", monospace',
                            fontSize: 9,
                            letterSpacing: '.06em',
                            background: 'rgba(255,255,255,.08)',
                            color: 'rgba(255,255,255,.4)',
                            padding: '4px 7px',
                            borderRadius: 7,
                            minWidth: 36,
                            textAlign: 'center',
                            lineHeight: 1.4,
                          }}
                        >
                          {mon}<br />{day}
                        </div>
                        <div style={{ fontSize: 12.5, fontWeight: 600, flex: 1 }}>{bill.name}</div>
                        <div
                          style={{
                            fontFamily: '"IBM Plex Mono", monospace',
                            fontSize: 10,
                            color: urgent ? '#f87171' : 'rgba(255,255,255,.35)',
                            flexShrink: 0,
                          }}
                        >
                          {when}
                        </div>
                        <div
                          style={{
                            fontFamily: '"IBM Plex Mono", monospace',
                            fontSize: 12.5,
                            fontWeight: 600,
                            minWidth: 54,
                            textAlign: 'right',
                          }}
                        >
                          {fmt(bill.amount)}
                        </div>
                      </div>
                    )
                  })}
                </div>
              )}
            </Card>
          </div>
        )}

        {loading && (
          <div
            style={{
              textAlign: 'center',
              color: 'rgba(255,255,255,.3)',
              fontSize: 13,
              padding: '40px 0',
              fontFamily: '"IBM Plex Mono", monospace',
              letterSpacing: '.06em',
            }}
          >
            Connecting to Actual…
          </div>
        )}

        {error && (
          <div
            style={{
              background: 'rgba(248,113,113,.08)',
              border: '1px solid rgba(248,113,113,.2)',
              borderRadius: 14,
              padding: 16,
              fontSize: 12,
              color: '#f87171',
            }}
          >
            <div style={{ fontWeight: 700, marginBottom: 4 }}>Connection error</div>
            <div style={{ color: 'rgba(255,255,255,.4)', fontFamily: '"IBM Plex Mono", monospace', fontSize: 11 }}>
              {error}
            </div>
          </div>
        )}

        {/* ── TASKS + CALENDAR ROW ── */}
        <div style={{ display: 'grid', gridTemplateColumns: 'minmax(0,1fr) minmax(0,1.4fr)', gap: 16 }}>

          {/* Tasks */}
          <Card>
            <CardTop
              eyebrow="Todoist"
              title="Tasks"
              chip={taskStats ? `${taskStats.due_today} due today` : '—'}
              chipColor={taskStats && taskStats.due_today > 0 ? 'yellow' : 'neutral'}
            />
            {tasksLoading ? (
              <div style={{ fontSize: 12, color: 'rgba(255,255,255,.25)', fontFamily: '"IBM Plex Mono", monospace' }}>Loading…</div>
            ) : !taskStats ? (
              <div style={{ fontSize: 12, color: 'rgba(255,255,255,.25)', fontStyle: 'italic' }}>Todoist not connected</div>
            ) : (
              <>
                {/* Stats row */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginBottom: 4 }}>
                  {[
                    { label: 'Today', value: taskStats.due_today },
                    { label: 'Tomorrow', value: taskStats.due_tomorrow },
                    { label: 'Total', value: taskStats.total },
                  ].map(({ label, value }) => (
                    <div
                      key={label}
                      style={{
                        background: 'rgba(255,255,255,.05)',
                        borderRadius: 10,
                        padding: '10px 8px',
                        textAlign: 'center',
                      }}
                    >
                      <div style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-.03em' }}>{value}</div>
                      <div style={{ fontFamily: '"IBM Plex Mono", monospace', fontSize: 8.5, letterSpacing: '.1em', textTransform: 'uppercase', color: 'rgba(255,255,255,.35)', marginTop: 3 }}>{label}</div>
                    </div>
                  ))}
                </div>
                {/* Completion bar */}
                {taskStats.due_today > 0 && (
                  <div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10.5, color: 'rgba(255,255,255,.4)', marginBottom: 5 }}>
                      <span>{taskStats.completed} completed</span>
                      <span>{Math.round((taskStats.completed / taskStats.due_today) * 100)}%</span>
                    </div>
                    <div style={{ height: 5, borderRadius: 999, background: 'rgba(255,255,255,.08)' }}>
                      <div style={{ height: '100%', borderRadius: 999, background: 'var(--accent, #4ade80)', width: `${Math.min(100, (taskStats.completed / taskStats.due_today) * 100)}%` }} />
                    </div>
                  </div>
                )}
                {/* Upcoming task list */}
                {upcomingTasks.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 1, marginTop: 4 }}>
                    {upcomingTasks.map((t, i) => {
                      const isToday = t.due?.date === new Date().toISOString().split('T')[0]
                      const priorityColor = t.priority === 1 ? '#f87171' : t.priority === 2 ? '#fbbf24' : t.priority === 3 ? '#60a5fa' : 'rgba(255,255,255,.25)'
                      return (
                        <div
                          key={t.id}
                          style={{
                            display: 'flex',
                            alignItems: 'center',
                            gap: 8,
                            padding: '7px 0',
                            borderBottom: i < upcomingTasks.length - 1 ? '1px solid rgba(255,255,255,.06)' : 'none',
                          }}
                        >
                          <div style={{ width: 7, height: 7, borderRadius: '50%', background: priorityColor, flexShrink: 0 }} />
                          <div style={{ fontSize: 12, flex: 1, lineHeight: 1.3 }}>{t.content}</div>
                          <div style={{ fontFamily: '"IBM Plex Mono", monospace', fontSize: 9.5, color: isToday ? '#fbbf24' : 'rgba(255,255,255,.3)', flexShrink: 0 }}>
                            {isToday ? 'today' : 'tmrw'}
                          </div>
                        </div>
                      )
                    })}
                  </div>
                )}
              </>
            )}
          </Card>

          {/* Today's Agenda */}
          <Card>
            <CardTop
              eyebrow={new Date().toLocaleDateString('en-US', { weekday: 'long', month: 'short', day: 'numeric' })}
              title="Today's Agenda"
              chip={calLoading ? '…' : todayEvents.length > 0 ? `${todayEvents.length} events` : 'Clear'}
              chipColor={todayEvents.length > 0 ? 'neutral' : 'green'}
            />
            {calLoading ? (
              <div style={{ fontSize: 12, color: 'rgba(255,255,255,.25)', fontFamily: '"IBM Plex Mono", monospace' }}>Loading…</div>
            ) : todayEvents.length === 0 ? (
              <div style={{ fontSize: 12, color: 'rgba(255,255,255,.25)', fontStyle: 'italic' }}>No events today</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 1 }}>
                {todayEvents.map((ev, i) => {
                  const timeStr = ev.all_day
                    ? 'All day'
                    : new Date(ev.start_at).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
                  return (
                    <div
                      key={ev.id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        gap: 10,
                        padding: '8px 0',
                        borderBottom: i < todayEvents.length - 1 ? '1px solid rgba(255,255,255,.06)' : 'none',
                      }}
                    >
                      {/* Calendar color bar */}
                      <div style={{ width: 3, borderRadius: 999, alignSelf: 'stretch', background: ev.calendar_color || '#6b7280', flexShrink: 0 }} />
                      <div style={{ flex: 1, minWidth: 0 }}>
                        <div style={{ fontSize: 12.5, fontWeight: 600, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{ev.title}</div>
                        <div style={{ fontFamily: '"IBM Plex Mono", monospace', fontSize: 9.5, color: 'rgba(255,255,255,.35)', marginTop: 2 }}>{ev.calendar_name}</div>
                      </div>
                      <div style={{ fontFamily: '"IBM Plex Mono", monospace', fontSize: 10, color: 'rgba(255,255,255,.4)', flexShrink: 0 }}>{timeStr}</div>
                    </div>
                  )
                })}
              </div>
            )}
          </Card>
        </div>

        {/* ── PURCHASE ORDERS ── */}
        <div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
            <div>
              <div style={{ fontFamily: '"IBM Plex Mono", monospace', fontSize: 8.5, letterSpacing: '.16em', textTransform: 'uppercase', color: 'rgba(255,255,255,.3)', marginBottom: 4 }}>
                Personal Finance Dept.
              </div>
              <div style={{ fontSize: 14, fontWeight: 700 }}>Purchase Orders</div>
            </div>
            <div style={{ fontSize: 11, color: 'rgba(255,255,255,.3)', fontFamily: '"IBM Plex Mono", monospace', fontStyle: 'italic' }}>
              Coming soon
            </div>
          </div>
          <div
            style={{
              background: 'rgba(255,255,255,.03)',
              border: '1px dashed rgba(255,255,255,.1)',
              borderRadius: 16,
              padding: '28px 20px',
              textAlign: 'center',
              color: 'rgba(255,255,255,.2)',
              fontSize: 13,
              fontFamily: '"IBM Plex Mono", monospace',
              letterSpacing: '.04em',
            }}
          >
            Funding authorizations and account transfers will appear here
          </div>
        </div>

        {/* ── NET WORTH footer ── */}
        {data && (
          <div
            style={{
              background: 'rgba(255,255,255,.04)',
              border: '1px solid rgba(255,255,255,.07)',
              borderRadius: 16,
              padding: '16px 20px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div>
              <div style={{ fontFamily: '"IBM Plex Mono", monospace', fontSize: 9, letterSpacing: '.16em', textTransform: 'uppercase', color: 'rgba(255,255,255,.3)', marginBottom: 4 }}>
                Total Net Worth
              </div>
              <div style={{ fontSize: 11, color: 'rgba(255,255,255,.4)' }}>All accounts combined</div>
            </div>
            <div
              style={{
                fontSize: 28,
                fontWeight: 800,
                letterSpacing: '-.03em',
                color: data.netWorth >= 0 ? 'var(--accent, #4ade80)' : '#f87171',
              }}
            >
              {fmt(data.netWorth)}
            </div>
          </div>
        )}

      </div>
    </div>
  )
}

/* ── Sub-components ── */

function StatTile({
  label,
  value,
  sub,
  badge,
  badgeColor = 'neutral',
  accent,
  loading,
}: {
  label: string
  value: string
  sub: string
  badge: string | null
  badgeColor?: 'green' | 'red' | 'yellow' | 'neutral'
  accent?: string
  loading?: boolean
}) {
  const badgeBg: Record<string, string> = {
    green: 'rgba(74,222,128,.12)',
    red: 'rgba(248,113,113,.12)',
    yellow: 'rgba(251,191,36,.12)',
    neutral: 'rgba(255,255,255,.07)',
  }
  const badgeFg: Record<string, string> = {
    green: '#4ade80',
    red: '#f87171',
    yellow: '#fbbf24',
    neutral: 'rgba(255,255,255,.4)',
  }
  return (
    <div
      style={{
        background: 'rgba(255,255,255,.04)',
        border: '1px solid rgba(255,255,255,.07)',
        borderRadius: 16,
        padding: '20px 20px',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        gap: 8,
      }}
    >
      <div>
        <div style={{ fontFamily: '"IBM Plex Mono", monospace', fontSize: 9, letterSpacing: '.16em', textTransform: 'uppercase', color: 'rgba(255,255,255,.35)', marginBottom: 8 }}>
          {label}
        </div>
        {badge && (
          <div
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              borderRadius: 999,
              padding: '3px 10px',
              fontFamily: '"IBM Plex Mono", monospace',
              fontSize: 10,
              fontWeight: 500,
              marginBottom: 8,
              background: badgeBg[badgeColor],
              color: badgeFg[badgeColor],
            }}
          >
            {badge}
          </div>
        )}
      </div>
      <div style={{ fontSize: 28, fontWeight: 800, letterSpacing: '-.04em', lineHeight: 1.1, color: loading ? 'rgba(255,255,255,.2)' : (accent || 'var(--ink, #e8f2ec)') }}>
        {loading ? '—' : value}
      </div>
      <div style={{ fontSize: 11.5, color: 'rgba(255,255,255,.35)' }}>{sub}</div>
    </div>
  )
}

function AccountCard({ account }: { account: Account }) {
  return (
    <div
      style={{
        position: 'relative',
        borderRadius: 14,
        padding: '18px 18px 16px',
        minHeight: 128,
        overflow: 'hidden',
        display: 'flex',
        flexDirection: 'column',
        justifyContent: 'space-between',
        background: getCardStyle(account),
        boxShadow: '0 4px 16px rgba(0,0,0,.5)',
      }}
    >
      {/* glow circle */}
      <div
        style={{
          position: 'absolute',
          right: -40,
          top: -40,
          width: 130,
          height: 130,
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(255,255,255,.12) 0%, transparent 70%)',
          pointerEvents: 'none',
        }}
      />
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
        {/* chip */}
        <div
          style={{
            width: 24,
            height: 17,
            borderRadius: 3,
            background: 'rgba(255,255,255,.25)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <div style={{ width: 12, height: 8, borderRadius: 2, border: '1px solid rgba(255,255,255,.5)' }} />
        </div>
        <div style={{ fontFamily: '"IBM Plex Mono", monospace', fontSize: 8.5, letterSpacing: '.16em', textTransform: 'uppercase', color: 'rgba(255,255,255,.45)' }}>
          {account.offBudget ? 'Off Budget' : 'On Budget'}
        </div>
      </div>
      <div>
        <div style={{ fontSize: 13, fontWeight: 700, color: '#fff', marginBottom: 2 }}>{account.name}</div>
        <div style={{ fontFamily: '"IBM Plex Mono", monospace', fontSize: 8.5, letterSpacing: '.12em', textTransform: 'uppercase', color: 'rgba(255,255,255,.4)' }}>
          {getAccountRole(account)} · {account.type}
        </div>
      </div>
      <div>
        <div style={{ fontFamily: '"IBM Plex Mono", monospace', fontSize: 8, letterSpacing: '.12em', textTransform: 'uppercase', color: 'rgba(255,255,255,.4)', marginBottom: 3 }}>
          Balance
        </div>
        <div style={{ fontSize: 20, fontWeight: 800, letterSpacing: '-.03em', color: account.balance < 0 ? '#fca5a5' : '#fff' }}>
          {fmt(account.balance)}
        </div>
      </div>
    </div>
  )
}

function Card({ children }: { children: React.ReactNode }) {
  return (
    <div
      style={{
        background: 'rgba(255,255,255,.04)',
        border: '1px solid rgba(255,255,255,.07)',
        borderRadius: 16,
        padding: '18px 20px',
        display: 'flex',
        flexDirection: 'column',
        gap: 14,
      }}
    >
      {children}
    </div>
  )
}

function SectionHeader({ label, chip, chipColor = 'neutral' }: { label: string; chip?: string; chipColor?: 'green' | 'yellow' | 'red' | 'neutral' }) {
  const bg: Record<string, string> = { green: 'rgba(74,222,128,.12)', yellow: 'rgba(251,191,36,.12)', red: 'rgba(248,113,113,.12)', neutral: 'rgba(255,255,255,.07)' }
  const fg: Record<string, string> = { green: '#4ade80', yellow: '#fbbf24', red: '#f87171', neutral: 'rgba(255,255,255,.4)' }
  return (
    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 12 }}>
      <div style={{ fontSize: 14, fontWeight: 700 }}>{label}</div>
      {chip && (
        <span
          style={{
            fontFamily: '"IBM Plex Mono", monospace',
            fontSize: 9.5,
            letterSpacing: '.06em',
            padding: '3px 9px',
            borderRadius: 999,
            background: bg[chipColor],
            color: fg[chipColor],
          }}
        >
          {chip}
        </span>
      )}
    </div>
  )
}

function CardTop({ eyebrow, title, chip, chipColor = 'neutral' }: { eyebrow: string; title: string; chip?: string; chipColor?: 'green' | 'yellow' | 'red' | 'neutral' }) {
  const bg: Record<string, string> = { green: 'rgba(74,222,128,.12)', yellow: 'rgba(251,191,36,.12)', red: 'rgba(248,113,113,.12)', neutral: 'rgba(255,255,255,.07)' }
  const fg: Record<string, string> = { green: '#4ade80', yellow: '#fbbf24', red: '#f87171', neutral: 'rgba(255,255,255,.4)' }
  return (
    <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between' }}>
      <div>
        <div style={{ fontFamily: '"IBM Plex Mono", monospace', fontSize: 8.5, letterSpacing: '.16em', textTransform: 'uppercase', color: 'rgba(255,255,255,.3)', marginBottom: 4 }}>
          {eyebrow}
        </div>
        <div style={{ fontSize: 14, fontWeight: 700 }}>{title}</div>
      </div>
      {chip && (
        <span
          style={{
            fontFamily: '"IBM Plex Mono", monospace',
            fontSize: 9.5,
            letterSpacing: '.06em',
            padding: '3px 9px',
            borderRadius: 999,
            background: bg[chipColor],
            color: fg[chipColor],
            border: `1px solid rgba(255,255,255,.1)`,
            flexShrink: 0,
          }}
        >
          {chip}
        </span>
      )}
    </div>
  )
}
