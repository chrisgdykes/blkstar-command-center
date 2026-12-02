import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

const CLIENT_ID     = process.env.GOOGLE_CLIENT_ID     || ''
const CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || ''

const supabaseUrl        = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!
const MVP_USER_ID        = '00000000-0000-0000-0000-000000000001'

// ── Default rates (fallback when no client profile matches) ───────────────────

const DEFAULT_RATES: Record<string, number> = {
  overnight:     85,
  'drop-in':     25,
  'day sitting': 85,
  'dog walk':    35,
}

const DEFAULT_ADDITIONAL_RATES: Record<string, number> = {
  overnight:     20,
  'drop-in':     10,
  'day sitting': 20,
  'dog walk':    10,
}

const SERVICE_LABELS: Record<string, string> = {
  overnight:     'Overnight',
  'drop-in':     'Drop-In',
  'day sitting': 'Day Sitting',
  'dog walk':    'Dog Walk',
}

// ── Client rate map ───────────────────────────────────────────────────────────
// Built from rover_clients + rover_rates: dogName.lower → { serviceKey → { rate, additional_rate } }

type ServiceRate = { rate: number; additional_rate: number }
type ClientEntry = { clientName: string; rates: Record<string, ServiceRate>; petCount: number }
type ClientRateMap = Map<string, ClientEntry>

// eslint-disable-next-line @typescript-eslint/no-explicit-any
async function loadClientRates(supabase: any): Promise<ClientRateMap> {
  // Two separate queries to avoid Supabase nested-select FK requirement
  const [clientsResult, ratesResult] = await Promise.all([
    supabase.from('rover_clients').select('id, name, dogs, pet_count'),
    supabase.from('rover_rates').select('client_id, service_key, rate, additional_rate'),
  ])

  const map: ClientRateMap = new Map()
  if (clientsResult.error || !clientsResult.data) return map

  // Build lookup: client_id → { service_key → { rate, additional_rate } }
  const ratesByClient: Record<string, Record<string, ServiceRate>> = {}
  for (const r of (ratesResult.data ?? []) as Array<{
    client_id: string; service_key: string; rate: number; additional_rate: number
  }>) {
    if (!ratesByClient[r.client_id]) ratesByClient[r.client_id] = {}
    ratesByClient[r.client_id][r.service_key] = {
      rate: r.rate,
      additional_rate: r.additional_rate ?? 0,
    }
  }

  for (const client of clientsResult.data as Array<{
    id: string; name: string; dogs: string[]; pet_count: number
  }>) {
    const rates = ratesByClient[client.id] ?? {}
    for (const dog of client.dogs ?? []) {
      map.set(dog.toLowerCase().trim(), {
        clientName: client.name,
        rates,
        petCount: client.pet_count ?? 1,
      })
    }
  }

  return map
}

// ── Parse event title ─────────────────────────────────────────────────────────
// Format: "[Service] - [Pet Name(s)] ([count])"

function parseEventTitle(title: string): { serviceKey: string | null; petName: string; petCount: number } {
  if (!title) return { serviceKey: null, petName: '', petCount: 1 }

  const lower = title.toLowerCase()
  const keys  = Object.keys(DEFAULT_RATES).sort((a, b) => b.length - a.length)
  let serviceKey: string | null = null
  for (const key of keys) {
    if (lower.startsWith(key)) { serviceKey = key; break }
  }

  const nameMatch = title.match(/^[^-]+-\s*(.+?)\s*\(\d+\)\s*$/)
  const petName   = nameMatch ? nameMatch[1].trim() : ''
  const petMatch  = title.match(/\((\d+)\)\s*$/)
  const petCount  = petMatch ? parseInt(petMatch[1], 10) : 1

  return { serviceKey, petName, petCount }
}

// ── Calculate earnings ────────────────────────────────────────────────────────
// When a client has custom rates: base + (petCount-1) × additional_rate from their record.
// When no match: use default base + (petCount-1) × default additional rate.

function calcEarnings(
  serviceKey: string,
  petCount: number,
  petName: string,
  startStr: string | undefined,
  endStr: string | undefined,
  clientRates: ClientRateMap,
): { earnings: number; clientName: string | null } {
  // Find client by matching any individual pet name in the event's pet field
  // e.g. "Maui + Jilly" → check "Maui" and "Jilly" separately
  const petTokens = petName.split(/[+,&]/).map(s => s.trim().toLowerCase()).filter(Boolean)
  let matched: ClientEntry | undefined

  for (const token of petTokens) {
    const entry = clientRates.get(token)
    if (entry) { matched = entry; break }
  }

  let perUnit: number
  const effectivePets = matched ? (matched.petCount ?? petCount) : petCount

  if (matched && matched.rates[serviceKey]) {
    // Client has custom pricing: base + (extra pets × additional_rate)
    const { rate, additional_rate } = matched.rates[serviceKey]
    perUnit = rate + Math.max(0, effectivePets - 1) * additional_rate
  } else {
    // Fall back to system defaults
    const baseRate  = DEFAULT_RATES[serviceKey] ?? 0
    const extraRate = DEFAULT_ADDITIONAL_RATES[serviceKey] ?? 0
    perUnit = baseRate + Math.max(0, effectivePets - 1) * extraRate
  }

  let earnings = perUnit
  if ((serviceKey === 'overnight' || serviceKey === 'day sitting') && startStr && endStr) {
    const days = Math.max(1, Math.round(
      (new Date(endStr).getTime() - new Date(startStr).getTime()) / (24 * 60 * 60 * 1000)
    ))
    earnings = perUnit * days
  }

  return { earnings, clientName: matched?.clientName ?? null }
}

// ── Cache ─────────────────────────────────────────────────────────────────────
let cache: { data: unknown; timestamp: number } | null = null
const CACHE_TTL = 5 * 60 * 1000

// ── Route ─────────────────────────────────────────────────────────────────────

export async function GET() {
  if (cache && Date.now() - cache.timestamp < CACHE_TTL) {
    return NextResponse.json(cache.data)
  }

  try {
    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    // Load client rates in parallel with token fetch
    const [clientRates, tokenResult] = await Promise.all([
      loadClientRates(supabase),
      supabase.from('google_tokens').select('*').eq('user_id', MVP_USER_ID).single(),
    ])

    const { data: tokenRow, error: tokenErr } = tokenResult
    if (tokenErr || !tokenRow) {
      return NextResponse.json({ error: 'not_connected' }, { status: 401 })
    }

    let accessToken = tokenRow.access_token

    if (new Date(tokenRow.expires_at) <= new Date()) {
      const refreshRes = await fetch('https://oauth2.googleapis.com/token', {
        method: 'POST',
        headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({
          client_id: CLIENT_ID,
          client_secret: CLIENT_SECRET,
          refresh_token: tokenRow.refresh_token,
          grant_type: 'refresh_token',
        }),
      })
      if (!refreshRes.ok) return NextResponse.json({ error: 'refresh_failed' }, { status: 401 })
      const refreshed = await refreshRes.json()
      accessToken = refreshed.access_token
      await supabase.from('google_tokens').update({
        access_token: refreshed.access_token,
        expires_at:   new Date(Date.now() + refreshed.expires_in * 1000).toISOString(),
      }).eq('user_id', MVP_USER_ID)
    }

    // Find the Rover calendar
    const calListRes = await fetch(
      'https://www.googleapis.com/calendar/v3/users/me/calendarList?maxResults=50',
      { headers: { Authorization: `Bearer ${accessToken}` } },
    )
    if (!calListRes.ok) return NextResponse.json({ error: 'cal_list_failed' }, { status: 500 })

    const calListData = await calListRes.json()
    const roverCal = (calListData.items || []).find(
      (c: { summary: string }) => c.summary.toLowerCase().includes('rover'),
    )
    if (!roverCal) {
      return NextResponse.json({ error: 'calendar_not_found' }, { status: 404 })
    }

    // Fetch events: start of this month → end of next month
    const now        = new Date()
    const monthStart = new Date(now.getFullYear(), now.getMonth(), 1)
    const monthEnd   = new Date(now.getFullYear(), now.getMonth() + 2, 0, 23, 59, 59)

    const eventsRes = await fetch(
      `https://www.googleapis.com/calendar/v3/calendars/${encodeURIComponent(roverCal.id)}/events` +
      `?timeMin=${monthStart.toISOString()}&timeMax=${monthEnd.toISOString()}` +
      `&singleEvents=true&orderBy=startTime&maxResults=100`,
      { headers: { Authorization: `Bearer ${accessToken}` } },
    )
    if (!eventsRes.ok) return NextResponse.json({ error: 'events_fetch_failed' }, { status: 500 })

    const eventsData = await eventsRes.json()
    const events: Array<{
      summary?: string
      start?: { dateTime?: string; date?: string }
      end?:   { dateTime?: string; date?: string }
      status?: string
    }> = (eventsData.items || []).filter((e: { status?: string }) => e.status !== 'cancelled')

    // Aggregate
    const thisMonthStart = new Date(now.getFullYear(), now.getMonth(), 1)
    const thisMonthEnd   = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59)
    const todayStart     = new Date(now.getFullYear(), now.getMonth(), now.getDate())

    let monthJobs      = 0
    let monthIncome    = 0
    let upcomingJobs   = 0
    let upcomingIncome = 0

    const allJobs: Array<{
      title: string
      service: string
      serviceLabel: string
      petName: string
      petCount: number
      clientName: string | null
      dateISO: string
      dateLabel: string
      earnings: number
      isPast: boolean
      isToday: boolean
    }> = []

    for (const ev of events) {
      const title    = ev.summary || ''
      const startRaw = ev.start?.dateTime || ev.start?.date || ''
      const endRaw   = ev.end?.dateTime   || ev.end?.date   || ''
      const startDate = new Date(startRaw)

      const { serviceKey, petName, petCount } = parseEventTitle(title)
      if (!serviceKey) continue

      const { earnings, clientName } = calcEarnings(
        serviceKey, petCount, petName, startRaw, endRaw, clientRates,
      )

      const isPast  = startDate < todayStart
      const isToday = startDate.toDateString() === now.toDateString()

      allJobs.push({
        title,
        service:      serviceKey,
        serviceLabel: SERVICE_LABELS[serviceKey] ?? serviceKey,
        petName,
        petCount,
        clientName,
        dateISO:   startRaw,
        dateLabel: startDate.toLocaleDateString('en-US', {
          weekday: 'short', month: 'short', day: 'numeric',
        }),
        earnings,
        isPast,
        isToday,
      })

      if (startDate >= thisMonthStart && startDate <= thisMonthEnd) {
        monthJobs++
        monthIncome += earnings
      }

      if (startDate >= todayStart) {
        upcomingJobs++
        upcomingIncome += earnings
      }
    }

    const upcoming = allJobs.filter(j => !j.isPast || j.isToday).slice(0, 5)

    const payload = {
      monthJobs,
      monthIncome,
      upcomingJobs,
      upcomingIncome,
      nextJob:  upcoming[0] ?? null,
      nextJobs: upcoming.slice(0, 3),
      allJobs,
    }

    cache = { data: payload, timestamp: Date.now() }
    return NextResponse.json(payload)

  } catch (err) {
    console.error('Rover API error:', err)
    return NextResponse.json({ error: 'server_error' }, { status: 500 })
  }
}
