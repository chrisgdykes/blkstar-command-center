'use client'

import { useState, useEffect, useRef } from 'react'
import type { DashboardView, WeatherData, Meal, NewsItem } from '@/types'
import type { KitchenDayResponse } from '@/types/kitchen'

interface RightColumnProps {
  onNavigate: (view: DashboardView, date?: Date) => void
}

// Mock data — will be replaced with live API calls
const mockWeather: WeatherData = {
  temp: 52,
  feels_like: 48,
  description: 'Partly Cloudy',
  icon: '⛅',
  wind_speed: 8,
  humidity: 65,
  uv_index: 3,
  forecast: [
    { day: 'Mon', icon: '☀️', high: 58, low: 42 },
    { day: 'Tue', icon: '🌧️', high: 50, low: 38 },
    { day: 'Wed', icon: '⛅', high: 55, low: 40 },
    { day: 'Thu', icon: '☀️', high: 62, low: 45 },
    { day: 'Fri', icon: '🌤️', high: 60, low: 43 },
  ],
}


const mockNews: NewsItem[] = [
  { tag: 'TECH', headline: 'AI Infrastructure Spending Hits Record High' },
  { tag: 'MARKET', headline: 'S&P 500 Reaches New All-Time High' },
  { tag: 'DESIGN', headline: 'Figma Announces New AI Design Features' },
]

const mockShopping = [
  { item: 'Chicken breast (3 lb)', checked: false },
  { item: 'Broccoli', checked: true },
  { item: 'Brown rice', checked: false },
  { item: 'Olive oil', checked: false },
]

// Photo placeholders — swap src values for real food photos
// Place photos in /public/meals/ and reference as '/meals/breakfast.jpg' etc.
const MEAL_PHOTOS: Record<string, string> = {
  breakfast: '/meals/breakfast.jpg',
  lunch:     '/meals/lunch.jpg',
  dinner:    '/meals/dinner.jpg',
  snack:     '/meals/snack.jpg',
}

const MEAL_FALLBACK_COLORS: Record<string, string> = {
  breakfast: '#7ED957',
  lunch:     '#A78BFA',
  dinner:    '#F59E0B',
  snack:     '#60A5FA',
}

function MenuSlider({ meals, onNavigate }: { meals: Meal[]; onNavigate: () => void }) {
  const [activeIdx, setActiveIdx] = useState(0)
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null)

  const resetInterval = () => {
    if (intervalRef.current) clearInterval(intervalRef.current)
    intervalRef.current = setInterval(() => {
      setActiveIdx((i) => (i + 1) % meals.length)
    }, 4000)
  }

  useEffect(() => {
    if (meals.length === 0) return
    // Start on the active meal
    const idx = meals.findIndex((m) => m.active)
    if (idx >= 0) setActiveIdx(idx)
    resetInterval()
    return () => { if (intervalRef.current) clearInterval(intervalRef.current) }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [meals])

  if (meals.length === 0) {
    return <div className="text-xs text-text-muted py-2">Nothing planned today</div>
  }

  const meal = meals[activeIdx]
  const photoSrc = MEAL_PHOTOS[meal.type] ?? null
  const color = MEAL_FALLBACK_COLORS[meal.type] ?? '#A78BFA'

  return (
    <div className="relative overflow-hidden rounded-lg" style={{ height: 140 }}>
      {/* Photo or colored background */}
      {photoSrc ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={photoSrc}
          alt={meal.name}
          className="absolute inset-0 w-full h-full object-cover"
          onError={(e) => { (e.currentTarget as HTMLImageElement).style.display = 'none' }}
        />
      ) : (
        <div
          className="absolute inset-0"
          style={{ background: `linear-gradient(135deg, ${color}33 0%, ${color}11 100%)` }}
        />
      )}

      {/* Dark gradient overlay */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />

      {/* Pill label top-left */}
      <div className="absolute top-2 left-2">
        <span
          className="text-[8px] font-black uppercase tracking-widest px-2 py-0.5 rounded-full"
          style={{ background: meal.active ? '#7ED957' : 'rgba(255,255,255,0.15)', color: '#fff' }}
        >
          {meal.type}
        </span>
      </div>

      {/* Dot indicators top-right */}
      <div className="absolute top-2 right-2 flex gap-1">
        {meals.map((_, i) => (
          <button
            key={i}
            onClick={(e) => { e.stopPropagation(); setActiveIdx(i); resetInterval() }}
            className="rounded-full transition-all"
            style={{
              width: i === activeIdx ? 16 : 5,
              height: 5,
              background: i === activeIdx ? '#7ED957' : 'rgba(255,255,255,0.4)',
            }}
          />
        ))}
      </div>

      {/* Emoji + name bottom */}
      <div className="absolute bottom-2 left-3 right-3">
        <div className="text-2xl mb-0.5">{meal.emoji}</div>
        <div className="text-xs font-bold text-white truncate">{meal.name}</div>
        <div className="text-[10px] text-white/60">{meal.time}</div>
      </div>

      {/* Click anywhere → nutrition view */}
      <button
        className="absolute inset-0 w-full h-full"
        onClick={onNavigate}
        aria-label="Open nutrition view"
      />
    </div>
  )
}

export default function RightColumn({ onNavigate }: RightColumnProps) {
  const [weather, setWeather] = useState<WeatherData>(mockWeather)
  const [weatherLive, setWeatherLive] = useState(false)
  const [meals, setMeals] = useState<Meal[] | null>(null)

  // Today's Menu from Kitchen OS (Supabase)
  useEffect(() => {
    const d = new Date()
    const p = (n: number) => String(n).padStart(2, '0')
    const today = `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
    fetch(`/api/kitchen/day?date=${today}`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data: KitchenDayResponse | null) => {
        if (!data) return
        const nowMin = d.getHours() * 60 + d.getMinutes()
        const list = data.meals.filter((m) => m.recipe).map((m) => {
          const [h, mi] = (m.meal_time || '12:00').split(':').map(Number)
          return { min: h * 60 + mi, meal: {
            type: m.slot as Meal['type'], name: m.recipe!.name, emoji: m.recipe!.emoji || '🍴',
            time: `${((h + 11) % 12) + 1}:${p(mi)} ${h >= 12 ? 'PM' : 'AM'}`, active: false } }
        })
        const nextIdx = list.findIndex((x) => x.min >= nowMin)
        if (nextIdx >= 0) list[nextIdx].meal.active = true
        setMeals(list.map((x) => x.meal))
      })
      .catch(() => setMeals([]))
  }, [])

  // Fetch real weather on mount
  useEffect(() => {
    fetch('/api/weather')
      .then((r) => r.ok ? r.json() : null)
      .then((data) => {
        if (data) {
          setWeather(data)
          setWeatherLive(true)
        }
      })
      .catch(() => {/* keep mock */})
  }, [])

  return (
    <>
      {/* Weather Card */}
      <div className="bg-card rounded-xl border border-border p-4">
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-xs font-bold text-text-muted uppercase tracking-wider">
            Weather
            {!weatherLive && (
              <span className="ml-1.5 text-[8px] text-text-muted/50 font-normal normal-case">
                (demo)
              </span>
            )}
          </h2>
          <span className="text-[10px] text-text-muted">West Milford, NJ</span>
        </div>

        <div className="flex items-center gap-3 mb-3">
          <span className="text-3xl">{weather.icon}</span>
          <div>
            <div className="text-2xl font-bold text-text">{weather.temp}°F</div>
            <div className="text-[10px] text-text-muted">
              Feels {weather.feels_like}° · {weather.description}
            </div>
          </div>
        </div>

        {/* Mini forecast */}
        <div className="flex justify-between border-t border-border pt-2">
          {weather.forecast.slice(0, 5).map((day) => (
            <div key={day.day} className="text-center">
              <div className="text-[9px] text-text-muted font-medium">{day.day}</div>
              <div className="text-sm my-0.5">{day.icon}</div>
              <div className="text-[9px] text-text-muted">
                <span className="text-text font-medium">{day.high}°</span> {day.low}°
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Today's Menu — photo slider */}
      <div className="bg-card rounded-xl border border-border p-4">
        <h2 className="text-xs font-bold text-text-muted uppercase tracking-wider mb-2">
          Today&apos;s Menu
        </h2>
        {meals === null ? (
          <div className="h-[140px] rounded-lg bg-card-secondary animate-pulse" />
        ) : (
          <MenuSlider meals={meals} onNavigate={() => onNavigate('nutrition')} />
        )}
      </div>

      {/* News Feed */}
      <div className="bg-card rounded-xl border border-border p-4 flex-1 min-h-0">
        <h2 className="text-xs font-bold text-text-muted uppercase tracking-wider mb-2">
          Headlines
        </h2>
        <div className="space-y-2">
          {mockNews.map((item, i) => (
            <div key={i} className="flex gap-2">
              <span className="text-[9px] font-bold text-accent bg-accent/10 px-1.5 py-0.5 rounded shrink-0">
                {item.tag}
              </span>
              <span className="text-xs text-text-secondary leading-tight line-clamp-2">
                {item.headline}
              </span>
            </div>
          ))}
        </div>
      </div>

      {/* Shopping List Mini */}
      <button
        onClick={() => onNavigate('shopping')}
        className="bg-card rounded-xl border border-border p-4 text-left hover:border-accent transition-colors w-full"
      >
        <div className="flex items-center justify-between mb-2">
          <h2 className="text-xs font-bold text-text-muted uppercase tracking-wider">
            Shopping
          </h2>
          <span className="text-[10px] text-accent font-semibold">
            {mockShopping.filter(s => !s.checked).length} items
          </span>
        </div>
        <div className="space-y-1">
          {mockShopping.slice(0, 4).map((item, i) => (
            <div key={i} className="flex items-center gap-2 text-xs">
              <span className={`w-3 h-3 rounded border flex items-center justify-center ${
                item.checked ? 'bg-accent border-accent text-white' : 'border-border'
              }`}>
                {item.checked && '✓'}
              </span>
              <span className={item.checked ? 'text-text-muted line-through' : 'text-text'}>
                {item.item}
              </span>
            </div>
          ))}
        </div>
      </button>
    </>
  )
}
