import { NextRequest, NextResponse } from 'next/server'
import { createClient } from '@supabase/supabase-js'

const supabase = createClient(
  process.env.NEXT_PUBLIC_SUPABASE_URL!,
  process.env.SUPABASE_SERVICE_ROLE_KEY!
)
const MVP_USER_ID = '00000000-0000-0000-0000-000000000001'

async function getValidToken(): Promise<string> {
  const { data, error } = await supabase
    .from('google_tokens')
    .select('access_token, refresh_token, expires_at')
    .eq('user_id', MVP_USER_ID)
    .single()

  if (error || !data) throw new Error('No Google token found')

  if (Date.now() < new Date(data.expires_at).getTime() - 60000) return data.access_token

  const res = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: process.env.GOOGLE_CLIENT_ID!,
      client_secret: process.env.GOOGLE_CLIENT_SECRET!,
      refresh_token: data.refresh_token,
      grant_type: 'refresh_token',
    }),
  })

  if (!res.ok) throw new Error('Token refresh failed')
  const tokens = await res.json()

  await supabase.from('google_tokens').update({
    access_token: tokens.access_token,
    expires_at: new Date(Date.now() + tokens.expires_in * 1000).toISOString(),
  }).eq('user_id', MVP_USER_ID)

  return tokens.access_token
}

// POST /api/google-calendar/bulk-create
// Body: { events: [{ title, date, startTime?, endTime?, calendarId? }] }
export async function POST(req: NextRequest) {
  try {
    const { events } = await req.json()

    if (!Array.isArray(events) || events.length === 0) {
      return NextResponse.json({ error: 'events array required' }, { status: 400 })
    }
    if (events.length > 50) {
      return NextResponse.json({ error: 'Max 50 events per bulk create' }, { status: 400 })
    }

    const accessToken = await getValidToken()

    const results = await Promise.allSettled(
      events.map(async (ev: { title: string; date: string; startTime?: string; endTime?: string; calendarId?: string }) => {
        const calId = encodeURIComponent(ev.calendarId || 'primary')
        let eventBody: Record<string, unknown>

        if (ev.startTime) {
          const startDT = `${ev.date}T${ev.startTime}:00`
          const endDT   = `${ev.date}T${ev.endTime || ev.startTime}:00`
          eventBody = {
            summary: ev.title,
            start: { dateTime: startDT, timeZone: 'America/New_York' },
            end:   { dateTime: endDT,   timeZone: 'America/New_York' },
          }
        } else {
          eventBody = {
            summary: ev.title,
            start: { date: ev.date },
            end:   { date: ev.date },
          }
        }

        const res = await fetch(
          `https://www.googleapis.com/calendar/v3/calendars/${calId}/events`,
          {
            method: 'POST',
            headers: { Authorization: `Bearer ${accessToken}`, 'Content-Type': 'application/json' },
            body: JSON.stringify(eventBody),
          }
        )

        if (!res.ok) throw new Error(await res.text())
        const created = await res.json()
        return { date: ev.date, id: created.id }
      })
    )

    const created = results.filter(r => r.status === 'fulfilled').map(r => (r as PromiseFulfilledResult<{ date: string; id: string }>).value)
    const failed  = results.filter(r => r.status === 'rejected').length

    return NextResponse.json({ created: created.length, failed, ids: created })
  } catch (err) {
    console.error('[bulk-create]', err)
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 })
  }
}
