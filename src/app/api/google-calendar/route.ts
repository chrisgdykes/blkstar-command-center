import { guard } from '@/lib/auth'
import { NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

const CLIENT_ID = process.env.GOOGLE_CLIENT_ID || ''
const CLIENT_SECRET = process.env.GOOGLE_CLIENT_SECRET || ''

const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL!
const supabaseServiceKey = process.env.SUPABASE_SERVICE_ROLE_KEY!

// Cache events for 2 minutes
let cache: { data: unknown; timestamp: number } | null = null
const CACHE_TTL = 2 * 60 * 1000

const MVP_USER_ID = '00000000-0000-0000-0000-000000000001'

// Google Calendar color IDs → hex (official palette)
// https://developers.google.com/calendar/api/v3/reference/colors
const GOOGLE_COLOR_HEX: Record<string, string> = {
  '1':  '#D50000', // Tomato
  '2':  '#E67C73', // Flamingo
  '3':  '#F6BF26', // Tangerine
  '4':  '#33B679', // Banana
  '5':  '#0B8043', // Sage
  '6':  '#039BE5', // Basil
  '7':  '#3F51B5', // Peacock
  '8':  '#7986CB', // Blueberry
  '9':  '#8E24AA', // Lavender
  '10': '#616161', // Graphite
  '11': '#F4511E', // Grape
}

// Map calendar name keywords → life_area (for life_area field only)
// Map calendar name → life_area key (matches lifeAreaColors in theme.ts)
const LIFE_AREA_MAP: [string[], string][] = [
  [['rover', 'pet', 'dog', 'drop-in', 'dropin', 'maui', 'jilly'], 'pet_care'],
  [['medical', 'health', 'dental', 'doctor', 'therapy', 'nurse', 'hospital'], 'medical'],
  [['gym', 'fitness', 'workout', 'run', 'yoga', 'training', 'lift'], 'fitness'],
  [['food', 'meal', 'nutrition', 'lunch', 'dinner', 'breakfast', 'eat'], 'nutrition'],
  [['work', 'client', 'sparc', 'business', 'meeting', 'call', 'project'], 'business'],
  [['finance', 'money', 'bill', 'budget', 'bank', 'invoice'], 'financial'],
  [['home', 'house', 'chore', 'clean', 'repair', 'errand'], 'home'],
  [['class', 'study', 'school', 'course', 'learn', 'university', 'blkstar'], 'personal'],
]

function calNameToLifeArea(name: string): string {
  const n = name.toLowerCase()
  for (const [keywords, area] of LIFE_AREA_MAP) {
    if (keywords.some(k => n.includes(k))) return area
  }
  return 'personal'
}

// Also classify by event title for events in generic calendars
function titleLifeArea(title: string): string {
  const t = title.toLowerCase()
  for (const [keywords, area] of LIFE_AREA_MAP) {
    if (keywords.some(k => t.includes(k))) return area
  }
  return ''
}

interface GoogleCalendarEvent {
  id: string
  summary?: string
  description?: string
  start?: { dateTime?: string; date?: string }
  end?: { dateTime?: string; date?: string }
  location?: string
  status?: string
  colorId?: string
  eventType?: string
}

interface CalendarListEntry {
  id: string
  summary: string
  colorId?: string
  backgroundColor?: string
  selected?: boolean
  accessRole?: string
}

// GET /api/google-calendar — fetch events from ALL calendars
export async function GET(req: Request) {
  const denied = await guard()
  if (denied) return denied

  const url = new URL(req.url)
  const bust = url.searchParams.get('bust')
  if (!bust && cache && Date.now() - cache.timestamp < CACHE_TTL) {
    return NextResponse.json(cache.data)
  }

  try {
    const supabase = createClient(supabaseUrl, supabaseServiceKey)

    const { data: tokenRow, error: tokenErr } = await supabase
      .from('google_tokens')
      .select('*')
      .eq('user_id', MVP_USER_ID)
      .single()

    if (tokenErr || !tokenRow) {
      return NextResponse.json(
        { error: 'not_connected', message: 'Google Calendar not connected. Visit /api/google-calendar/auth to connect.' },
        { status: 401 }
      )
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

      if (!refreshRes.ok) {
        return NextResponse.json(
          { error: 'refresh_failed', message: 'Token refresh failed. Re-auth at /api/google-calendar/auth' },
          { status: 401 }
        )
      }

      const refreshed = await refreshRes.json()
      accessToken = refreshed.access_token

      await supabase
        .from('google_tokens')
        .update({
          access_token: refreshed.access_token,
          expires_at: new Date(Date.now() + refreshed.expires_in * 1000).toISOString(),
        })
        .eq('user_id', MVP_USER_ID)
    }

    // Step 1: list all calendars
    const calListRes = await fetch(
      'https://www.googleapis.com/calendar/v3/users/me/calendarList?maxResults=50',
      { headers: { Authorization: `Bearer ${accessToken}` } }
    )

    if (!calListRes.ok) {
      const err = await calListRes.text()
      console.error('Calendar list fetch error:', err)
      return NextResponse.json({ error: 'fetch_failed' }, { status: 500 })
    }

    const calListData = await calListRes.json()
    // Include all calendars (freeBusyReader like US Holidays still returns event titles)
    const calendars: CalendarListEntry[] = calListData.items || []

    // Step 2: fetch events from all calendars in parallel
    const now = new Date()
    const timeMin = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 60).toISOString()
    const timeMax = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 60).toISOString()

    const params = new URLSearchParams({
      timeMin,
      timeMax,
      singleEvents: 'true',
      orderBy: 'startTime',
      maxResults: '200',
    })

    const fetchPromises = calendars.map(async (cal) => {
      const calId = encodeURIComponent(cal.id)
      const res = await fetch(
        `https://www.googleapis.com/calendar/v3/calendars/${calId}/events?${params}`,
        { headers: { Authorization: `Bearer ${accessToken}` } }
      )
      if (!res.ok) return []
      const data = await res.json()

      // Calendar-level color: Google API color, or null to let life_area color take over
      const calColor = cal.backgroundColor
        || (cal.colorId ? GOOGLE_COLOR_HEX[cal.colorId] : null)
        || null

      const calLifeArea = calNameToLifeArea(cal.summary)

      return (data.items || []).map((e: GoogleCalendarEvent) => {
        // Per-event color overrides calendar color if set
        const eventColor = e.colorId ? GOOGLE_COLOR_HEX[e.colorId] : null
        return {
          id: e.id,
          title: e.summary || '(No title)',
          description: e.description || '',
          start_at: e.start?.dateTime || e.start?.date || '',
          end_at: e.end?.dateTime || e.end?.date || '',
          all_day: !e.start?.dateTime,
          // Google's Birthday type, or an all-day event with "birthday" in the title
          is_birthday: e.eventType === 'birthday' || (!e.start?.dateTime && /birthday/i.test(e.summary || '')),
          location: e.location || '',
          status: e.status === 'confirmed' ? 'confirmed' : 'scheduled',
          source: 'google' as const,
          external_id: e.id,
          calendar_name: cal.summary,
          calendar_id: cal.id,
          // calendar_color: Google hex if set; null lets eventColor() in CalendarView use life_area
          calendar_color: eventColor ?? calColor ?? undefined,
          life_area: titleLifeArea(e.summary || '') || calLifeArea,
          event_type: 'task' as const,
        }
      })
    })

    const allEventArrays = await Promise.all(fetchPromises)
    const events = allEventArrays
      .flat()
      .filter(e => e.start_at)
      .sort((a, b) => a.start_at.localeCompare(b.start_at))

    const result = { events, count: events.length, fetched_at: new Date().toISOString() }
    cache = { data: result, timestamp: Date.now() }

    return NextResponse.json(result)
  } catch (error) {
    console.error('Google Calendar API error:', error)
    return NextResponse.json({ error: 'Failed to fetch calendar' }, { status: 500 })
  }
}
