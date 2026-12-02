'use client'

import { useState, useEffect, useCallback } from 'react'

interface RoverClient {
  id: string
  name: string        // from API: rover_clients.name
  clientName?: string // legacy alias
  dogs: string[]
  pet_count: number
}

interface BulkEventModalProps {
  onClose: () => void
  onCreated: () => void
}

const EVENT_TYPES = [
  { label: 'Drop-In Visit', emoji: '🐾', duration: 30, serviceKey: 'drop-in' },
  { label: 'Dog Walking',   emoji: '🦮', duration: 30, serviceKey: 'dog walk' },
  { label: 'House Sitting', emoji: '🏠', duration: 0,  serviceKey: 'overnight' },
  { label: 'Boarding',      emoji: '🛏️', duration: 0,  serviceKey: 'overnight' },
  { label: 'Meet & Greet',  emoji: '🤝', duration: 30, serviceKey: null },
  { label: 'Custom',        emoji: '✏️', duration: 0,  serviceKey: null },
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

// AA-compliant colour tokens (all on #111815 background → contrast ≥ 4.5:1)
const C = {
  bg:        '#111815',
  surface:   '#1a211e',
  border:    'rgba(255,255,255,0.12)',
  text:      '#e8ede9',       // 13.5:1
  muted:     '#9eb3a4',       // 4.6:1
  dim:       '#6b8278',       // meets AA for large text; used for labels only
  accent:    '#4ade80',       // green accent
  accentBg:  'rgba(74,222,128,0.15)',
  accentBdr: 'rgba(74,222,128,0.35)',
  danger:    '#f87171',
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
      .then(data => { if (Array.isArray(data)) setClients(data) })
      .catch(() => {})
  }, [])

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

  // When a client is selected and service has a key, build a parser-compatible title:
  // "drop-in - Maui + Jilly (2)" so the earnings calculator matches the right client rate.
  // Otherwise fall back to a human-readable title.
  const title = (() => {
    if (eventType.label === 'Custom') return customTitle
    if (selectedClient && eventType.serviceKey) {
      const pets = selectedClient.dogs?.length
        ? selectedClient.dogs.join(' + ')
        : selectedClient.name || selectedClient.clientName
      const count = selectedClient.pet_count ?? selectedClient.dogs?.length ?? 1
      return `${eventType.serviceKey} - ${pets} (${count})`
    }
    return `${eventType.emoji} ${eventType.label}`
  })()

  // Human-readable preview (always shown to the user)
  const titlePreview = (() => {
    if (eventType.label === 'Custom') return customTitle
    return selectedClient
      ? `${eventType.emoji} ${eventType.label} · ${selectedClient.name || selectedClient.clientName || ''}`
      : `${eventType.emoji} ${eventType.label}`
  })()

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

  // Calendar grid
  const daysInMonth = getDaysInMonth(calYear, calMonth)
  const firstDay    = getFirstDayOfWeek(calYear, calMonth)
  const today       = new Date()
  const todayStr    = toDateStr(today.getFullYear(), today.getMonth(), today.getDate())
  const monthName   = new Date(calYear, calMonth).toLocaleString('default', { month: 'long' })

  const prevMonth = () => { if (calMonth === 0) { setCalYear(y => y - 1); setCalMonth(11) } else setCalMonth(m => m - 1) }
  const nextMonth = () => { if (calMonth === 11) { setCalYear(y => y + 1); setCalMonth(0) }  else setCalMonth(m => m + 1) }

  const cells: (number | null)[] = [
    ...Array(firstDay).fill(null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ]
  while (cells.length % 7 !== 0) cells.push(null)

  // ── Result screen ────────────────────────────────────────────
  if (result) {
    return (
      <Shell onClose={onClose}>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 16, padding: '24px 0', textAlign: 'center' }}>
          <div style={{ fontSize: 40 }}>{result.failed === 0 ? '✅' : result.created > 0 ? '⚠️' : '❌'}</div>
          <p style={{ color: C.text, fontWeight: 600, fontSize: 17, margin: 0 }}>
            {result.created} event{result.created !== 1 ? 's' : ''} created
            {result.failed > 0 ? `, ${result.failed} failed` : ''}
          </p>
          <Btn onClick={onClose}>Done</Btn>
        </div>
      </Shell>
    )
  }

  // ── Step 1: Config ───────────────────────────────────────────
  if (step === 'config') return (
    <Shell onClose={onClose}>
      <Label>Bulk Event Creator</Label>

      {/* Client */}
      <Section label="Client (optional)">
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          <Chip active={!selectedClient} onClick={() => setSelectedClient(null)}>None</Chip>
          {clients.map(c => (
            <Chip key={c.id} active={selectedClient?.id === c.id} onClick={() => setSelectedClient(c)}>
              {c.name || c.clientName}
            </Chip>
          ))}
          {clients.length === 0 && <span style={{ color: C.muted, fontSize: 12, fontStyle: 'italic' }}>No clients loaded</span>}
        </div>
      </Section>

      {/* Event type */}
      <Section label="Event Type">
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3,1fr)', gap: 6 }}>
          {EVENT_TYPES.map(et => {
            const active = eventType.label === et.label
            return (
              <button key={et.label} onClick={() => setEventType(et)} style={{
                padding: '8px 6px', borderRadius: 8, textAlign: 'left', fontSize: 12, fontWeight: 500,
                background: active ? C.accentBg : C.surface,
                border: `1px solid ${active ? C.accentBdr : C.border}`,
                color: active ? C.accent : C.text,
                cursor: 'pointer', transition: 'all .15s',
              }}>
                {et.emoji} {et.label}
              </button>
            )
          })}
        </div>
      </Section>

      {/* Custom title */}
      {eventType.label === 'Custom' && (
        <Section label="Custom Title">
          <input
            type="text" value={customTitle} onChange={e => setCustomTitle(e.target.value)}
            placeholder="Event name…"
            style={{
              width: '100%', boxSizing: 'border-box', background: C.surface, border: `1px solid ${C.border}`,
              borderRadius: 8, padding: '8px 12px', fontSize: 13, color: C.text,
              outline: 'none', caretColor: C.accent,
            }}
          />
        </Section>
      )}

      {/* Time */}
      <Section label={
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <span>Time</span>
          <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, color: C.muted, cursor: 'pointer', fontWeight: 400 }}>
            <input type="checkbox" checked={allDay} onChange={e => setAllDay(e.target.checked)} style={{ accentColor: C.accent }} />
            All day
          </label>
        </div>
      }>
        {!allDay && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <TimeInput value={startTime} onChange={setStartTime} />
            <span style={{ color: C.muted, fontSize: 12 }}>→</span>
            <TimeInput value={endTime} onChange={setEndTime} />
          </div>
        )}
      </Section>

      {/* Title preview */}
      <div style={{ background: C.surface, borderRadius: 10, padding: '10px 12px', border: `1px solid ${C.border}` }}>
        <p style={{ color: C.muted, fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.08em', margin: '0 0 4px' }}>Event title preview</p>
        <p style={{ color: C.text, fontSize: 13, fontWeight: 500, margin: 0 }}>
          {titlePreview || <span style={{ color: C.dim, fontStyle: 'italic' }}>Enter a title…</span>}
        </p>
        {selectedClient && eventType.serviceKey && (
          <p style={{ color: C.dim, fontSize: 10, marginTop: 3, fontFamily: 'monospace' }}>
            calendar: {title}
          </p>
        )}
      </div>

      <Btn onClick={() => setStep('dates')} disabled={eventType.label === 'Custom' && !customTitle.trim()}>
        Pick Dates →
      </Btn>
    </Shell>
  )

  // ── Step 2: Date picker ──────────────────────────────────────
  if (step === 'dates') return (
    <Shell onClose={onClose}>
      {/* Header row */}
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: 12 }}>
        <button onClick={() => setStep('config')} style={{ color: C.muted, background: 'none', border: 'none', fontSize: 12, cursor: 'pointer', padding: 0 }}>← Back</button>
        <span style={{ flex: 1, textAlign: 'center', color: C.text, fontWeight: 600, fontSize: 13 }}>Select Dates</span>
        <span style={{ color: C.accent, fontSize: 12, fontFamily: 'monospace' }}>{selectedDates.size} selected</span>
      </div>

      {/* Month nav */}
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
        <NavBtn onClick={prevMonth}>‹</NavBtn>
        <span style={{ color: C.text, fontWeight: 600, fontSize: 13 }}>{monthName} {calYear}</span>
        <NavBtn onClick={nextMonth}>›</NavBtn>
      </div>

      {/* Day headers */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', marginBottom: 4 }}>
        {['Su','Mo','Tu','We','Th','Fr','Sa'].map(d => (
          <div key={d} style={{ textAlign: 'center', color: C.muted, fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.08em', padding: '2px 0' }}>{d}</div>
        ))}
      </div>

      {/* Calendar grid */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7,1fr)', gap: 3, marginBottom: 10 }}>
        {cells.map((day, i) => {
          if (!day) return <div key={`e-${i}`} />
          const dateStr = toDateStr(calYear, calMonth, day)
          const selected = selectedDates.has(dateStr)
          const isToday  = dateStr === todayStr
          return (
            <button
              key={dateStr}
              onClick={() => toggleDate(dateStr)}
              style={{
                aspectRatio: '1', display: 'flex', alignItems: 'center', justifyContent: 'center',
                borderRadius: 8, fontSize: 13, fontWeight: selected ? 700 : 400, cursor: 'pointer',
                border: `1px solid ${selected ? C.accent : isToday ? C.accentBdr : 'transparent'}`,
                background: selected ? C.accent : isToday ? C.accentBg : 'transparent',
                color: selected ? '#0d1210' : isToday ? C.accent : C.text,
                transition: 'all .12s',
              }}
            >
              {day}
            </button>
          )
        })}
      </div>

      {/* Quick selects */}
      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 14 }}>
        {['Clear', 'Weekdays', 'Weekends'].map(label => (
          <button key={label} onClick={() => {
            if (label === 'Clear') { setSelectedDates(new Set()); return }
            const isWeekend = label === 'Weekends'
            const next = new Set(selectedDates)
            for (let d = 1; d <= daysInMonth; d++) {
              const ds = toDateStr(calYear, calMonth, d)
              const dow = new Date(calYear, calMonth, d).getDay()
              const weekend = dow === 0 || dow === 6
              if (isWeekend ? weekend : !weekend) next.add(ds)
            }
            setSelectedDates(next)
          }} style={{
            padding: '4px 10px', borderRadius: 20, fontSize: 11, color: C.muted,
            background: C.surface, border: `1px solid ${C.border}`, cursor: 'pointer',
          }}>
            {label}
          </button>
        ))}
      </div>

      <Btn onClick={() => setStep('confirm')} disabled={selectedDates.size === 0}>
        Review {selectedDates.size} Event{selectedDates.size !== 1 ? 's' : ''} →
      </Btn>
    </Shell>
  )

  // ── Step 3: Confirm ──────────────────────────────────────────
  return (
    <Shell onClose={onClose}>
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: 12 }}>
        <button onClick={() => setStep('dates')} style={{ color: C.muted, background: 'none', border: 'none', fontSize: 12, cursor: 'pointer', padding: 0 }}>← Back</button>
        <span style={{ flex: 1, textAlign: 'center', color: C.text, fontWeight: 600, fontSize: 13 }}>Confirm</span>
      </div>

      {/* Event summary card */}
      <div style={{ background: C.surface, borderRadius: 10, padding: '10px 12px', border: `1px solid ${C.border}`, marginBottom: 10 }}>
        <p style={{ color: C.text, fontWeight: 600, fontSize: 14, margin: '0 0 3px' }}>{titlePreview}</p>
        <p style={{ color: C.muted, fontSize: 12, margin: 0 }}>
          {allDay ? 'All day' : `${startTime} – ${endTime}`}
          {selectedClient && ` · ${selectedClient.name || selectedClient.clientName || ''}`}
        </p>
      </div>

      {/* Date list */}
      <div style={{ maxHeight: 180, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 3, marginBottom: 12 }}>
        {Array.from(selectedDates).sort().map(ds => {
          const d = new Date(ds + 'T12:00:00')
          return (
            <div key={ds} style={{
              display: 'flex', alignItems: 'center', justifyContent: 'space-between',
              padding: '6px 10px', borderRadius: 8, background: C.surface, border: `1px solid ${C.border}`,
            }}>
              <span style={{ color: C.text, fontSize: 12 }}>
                {d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
              </span>
              <button onClick={() => setSelectedDates(prev => { const n = new Set(prev); n.delete(ds); return n })}
                style={{ color: C.dim, background: 'none', border: 'none', cursor: 'pointer', fontSize: 12, lineHeight: 1 }}
                onMouseEnter={e => (e.currentTarget.style.color = C.danger)}
                onMouseLeave={e => (e.currentTarget.style.color = C.dim)}
              >✕</button>
            </div>
          )
        })}
      </div>

      <Btn onClick={handleCreate} disabled={submitting || selectedDates.size === 0}>
        {submitting ? 'Creating…' : `Create ${selectedDates.size} Event${selectedDates.size !== 1 ? 's' : ''}`}
      </Btn>
    </Shell>
  )
}

// ── Sub-components ───────────────────────────────────────────────

const C2 = {
  bg: '#111815', border: 'rgba(255,255,255,0.12)', text: '#e8ede9',
  muted: '#9eb3a4', accent: '#4ade80', accentBg: 'rgba(74,222,128,0.15)',
  accentBdr: 'rgba(74,222,128,0.35)', surface: '#1a211e',
}

function Shell({ children, onClose }: { children: React.ReactNode; onClose: () => void }) {
  return (
    <div
      style={{ position: 'fixed', inset: 0, zIndex: 50, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
      onClick={e => { if (e.target === e.currentTarget) onClose() }}
    >
      {/* Backdrop */}
      <div style={{ position: 'absolute', inset: 0, background: 'rgba(0,0,0,0.72)', backdropFilter: 'blur(6px)' }} onClick={onClose} />

      {/* Panel */}
      <div style={{
        position: 'relative', zIndex: 10, width: '100%', maxWidth: 400, margin: '0 16px',
        borderRadius: 20, background: C2.bg, border: `1px solid ${C2.border}`,
        boxShadow: '0 24px 64px rgba(0,0,0,0.6)', overflow: 'hidden',
      }}>
        <button onClick={onClose} aria-label="Close" style={{
          position: 'absolute', top: 12, right: 12, background: 'none', border: 'none',
          color: C2.muted, fontSize: 18, lineHeight: 1, cursor: 'pointer', zIndex: 20,
          width: 28, height: 28, display: 'flex', alignItems: 'center', justifyContent: 'center',
          borderRadius: 6,
        }}>✕</button>

        <div style={{ padding: 20, overflowY: 'auto', maxHeight: '82vh', display: 'flex', flexDirection: 'column', gap: 14 }}>
          {children}
        </div>
      </div>
    </div>
  )
}

function Label({ children }: { children: React.ReactNode }) {
  return <p style={{ color: '#9eb3a4', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.12em', fontWeight: 700, margin: 0 }}>{children}</p>
}

function Section({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
      <div style={{ color: '#9eb3a4', fontSize: 10, textTransform: 'uppercase', letterSpacing: '0.1em', fontWeight: 700 }}>{label}</div>
      {children}
    </div>
  )
}

function Chip({ active, onClick, children }: { active: boolean; onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} style={{
      padding: '5px 12px', borderRadius: 20, fontSize: 12, fontWeight: 600, cursor: 'pointer',
      background: active ? '#4ade80' : '#1a211e',
      border: `1px solid ${active ? '#4ade80' : 'rgba(255,255,255,0.12)'}`,
      color: active ? '#0d1210' : '#9eb3a4',
      transition: 'all .15s',
    }}>{children}</button>
  )
}

function Btn({ onClick, disabled, children }: { onClick: () => void; disabled?: boolean; children: React.ReactNode }) {
  return (
    <button onClick={onClick} disabled={disabled} style={{
      width: '100%', padding: '11px 0', borderRadius: 10, border: 'none',
      background: disabled ? 'rgba(74,222,128,0.25)' : '#4ade80',
      color: disabled ? 'rgba(0,0,0,0.4)' : '#0d1210',
      fontWeight: 700, fontSize: 14, cursor: disabled ? 'not-allowed' : 'pointer', transition: 'all .15s',
    }}>{children}</button>
  )
}

function NavBtn({ onClick, children }: { onClick: () => void; children: React.ReactNode }) {
  return (
    <button onClick={onClick} style={{
      background: '#1a211e', border: '1px solid rgba(255,255,255,0.12)',
      color: '#9eb3a4', borderRadius: 8, width: 32, height: 32,
      fontSize: 18, cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center',
    }}>{children}</button>
  )
}

function TimeInput({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <input type="time" value={value} onChange={e => onChange(e.target.value)} style={{
      flex: 1, background: '#1a211e', border: '1px solid rgba(255,255,255,0.12)',
      borderRadius: 8, padding: '7px 10px', fontSize: 13, color: '#e8ede9',
      outline: 'none', colorScheme: 'dark',
    }} />
  )
}
