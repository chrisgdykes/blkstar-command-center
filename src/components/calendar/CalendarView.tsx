'use client'

import { useState, useEffect, useRef } from 'react'
import type { CalendarEvent, WeatherData } from '@/types'
import { lifeAreaColors } from '@/config/theme'

interface CalendarViewProps {
  onBack: () => void
}

type CalMode = 'month' | 'week' | 'agenda'

// ── Helpers ───────────────────────────────────────────────────────────────────

function isoDate(date: Date): string {
  const p = (n: number) => String(n).padStart(2, '0')
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())}`
}

function getWeekDates(anchor: Date): Date[] {
  const start = new Date(anchor)
  start.setDate(start.getDate() - start.getDay())
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(start)
    d.setDate(start.getDate() + i)
    return d
  })
}

function getMonthDates(anchor: Date): Date[] {
  const year = anchor.getFullYear()
  const month = anchor.getMonth()
  const firstDay = new Date(year, month, 1)
  const lastDay = new Date(year, month + 1, 0)
  const startPad = firstDay.getDay()
  const endPad = 6 - lastDay.getDay()
  const dates: Date[] = []
  for (let i = -startPad; i <= lastDay.getDate() - 1 + endPad; i++) {
    dates.push(new Date(year, month, 1 + i))
  }
  return dates
}

function formatTime(iso: string): string {
  if (!iso || !iso.includes('T')) return 'All day'
  return new Date(iso).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', hour12: true })
}

function formatHour(h: number): string {
  if (h === 0) return '12 AM'
  if (h < 12) return `${h} AM`
  if (h === 12) return '12 PM'
  return `${h - 12} PM`
}

function eventsForDate(events: (CalendarEvent & { calendar_color?: string })[], date: Date) {
  const ds = isoDate(date)
  return events
    .filter(e => e.start_at.split('T')[0] === ds)
    .sort((a, b) => new Date(a.start_at).getTime() - new Date(b.start_at).getTime())
}

function eventColor(ev: CalendarEvent & { calendar_color?: string }): string {
  return ev.calendar_color ?? (lifeAreaColors[ev.life_area] as string) ?? 'var(--accent)'
}

const mockWeather: WeatherData = {
  temp: 42, feels_like: 37, description: 'Partly Cloudy', icon: '⛅',
  wind_speed: 10, humidity: 65, uv_index: 1,
  forecast: [
    { day: 'Sun', icon: '🌧', high: 44, low: 36 },
    { day: 'Mon', icon: '☀️', high: 50, low: 38 },
    { day: 'Tue', icon: '🌤', high: 53, low: 40 },
    { day: 'Wed', icon: '⛅', high: 49, low: 37 },
    { day: 'Thu', icon: '🌧', high: 45, low: 35 },
  ],
}

// ── Weather Strip ─────────────────────────────────────────────────────────────

function WeatherStrip({ weather, live }: { weather: WeatherData; live: boolean }) {
  return (
    <div className="flex items-center gap-6 px-5 py-2.5 bg-surface border-b border-border shrink-0">
      <div className="flex items-center gap-3">
        <span className="text-2xl">{weather.icon}</span>
        <div>
          <div className="text-lg font-bold text-text tabular-nums leading-none">{weather.temp}°F</div>
          <div className="text-[11px] text-text-muted leading-tight">
            Feels {weather.feels_like}° · {weather.description}
            {!live && <span className="ml-1 opacity-40">(demo)</span>}
          </div>
        </div>
      </div>
      <div className="w-px h-7 bg-border" />
      <div className="flex gap-4 text-xs text-text-muted">
        <span>💨 {weather.wind_speed} mph</span>
        <span>💧 {weather.humidity}%</span>
        <span>☀️ UV {weather.uv_index}</span>
      </div>
      <div className="w-px h-7 bg-border" />
      <div className="flex gap-4">
        {weather.forecast.map(day => (
          <div key={day.day} className="text-center">
            <div className="text-[10px] text-text-muted font-medium">{day.day}</div>
            <div className="text-sm my-0.5">{day.icon}</div>
            <div className="text-[10px] text-text tabular-nums">{day.high}° <span className="text-text-muted">{day.low}°</span></div>
          </div>
        ))}
      </div>
    </div>
  )
}

// ── Month View ────────────────────────────────────────────────────────────────

function MonthView({
  anchor, events, selectedDate, onSelectDate,
}: {
  anchor: Date
  events: (CalendarEvent & { calendar_color?: string })[]
  selectedDate: Date
  onSelectDate: (d: Date) => void
}) {
  const todayStr = isoDate(new Date())
  const days = getMonthDates(anchor)
  const currentMonth = anchor.getMonth()
  const DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']
  const weeks = days.length / 7

  return (
    <div className="flex flex-col h-full">
      <div className="grid grid-cols-7 border-b border-border shrink-0">
        {DOW.map(d => (
          <div key={d} className="py-2 text-center text-[10px] font-bold tracking-widest text-text-muted uppercase">{d}</div>
        ))}
      </div>
      <div className="grid grid-cols-7 flex-1" style={{ gridTemplateRows: `repeat(${weeks}, 1fr)` }}>
        {days.map((date, i) => {
          const ds = isoDate(date)
          const isToday = ds === todayStr
          const isSelected = ds === isoDate(selectedDate)
          const inMonth = date.getMonth() === currentMonth
          const dayEvents = eventsForDate(events, date)
          return (
            <div
              key={i}
              onClick={() => onSelectDate(date)}
              className={`border-r border-b border-border p-1 cursor-pointer transition-colors overflow-hidden ${
                isSelected ? 'bg-surface' : isToday ? 'bg-accent/5' : inMonth ? 'hover:bg-surface/50' : 'opacity-35 hover:opacity-60'
              }`}
            >
              <div className={`text-xs font-bold w-6 h-6 flex items-center justify-center rounded-full mb-0.5 ${
                isToday ? 'bg-accent text-black' : isSelected ? 'bg-border text-text' : 'text-text-muted'
              }`}>
                {date.getDate()}
              </div>
              <div className="space-y-0.5">
                {dayEvents.slice(0, 3).map((ev, j) => {
                  const color = eventColor(ev)
                  return (
                    <div
                      key={j}
                      className="text-[9px] leading-tight px-1 py-0.5 rounded truncate font-medium"
                      style={{ backgroundColor: color + '25', color, borderLeft: `2px solid ${color}` }}
                      title={`${ev.title} · ${formatTime(ev.start_at)}`}
                    >
                      {ev.title}
                    </div>
                  )
                })}
                {dayEvents.length > 3 && (
                  <div className="text-[9px] text-text-muted pl-1">+{dayEvents.length - 3} more</div>
                )}
              </div>
            </div>
          )
        })}
      </div>
    </div>
  )
}

// ── Week View (time-slotted) ──────────────────────────────────────────────────

const HOUR_HEIGHT = 56   // px per hour
const START_HOUR  = 5   // 5 AM
const TOTAL_HOURS = 24  // show all 24, starting from START_HOUR

function timeToMinutes(iso: string): number {
  if (!iso || !iso.includes('T')) return 0
  const d = new Date(iso)
  return d.getHours() * 60 + d.getMinutes()
}

function minutesToPx(minutes: number): number {
  const offsetFromStart = minutes - START_HOUR * 60
  return Math.max(0, (offsetFromStart / 60) * HOUR_HEIGHT)
}

function durationPx(startIso: string, endIso: string): number {
  if (!startIso.includes('T') || !endIso.includes('T')) return HOUR_HEIGHT
  const mins = (new Date(endIso).getTime() - new Date(startIso).getTime()) / 60000
  return Math.max(HOUR_HEIGHT / 4, (Math.max(15, mins) / 60) * HOUR_HEIGHT)
}

function WeekView({
  anchor, events,
}: {
  anchor: Date
  events: (CalendarEvent & { calendar_color?: string })[]
  selectedDate: Date
  onSelectDate: (d: Date) => void
}) {
  const todayStr = isoDate(new Date())
  const weekDates = getWeekDates(anchor)
  const scrollRef = useRef<HTMLDivElement>(null)

  // Scroll to current time (or 5 AM) on mount
  useEffect(() => {
    if (!scrollRef.current) return
    const now = new Date()
    const mins = now.getHours() * 60 + now.getMinutes()
    // Scroll so current time is 25% from top (a bit above center)
    const px = minutesToPx(mins) - scrollRef.current.clientHeight * 0.25
    scrollRef.current.scrollTop = Math.max(0, px)
  }, [])

  // Current time indicator
  const [nowLine, setNowLine] = useState(() => {
    const now = new Date()
    return minutesToPx(now.getHours() * 60 + now.getMinutes())
  })
  useEffect(() => {
    const tick = () => {
      const now = new Date()
      setNowLine(minutesToPx(now.getHours() * 60 + now.getMinutes()))
    }
    const id = setInterval(tick, 60000)
    return () => clearInterval(id)
  }, [])

  const totalHeight = TOTAL_HOURS * HOUR_HEIGHT

  // Build hours array starting from START_HOUR, wrapping at 24
  const hours = Array.from({ length: TOTAL_HOURS }, (_, i) => (START_HOUR + i) % 24)

  // Drag state
  const [dragging, setDragging] = useState<string | null>(null)
  const [dragOffsetY, setDragOffsetY] = useState(0)
  const [dragPositions, setDragPositions] = useState<Record<string, { top: number; dayIdx: number }>>({})

  function onDragStart(e: React.DragEvent, eventId: string, currentTop: number) {
    setDragging(eventId)
    setDragOffsetY(e.clientY)
    e.dataTransfer.effectAllowed = 'move'
  }

  function onDragOver(e: React.DragEvent, dayIdx: number) {
    e.preventDefault()
    if (!dragging) return
    const col = (e.currentTarget as HTMLElement)
    const rect = col.getBoundingClientRect()
    const y = e.clientY - rect.top
    const snappedTop = Math.round(y / (HOUR_HEIGHT / 4)) * (HOUR_HEIGHT / 4)
    setDragPositions(prev => ({ ...prev, [dragging]: { top: snappedTop, dayIdx } }))
  }

  function onDrop(e: React.DragEvent) {
    e.preventDefault()
    setDragging(null)
  }

  return (
    <div className="flex flex-col h-full overflow-hidden">
      {/* Day headers */}
      <div className="flex border-b border-border shrink-0" style={{ paddingLeft: 52 }}>
        {weekDates.map((date, i) => {
          const isToday = isoDate(date) === todayStr
          return (
            <div key={i} className="flex-1 py-2 text-center">
              <div className="text-[10px] font-semibold tracking-widest text-text-muted uppercase mb-1">
                {date.toLocaleDateString('en-US', { weekday: 'short' })}
              </div>
              <div className={`text-sm font-bold mx-auto w-7 h-7 flex items-center justify-center rounded-full transition-colors ${
                isToday ? 'bg-green-500 text-black' : 'text-text'
              }`}>
                {date.getDate()}
              </div>
            </div>
          )
        })}
      </div>

      {/* Scrollable time grid */}
      <div ref={scrollRef} className="flex-1 overflow-y-auto relative">
        <div className="flex" style={{ height: totalHeight }}>

          {/* Time gutter */}
          <div className="shrink-0 w-[52px] relative select-none" style={{ height: totalHeight }}>
            {hours.map((h, i) => (
              <div
                key={h}
                className="absolute right-2 text-[10px] text-text-muted tabular-nums leading-none"
                style={{ top: i * HOUR_HEIGHT - 6, width: 44, textAlign: 'right' }}
              >
                {i === 0 ? '' : formatHour(h)}
              </div>
            ))}
          </div>

          {/* Day columns */}
          {weekDates.map((date, dayIdx) => {
            const isToday = isoDate(date) === todayStr
            const dayEvents = eventsForDate(events, date).filter(e => !e.all_day && e.start_at.includes('T'))
            const allDayEvs = eventsForDate(events, date).filter(e => e.all_day || !e.start_at.includes('T'))

            return (
              <div
                key={dayIdx}
                className={`flex-1 relative border-l border-border ${isToday ? 'bg-green-500/[0.03]' : ''}`}
                style={{ height: totalHeight }}
                onDragOver={(e) => onDragOver(e, dayIdx)}
                onDrop={onDrop}
              >
                {/* Hour grid lines */}
                {hours.map((_, i) => (
                  <div
                    key={i}
                    className="absolute left-0 right-0 border-t border-border/40"
                    style={{ top: i * HOUR_HEIGHT }}
                  />
                ))}
                {/* Half-hour lines */}
                {hours.map((_, i) => (
                  <div
                    key={`h${i}`}
                    className="absolute left-0 right-0 border-t border-border/20"
                    style={{ top: i * HOUR_HEIGHT + HOUR_HEIGHT / 2 }}
                  />
                ))}

                {/* All-day events at top */}
                {allDayEvs.length > 0 && (
                  <div className="absolute top-1 left-0.5 right-0.5 z-10 space-y-0.5">
                    {allDayEvs.map((ev, j) => {
                      const color = eventColor(ev)
                      return (
                        <div key={j} className="rounded px-1 py-0.5 text-[9px] font-semibold truncate"
                          style={{ backgroundColor: color + '30', color, borderLeft: `2px solid ${color}` }}>
                          {ev.title}
                        </div>
                      )
                    })}
                  </div>
                )}

                {/* Timed events */}
                {dayEvents.map((ev, j) => {
                  const color = eventColor(ev)
                  const dragPos = dragging === ev.id ? dragPositions[ev.id] : null
                  const top = dragPos ? dragPos.top : minutesToPx(timeToMinutes(ev.start_at))
                  const height = durationPx(ev.start_at, ev.end_at)

                  return (
                    <div
                      key={j}
                      draggable
                      onDragStart={(e) => onDragStart(e, ev.id, top)}
                      className="absolute left-0.5 right-0.5 rounded px-1.5 py-1 cursor-grab active:cursor-grabbing overflow-hidden select-none group transition-shadow hover:shadow-lg hover:z-20"
                      style={{
                        top,
                        height: Math.max(height, 20),
                        backgroundColor: color + '28',
                        borderLeft: `3px solid ${color}`,
                        zIndex: dragging === ev.id ? 30 : 10,
                      }}
                      title={`${ev.title} · ${formatTime(ev.start_at)} – ${formatTime(ev.end_at)}`}
                    >
                      <div className="text-[10px] font-semibold leading-tight truncate" style={{ color }}>
                        {ev.title}
                      </div>
                      {height >= 32 && (
                        <div className="text-[9px] opacity-70 font-normal leading-tight" style={{ color }}>
                          {formatTime(ev.start_at)}
                          {height >= 44 && ` – ${formatTime(ev.end_at)}`}
                        </div>
                      )}
                    </div>
                  )
                })}

                {/* Current time indicator (today only) */}
                {isToday && (
                  <div
                    className="absolute left-0 right-0 z-20 pointer-events-none"
                    style={{ top: nowLine }}
                  >
                    <div className="relative flex items-center">
                      <div className="w-2 h-2 rounded-full bg-green-500 -ml-1 shrink-0" />
                      <div className="flex-1 h-px bg-green-500" />
                    </div>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>
    </div>
  )
}

// ── Agenda View ───────────────────────────────────────────────────────────────

function AgendaView({ anchor, events }: { anchor: Date; events: (CalendarEvent & { calendar_color?: string })[] }) {
  const todayStr = isoDate(new Date())
  const days = Array.from({ length: 60 }, (_, i) => {
    const d = new Date(anchor)
    d.setDate(d.getDate() + i)
    return d
  })

  return (
    <div className="flex-1 overflow-y-auto">
      {days.map((date) => {
        const ds = isoDate(date)
        const dayEvents = eventsForDate(events, date)
        const isToday = ds === todayStr
        if (dayEvents.length === 0) return null
        return (
          <div key={ds} className="border-b border-border">
            <div className={`px-5 py-2 flex items-center gap-2 ${isToday ? 'text-accent' : 'text-text-muted'}`}>
              <span className="text-[10px] font-bold tracking-widest uppercase">
                {date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })}
              </span>
              {isToday && <span className="text-[9px] bg-accent text-black px-1.5 py-0.5 rounded-full font-bold">TODAY</span>}
            </div>
            {dayEvents.map((ev, j) => {
              const color = eventColor(ev)
              return (
                <div key={j} className="px-5 py-3 flex items-start gap-3 hover:bg-surface transition-colors"
                  style={{ borderLeft: `3px solid ${color}` }}>
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-text leading-tight">{ev.title}</p>
                    {ev.location && <p className="text-[11px] text-text-muted mt-0.5 truncate">📍 {ev.location}</p>}
                  </div>
                  <div className="text-[11px] text-text-muted tabular-nums shrink-0 text-right">
                    {ev.all_day ? 'All day' : formatTime(ev.start_at)}
                    {!ev.all_day && <div className="text-[10px] opacity-60">{formatTime(ev.end_at)}</div>}
                  </div>
                </div>
              )
            })}
          </div>
        )
      })}
    </div>
  )
}

// ── Main View ─────────────────────────────────────────────────────────────────

export default function CalendarView({ onBack }: CalendarViewProps) {
  const [mode, setMode] = useState<CalMode>('month')
  const [anchor, setAnchor] = useState(new Date())
  const [selectedDate, setSelectedDate] = useState(new Date())
  const [events, setEvents] = useState<(CalendarEvent & { calendar_color?: string })[]>([])
  const [loading, setLoading] = useState(true)
  const [weather, setWeather] = useState<WeatherData>(mockWeather)
  const [weatherLive, setWeatherLive] = useState(false)

  useEffect(() => {
    setLoading(true)
    fetch(`/api/google-calendar?bust=${Date.now()}`)
      .then(r => r.ok ? r.json() : null)
      .then(data => { if (data?.events) setEvents(data.events) })
      .catch(() => {})
      .finally(() => setLoading(false))

    fetch('/api/weather')
      .then(r => r.ok ? r.json() : null)
      .then(data => { if (data) { setWeather(data); setWeatherLive(true) } })
      .catch(() => {})
  }, [])

  function prev() {
    const d = new Date(anchor)
    if (mode === 'month') d.setMonth(d.getMonth() - 1)
    else if (mode === 'week') d.setDate(d.getDate() - 7)
    else d.setDate(d.getDate() - 30)
    setAnchor(d)
  }

  function next() {
    const d = new Date(anchor)
    if (mode === 'month') d.setMonth(d.getMonth() + 1)
    else if (mode === 'week') d.setDate(d.getDate() + 7)
    else d.setDate(d.getDate() + 30)
    setAnchor(d)
  }

  function goToday() {
    const today = new Date()
    setAnchor(today)
    setSelectedDate(today)
  }

  let navLabel = ''
  if (mode === 'month') {
    navLabel = anchor.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  } else if (mode === 'week') {
    const wd = getWeekDates(anchor)
    const a = wd[0].toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
    const b = wd[6].toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
    navLabel = `${a} – ${b}`
  } else {
    navLabel = anchor.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  }

  const MODES: { key: CalMode; label: string }[] = [
    { key: 'month', label: 'Month' },
    { key: 'week', label: 'Week' },
    { key: 'agenda', label: 'Agenda' },
  ]

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <WeatherStrip weather={weather} live={weatherLive} />

      {/* Nav bar */}
      <div className="flex items-center justify-between px-5 py-2 border-b border-border shrink-0 bg-bg">
        <div className="flex items-center gap-2">
          <button onClick={prev}
            className="w-7 h-7 rounded-lg border border-border flex items-center justify-center text-text-muted hover:text-text hover:border-text-muted transition-colors text-base">‹</button>
          <button onClick={next}
            className="w-7 h-7 rounded-lg border border-border flex items-center justify-center text-text-muted hover:text-text hover:border-text-muted transition-colors text-base">›</button>
          <span className="text-sm font-semibold text-text ml-1 min-w-[180px]">{navLabel}</span>
          {loading && <span className="text-[11px] text-text-muted">Loading…</span>}
        </div>

        {/* Mode tabs */}
        <div className="flex items-center gap-1 bg-surface rounded-lg p-1 border border-border">
          {MODES.map(m => (
            <button key={m.key} onClick={() => setMode(m.key)}
              className={`px-3 py-1 rounded-md text-xs font-semibold transition-colors ${
                mode === m.key ? 'bg-accent text-black' : 'text-text-muted hover:text-text'
              }`}>
              {m.label}
            </button>
          ))}
        </div>

        <button onClick={goToday}
          className="px-3 py-1.5 rounded-lg border border-border text-xs font-medium text-text-muted hover:border-accent hover:text-accent transition-colors">
          Today
        </button>
      </div>

      {/* Content */}
      <div className="flex flex-col flex-1 overflow-hidden">
        {mode === 'month' && (
          <MonthView anchor={anchor} events={events} selectedDate={selectedDate} onSelectDate={setSelectedDate} />
        )}
        {mode === 'week' && (
          <WeekView
            anchor={anchor} events={events} selectedDate={selectedDate}
            onSelectDate={(d) => {
              setSelectedDate(d)
              const inWeek = getWeekDates(anchor).some(wd => isoDate(wd) === isoDate(d))
              if (!inWeek) setAnchor(d)
            }}
          />
        )}
        {mode === 'agenda' && <AgendaView anchor={anchor} events={events} />}
      </div>
    </div>
  )
}
