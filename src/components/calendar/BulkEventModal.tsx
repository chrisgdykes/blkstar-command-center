'use client'

import { useState, useEffect, useCallback } from 'react'

interface RoverClient {
  id: string
  clientName: string
  dogs: string[]
  pet_count: number
}

interface BulkEventModalProps {
  onClose: () => void
  onCreated: () => void
}

const EVENT_TYPES = [
  { label: 'Drop-In Visit', emoji: '🐾', duration: 30 },
  { label: 'Dog Walking', emoji: '🦮', duration: 30 },
  { label: 'House Sitting', emoji: '🏠', duration: 0 },
  { label: 'Boarding', emoji: '🛏️', duration: 0 },
  { label: 'Meet & Greet', emoji: '🤝', duration: 30 },
  { label: 'Custom', emoji: '✏️', duration: 0 },
]

const DEFAULT_TIMES: Record<string, string> = {
  'Drop-In Visit': '10:00',
  'Dog Walking':   '09:00',
  'House Sitting': '',
  'Boarding':      '',
  'Meet & Greet':  '11:00',
  'Custom':        '10:00',
}

function getDaysInMonth(year: number, month: number) {
  return new Date(year, month + 1, 0).getDate()
}
function getFirstDayOfWeek(year: number, month: number) {
  return new Date(year, month, 1).getDay()
}
function toDateStr(year: number, month: number, day: number) {
  return `${year}-${String(month + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

export default function BulkEventModal({ onClose, onCreated }: BulkEventModalProps) {
  const [clients, setClients] = useState<RoverClient[]>([])
  const [selectedClient, setSelectedClient] = useState<RoverClient | null>(null)
  const [eventType, setEventType] = useState(EVENT_TYPES[0])
  const [customTitle, setCustomTitle] = useState('')
  const [startTime, setStartTime] = useState('10:00')
  const [endTime, setEndTime] = useState('10:30')
  const [allDay, setAllDay] = useState(false)
  const [selectedDates, setSelectedDates] = useState<Set<string>>(new Set())
  const [calYear, setCalYear] = useState(new Date().getFullYear())
  const [calMonth, setCalMonth] = useState(new Date().getMonth())
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<{ created: number; failed: number } | null>(null)
  const [step, setStep] = useState<'config' | 'dates' | 'confirm'>('config')

  useEffect(() => {
    fetch('/api/rover/clients')
      .then(r => r.json())
      .then(data => {
        if (Array.isArray(data)) setClients(data)
      })
      .catch(() => {})
  }, [])

  // Auto-set times when event type changes
  useEffect(() => {
    const def = DEFAULT_TIMES[eventType.label]
    if (def) {
      setStartTime(def)
      const [h, m] = def.split(':').map(Number)
      const endM = m + eventType.duration
      setEndTime(`${String(h + Math.floor(endM / 60)).padStart(2, '0')}:${String(endM % 60).padStart(2, '0')}`)
      setAllDay(false)
    } else {
      setAllDay(true)
    }
  }, [eventType])

  const toggleDate = useCallback((dateStr: string) => {
    setSelectedDates(prev => {
      const next = new Set(prev)
      if (next.has(dateStr)) next.delete(dateStr)
      else next.add(dateStr)
      return next
    })
  }, [])

  const title = eventType.label === 'Custom'
    ? customTitle
    : selectedClient
      ? `${eventType.emoji} ${eventType.label} · ${selectedClient.clientName}`
      : `${eventType.emoji} ${eventType.label}`

  const handleCreate = async () => {
    if (selectedDates.size === 0) return
    setSubmitting(true)
    const sortedDates = Array.from(selectedDates).sort()
    const events = sortedDates.map(date => ({
      title,
      date,
      ...(allDay ? {} : { startTime, endTime }),
    }))

    try {
      const res = await fetch('/api/google-calendar/bulk-create', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ events }),
      })
      const data = await res.json()
      setResult({ created: data.created ?? 0, failed: data.failed ?? 0 })
      if ((data.created ?? 0) > 0) onCreated()
    } catch {
      setResult({ created: 0, failed: events.length })
    } finally {
      setSubmitting(false)
    }
  }

  // ── Calendar grid ─────────────────────────────────────────────
  const daysInMonth = getDaysInMonth(calYear, calMonth)
  const firstDay = getFirstDayOfWeek(calYear, calMonth)
  const today = new Date()
  const todayStr = toDateStr(today.getFullYear(), today.getMonth(), today.getDate())

  const prevMonth = () => {
    if (calMonth === 0) { setCalYear(y => y - 1); setCalMonth(11) }
    else setCalMonth(m => m - 1)
  }
  const nextMonth = () => {
    if (calMonth === 11) { setCalYear(y => y + 1); setCalMonth(0) }
    else setCalMonth(m => m + 1)
  }

  const monthName = new Date(calYear, calMonth).toLocaleString('default', { month: 'long' })
  const cells: (number | null)[] = [
    ...Array(firstDay).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ]
  // Pad to full weeks
  while (cells.length % 7 !== 0) cells.push(null)

  // ── Result screen ─────────────────────────────────────────────
  if (result) {
    return (
      <ModalShell onClose={onClose}>
        <div className="flex flex-col items-center gap-4 py-6 text-center">
          <div className="text-4xl">{result.failed === 0 ? '✅' : result.created > 0 ? '⚠️' : '❌'}</div>
          <p className="text-white font-semibold text-lg">
            {result.created} event{result.created !== 1 ? 's' : ''} created
            {result.failed > 0 ? `, ${result.failed} failed` : ''}
          </p>
          <button
            onClick={onClose}
            className="px-6 py-2 rounded-lg bg-accent text-black font-semibold text-sm"
          >
            Done
          </button>
        </div>
      </ModalShell>
    )
  }

  return (
    <ModalShell onClose={onClose}>
      {/* ── Step 1: Config ── */}
      {step === 'config' && (
        <div className="flex flex-col gap-4">
          <h2 className="text-white font-semibold text-sm uppercase tracking-widest opacity-60">Bulk Event Creator</h2>

          {/* Client */}
          <div>
            <label className="block text-[10px] text-white/40 uppercase tracking-widest mb-1">Client (optional)</label>
            <div className="flex flex-wrap gap-1.5">
              <button
                onClick={() => setSelectedClient(null)}
                className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                  !selectedClient ? 'bg-accent text-black' : 'bg-white/5 text-white/60 hover:bg-white/10'
                }`}
              >
                None
              </button>
              {clients.map(c => (
                <button
                  key={c.id}
                  onClick={() => setSelectedClient(c)}
                  className={`px-3 py-1 rounded-full text-xs font-medium transition-colors ${
                    selectedClient?.id === c.id ? 'bg-accent text-black' : 'bg-white/5 text-white/60 hover:bg-white/10'
                  }`}
                >
                  {c.clientName}
                </button>
              ))}
              {clients.length === 0 && (
                <span className="text-xs text-white/30 italic">No clients loaded</span>
              )}
            </div>
          </div>

          {/* Event type */}
          <div>
            <label className="block text-[10px] text-white/40 uppercase tracking-widest mb-1">Event Type</label>
            <div className="grid grid-cols-3 gap-1.5">
              {EVENT_TYPES.map(et => (
                <button
                  key={et.label}
                  onClick={() => setEventType(et)}
                  className={`px-2 py-1.5 rounded-lg text-xs font-medium transition-colors text-left ${
                    eventType.label === et.label ? 'bg-accent/20 text-accent border border-accent/30' : 'bg-white/5 text-white/60 hover:bg-white/10 border border-transparent'
                  }`}
                >
                  {et.emoji} {et.label}
                </button>
              ))}
            </div>
          </div>

          {/* Custom title */}
          {eventType.label === 'Custom' && (
            <div>
              <label className="block text-[10px] text-white/40 uppercase tracking-widest mb-1">Custom Title</label>
              <input
                type="text"
                value={customTitle}
                onChange={e => setCustomTitle(e.target.value)}
                placeholder="Event name…"
                className="w-full bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white placeholder-white/30 outline-none focus:border-accent/50"
              />
            </div>
          )}

          {/* Time */}
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-[10px] text-white/40 uppercase tracking-widest">Time</label>
              <label className="flex items-center gap-1.5 text-xs text-white/50 cursor-pointer">
                <input
                  type="checkbox"
                  checked={allDay}
                  onChange={e => setAllDay(e.target.checked)}
                  className="accent-accent"
                />
                All day
              </label>
            </div>
            {!allDay && (
              <div className="flex items-center gap-2">
                <input
                  type="time"
                  value={startTime}
                  onChange={e => setStartTime(e.target.value)}
                  className="flex-1 bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white outline-none focus:border-accent/50"
                />
                <span className="text-white/30 text-xs">→</span>
                <input
                  type="time"
                  value={endTime}
                  onChange={e => setEndTime(e.target.value)}
                  className="flex-1 bg-white/5 border border-white/10 rounded-lg px-3 py-2 text-sm text-white outline-none focus:border-accent/50"
                />
              </div>
            )}
          </div>

          {/* Title preview */}
          <div className="bg-white/5 rounded-lg px-3 py-2">
            <p className="text-[10px] text-white/30 uppercase tracking-widest mb-0.5">Event title preview</p>
            <p className="text-sm text-white font-medium">{title || <span className="text-white/30 italic">Enter a title…</span>}</p>
          </div>

          <button
            onClick={() => setStep('dates')}
            disabled={eventType.label === 'Custom' && !customTitle.trim()}
            className="w-full py-2.5 rounded-lg bg-accent text-black font-semibold text-sm disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Pick Dates →
          </button>
        </div>
      )}

      {/* ── Step 2: Date picker ── */}
      {step === 'dates' && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <button onClick={() => setStep('config')} className="text-white/40 hover:text-white text-xs">← Back</button>
            <h2 className="text-white font-semibold text-sm flex-1 text-center">Select Dates</h2>
            <span className="text-xs text-accent font-mono">{selectedDates.size} selected</span>
          </div>

          {/* Month nav */}
          <div className="flex items-center justify-between">
            <button onClick={prevMonth} className="p-1 text-white/40 hover:text-white">‹</button>
            <span className="text-sm text-white font-medium">{monthName} {calYear}</span>
            <button onClick={nextMonth} className="p-1 text-white/40 hover:text-white">›</button>
          </div>

          {/* Day headers */}
          <div className="grid grid-cols-7 gap-0.5 text-center">
            {['Su','Mo','Tu','We','Th','Fr','Sa'].map(d => (
              <div key={d} className="text-[9px] text-white/30 uppercase tracking-widest py-0.5">{d}</div>
            ))}
          </div>

          {/* Calendar grid */}
          <div className="grid grid-cols-7 gap-0.5">
            {cells.map((day, i) => {
              if (!day) return <div key={`e-${i}`} />
              const dateStr = toDateStr(calYear, calMonth, day)
              const selected = selectedDates.has(dateStr)
              const isToday  = dateStr === todayStr
              return (
                <button
                  key={dateStr}
                  onClick={() => toggleDate(dateStr)}
                  className={`aspect-square flex items-center justify-center rounded-lg text-sm font-medium transition-colors
                    ${selected
                      ? 'bg-accent text-black'
                      : isToday
                        ? 'border border-accent/40 text-accent hover:bg-accent/10'
                        : 'text-white/70 hover:bg-white/10'
                    }`}
                >
                  {day}
                </button>
              )
            })}
          </div>

          {/* Quick select helpers */}
          <div className="flex gap-1.5 flex-wrap">
            {['Clear', 'Weekdays this month', 'Weekends this month'].map(label => (
              <button
                key={label}
                onClick={() => {
                  if (label === 'Clear') {
                    setSelectedDates(new Set())
                  } else {
                    const isWeekend = label.startsWith('Weekend')
                    const next = new Set(selectedDates)
                    for (let d = 1; d <= daysInMonth; d++) {
                      const ds = toDateStr(calYear, calMonth, d)
                      const dow = new Date(calYear, calMonth, d).getDay()
                      const weekend = dow === 0 || dow === 6
                      if (isWeekend ? weekend : !weekend) next.add(ds)
                    }
                    setSelectedDates(next)
                  }
                }}
                className="px-2 py-1 rounded-full text-[10px] text-white/50 bg-white/5 hover:bg-white/10 transition-colors"
              >
                {label}
              </button>
            ))}
          </div>

          <button
            onClick={() => setStep('confirm')}
            disabled={selectedDates.size === 0}
            className="w-full py-2.5 rounded-lg bg-accent text-black font-semibold text-sm disabled:opacity-40 disabled:cursor-not-allowed"
          >
            Review {selectedDates.size} Event{selectedDates.size !== 1 ? 's' : ''} →
          </button>
        </div>
      )}

      {/* ── Step 3: Confirm ── */}
      {step === 'confirm' && (
        <div className="flex flex-col gap-3">
          <div className="flex items-center gap-2">
            <button onClick={() => setStep('dates')} className="text-white/40 hover:text-white text-xs">← Back</button>
            <h2 className="text-white font-semibold text-sm flex-1 text-center">Confirm</h2>
          </div>

          <div className="bg-white/5 rounded-lg p-3 space-y-1">
            <p className="text-white font-medium text-sm">{title}</p>
            <p className="text-white/40 text-xs">
              {allDay ? 'All day' : `${startTime} – ${endTime}`}
              {selectedClient && ` · ${selectedClient.clientName}`}
            </p>
          </div>

          <div className="max-h-40 overflow-y-auto space-y-0.5 pr-1">
            {Array.from(selectedDates).sort().map(ds => {
              const d = new Date(ds + 'T12:00:00')
              return (
                <div key={ds} className="flex items-center justify-between py-1 px-2 rounded bg-white/5">
                  <span className="text-xs text-white/70">
                    {d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
                  </span>
                  <button
                    onClick={() => setSelectedDates(prev => { const n = new Set(prev); n.delete(ds); return n })}
                    className="text-white/20 hover:text-red-400 text-xs"
                  >
                    ✕
                  </button>
                </div>
              )
            })}
          </div>

          <button
            onClick={handleCreate}
            disabled={submitting || selectedDates.size === 0}
            className="w-full py-2.5 rounded-lg bg-accent text-black font-semibold text-sm disabled:opacity-40"
          >
            {submitting ? 'Creating…' : `Create ${selectedDates.size} Event${selectedDates.size !== 1 ? 's' : ''}`}
          </button>
        </div>
      )}
    </ModalShell>
  )
}

function ModalShell({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center"
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
    >
      {/* Backdrop */}
      <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" />

      {/* Panel */}
      <div
        className="relative z-10 w-full max-w-sm mx-4 rounded-2xl border border-white/10 shadow-2xl overflow-hidden"
        style={{ background: 'var(--bg, #0d1210)' }}
      >
        {/* Close btn */}
        <button
          onClick={onClose}
          className="absolute top-3 right-3 text-white/30 hover:text-white/70 text-lg leading-none z-20"
        >
          ✕
        </button>

        <div className="p-5 overflow-y-auto max-h-[80vh]">
          {children}
        </div>
      </div>
    </div>
  )
}
