'use client'

import { useEffect, useState, useCallback, useRef } from 'react'

// ── Types ─────────────────────────────────────────────────────────────────────

interface Job {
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
  googleEventId: string | null
  calendarId: string | null
}

interface RoverData {
  monthJobs: number
  monthIncome: number
  upcomingJobs: number
  upcomingIncome: number
  nextJob: Job | null
  nextJobs: Job[]
  allJobs: Job[]
}

interface RoverRate {
  service_key: string
  rate: number
  additional_rate: number
}

interface RoverClient {
  id: string
  name: string
  dogs: string[]
  pet_count: number
  notes: string | null
  photo_url: string | null
  rover_rates: RoverRate[]
}

// ── Constants ─────────────────────────────────────────────────────────────────

const SERVICE_COLORS: Record<string, string> = {
  overnight:     '#7C6AF7',
  'drop-in':     '#4AAEFF',
  'day sitting': '#F5A623',
  'dog walk':    '#7ED957',
}

const SERVICE_ICONS: Record<string, string> = {
  overnight:     '🌙',
  'drop-in':     '🏠',
  'day sitting': '☀️',
  'dog walk':    '🦮',
}

const SERVICE_KEYS = ['overnight', 'drop-in', 'day sitting', 'dog walk'] as const
const SERVICE_LABELS: Record<string, string> = {
  overnight:     'Overnight',
  'drop-in':     'Drop-In',
  'day sitting': 'Day Sitting',
  'dog walk':    'Dog Walk',
}

const DEFAULT_RATES: Record<string, number> = {
  overnight: 85, 'drop-in': 25, 'day sitting': 85, 'dog walk': 35,
}

const DEFAULT_ADDITIONAL_RATES: Record<string, number> = {
  overnight: 15, 'drop-in': 10, 'day sitting': 15, 'dog walk': 10,
}

// ── Job Row ───────────────────────────────────────────────────────────────────

function JobRow({ job, onEdit, onDelete }: {
  job: Job
  onEdit: (job: Job) => void
  onDelete: (job: Job) => void
}) {
  const color = SERVICE_COLORS[job.service] ?? '#888'
  const icon  = SERVICE_ICONS[job.service] ?? '🐕'

  return (
    <div
      className="flex items-center gap-3 py-2.5 border-b border-border last:border-0"
      style={{ opacity: job.isPast && !job.isToday ? 0.55 : 1 }}
    >
      <div
        className="w-7 h-7 rounded-lg flex items-center justify-center text-sm shrink-0"
        style={{ background: `${color}22`, border: `1px solid ${color}44` }}
      >
        {icon}
      </div>
      <div className="flex-1 min-w-0">
        <div className="flex items-center gap-2">
          <span className="text-sm font-semibold text-text truncate">
            {job.petName || job.title}
          </span>
          {job.isToday && (
            <span className="text-[9px] font-bold uppercase tracking-wider px-1.5 py-0.5 rounded-full"
              style={{ background: `${color}33`, color }}>TODAY</span>
          )}
          {job.petCount > 1 && (
            <span className="text-[10px] text-text-muted">×{job.petCount}</span>
          )}
        </div>
        <div className="text-[11px] text-text-muted mt-0.5">
          {job.serviceLabel} · {job.dateLabel}
          {job.clientName && <span> · {job.clientName}</span>}
        </div>
      </div>
      <div className="flex items-center gap-2 shrink-0">
        <span className="text-sm font-bold" style={{ color }}>${job.earnings}</span>
        {job.googleEventId && (
          <div className="flex items-center gap-1">
            <button
              onClick={() => onEdit(job)}
              className="text-[11px] text-text-muted hover:text-accent transition-colors px-1"
              title="Edit event date"
            >✎</button>
            <button
              onClick={() => onDelete(job)}
              className="text-[11px] text-text-muted hover:text-red-500 transition-colors px-1"
              title="Delete event"
            >✕</button>
          </div>
        )}
      </div>
    </div>
  )
}

// ── Edit Event Modal ──────────────────────────────────────────────────────────

function EditEventModal({ job, onClose, onSaved }: {
  job: Job
  onClose: () => void
  onSaved: () => void
}) {
  const [date, setDate]     = useState(job.dateISO)
  const [saving, setSaving] = useState(false)
  const [error, setError]   = useState('')

  const handleSave = async () => {
    if (!job.googleEventId) return
    setSaving(true)
    setError('')
    try {
      const start = date
      const endDate = new Date(date)
      endDate.setDate(endDate.getDate() + 1)
      const end = endDate.toISOString().split('T')[0]

      const res = await fetch('/api/google-calendar/update', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventId: job.googleEventId, calendarId: job.calendarId, start, end }),
      })
      if (!res.ok) throw new Error((await res.json()).error ?? 'Update failed')
      onSaved()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Update failed')
      setSaving(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-card rounded-2xl border border-border p-5 w-full max-w-xs space-y-4">
        <div className="flex items-center justify-between">
          <div className="text-sm font-bold text-text">Edit Event</div>
          <button onClick={onClose} className="text-text-muted hover:text-text text-lg leading-none">×</button>
        </div>
        <div className="text-xs text-text-muted">{job.petName || job.title} · {job.serviceLabel}</div>
        <div>
          <label className="text-[10px] font-semibold text-text-muted uppercase tracking-wider block mb-1">Date</label>
          <input
            type="date"
            value={date}
            onChange={e => setDate(e.target.value)}
            className="w-full bg-bg border border-border rounded-lg px-3 py-2 text-sm text-text focus:outline-none focus:border-accent"
          />
        </div>
        {error && <div className="text-xs text-red-500">{error}</div>}
        <div className="flex gap-2 justify-end">
          <button onClick={onClose} className="px-3 py-1.5 text-xs text-text-muted hover:text-text">Cancel</button>
          <button
            onClick={handleSave}
            disabled={saving}
            className="px-4 py-1.5 text-xs font-semibold bg-accent text-white rounded-lg hover:opacity-90 disabled:opacity-50"
          >
            {saving ? 'Saving…' : 'Save'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Delete Confirm Modal ──────────────────────────────────────────────────────

function DeleteEventModal({ job, onClose, onDeleted }: {
  job: Job
  onClose: () => void
  onDeleted: () => void
}) {
  const [deleting, setDeleting] = useState(false)
  const [error, setError]       = useState('')

  const handleDelete = async () => {
    if (!job.googleEventId) return
    setDeleting(true)
    setError('')
    try {
      const res = await fetch('/api/google-calendar/delete', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ eventId: job.googleEventId, calendarId: job.calendarId }),
      })
      if (!res.ok) throw new Error((await res.json()).error ?? 'Delete failed')
      onDeleted()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Delete failed')
      setDeleting(false)
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm">
      <div className="bg-card rounded-2xl border border-border p-5 w-full max-w-xs space-y-4">
        <div className="text-sm font-bold text-text">Delete Event?</div>
        <div className="text-xs text-text-muted">
          This will permanently delete <span className="text-text font-semibold">{job.petName || job.title}</span> ({job.serviceLabel} · {job.dateLabel}) from Google Calendar.
        </div>
        {error && <div className="text-xs text-red-500">{error}</div>}
        <div className="flex gap-2 justify-end">
          <button onClick={onClose} className="px-3 py-1.5 text-xs text-text-muted hover:text-text">Cancel</button>
          <button
            onClick={handleDelete}
            disabled={deleting}
            className="px-4 py-1.5 text-xs font-semibold bg-red-500 text-white rounded-lg hover:opacity-90 disabled:opacity-50"
          >
            {deleting ? 'Deleting…' : 'Delete'}
          </button>
        </div>
      </div>
    </div>
  )
}

// ── Stat Card ─────────────────────────────────────────────────────────────────

function StatCard({ label, value, sub }: { label: string; value: string; sub?: string }) {
  return (
    <div className="bg-card rounded-xl border border-border p-4 text-center">
      <div className="text-[10px] font-semibold text-text-muted uppercase tracking-wider mb-1">{label}</div>
      <div className="text-2xl font-black text-text">{value}</div>
      {sub && <div className="text-[10px] text-text-muted mt-0.5">{sub}</div>}
    </div>
  )
}

// ── Client Editor ─────────────────────────────────────────────────────────────

interface ClientFormProps {
  initial?: RoverClient
  onSave: () => void
  onCancel: () => void
}

function ClientForm({ initial, onSave, onCancel }: ClientFormProps) {
  const [name, setName]           = useState(initial?.name ?? '')
  const [dogsText, setDogs]       = useState(initial?.dogs.join(', ') ?? '')
  const [petCount, setPetCount]   = useState(initial?.pet_count ?? 1)
  const [notes, setNotes]         = useState(initial?.notes ?? '')
  const [photoUrl, setPhotoUrl]   = useState(initial?.photo_url ?? '')
  const [uploading, setUploading] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const [bases, setBases] = useState<Record<string, string>>(() => {
    const r: Record<string, string> = {}
    for (const key of SERVICE_KEYS) {
      const existing = initial?.rover_rates.find(x => x.service_key === key)
      r[key] = existing ? String(existing.rate) : ''
    }
    return r
  })

  const [additionals, setAdditionals] = useState<Record<string, string>>(() => {
    const r: Record<string, string> = {}
    for (const key of SERVICE_KEYS) {
      const existing = initial?.rover_rates.find(x => x.service_key === key)
      r[key] = existing?.additional_rate ? String(existing.additional_rate) : ''
    }
    return r
  })

  const [saving, setSaving] = useState(false)
  const [error, setError]   = useState('')

  const calcTotal = (key: string) => {
    const base = Number(bases[key]) || DEFAULT_RATES[key]
    const add  = Number(additionals[key]) || 0
    return base + Math.max(0, petCount - 1) * add
  }

  const handlePhotoUpload = async (file: File) => {
    if (file.size > 5 * 1024 * 1024) { setError('Photo must be under 5MB'); return }
    setUploading(true)
    try {
      const formData = new FormData()
      formData.append('file', file)
      const res = await fetch('/api/rover/clients/photo', { method: 'POST', body: formData })
      if (!res.ok) throw new Error('Upload failed')
      const { url } = await res.json()
      setPhotoUrl(url)
    } catch {
      setError('Photo upload failed')
    } finally {
      setUploading(false)
    }
  }

  const handleSave = async () => {
    if (!name.trim()) { setError('Name is required'); return }
    setSaving(true)
    setError('')

    const dogs = dogsText.split(',').map(d => d.trim()).filter(Boolean)
    const ratePayload = SERVICE_KEYS
      .filter(k => bases[k] && Number(bases[k]) > 0)
      .map(k => ({
        service_key:     k,
        rate:            Number(bases[k]),
        additional_rate: Number(additionals[k]) || 0,
      }))

    const body = {
      id: initial?.id,
      name: name.trim(),
      dogs,
      notes: notes.trim() || null,
      rates: ratePayload,
      pet_count: petCount,
      photo_url: photoUrl || null,
    }

    try {
      const res = await fetch('/api/rover/clients', {
        method: initial ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      })
      if (!res.ok) throw new Error((await res.json()).error ?? 'Save failed')
      onSave()
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Save failed')
      setSaving(false)
    }
  }

  return (
    <div className="bg-card rounded-2xl border border-border p-4 space-y-4">
      <div className="text-[11px] font-bold text-text uppercase tracking-wider">
        {initial ? 'Edit Client' : 'New Client'}
      </div>

      {/* Photo */}
      <div className="flex items-center gap-3">
        <div
          className="w-14 h-14 rounded-xl border border-border overflow-hidden shrink-0 cursor-pointer hover:opacity-80 transition-opacity flex items-center justify-center bg-bg"
          onClick={() => fileRef.current?.click()}
        >
          {photoUrl ? (
            <img src={photoUrl} alt="pet" className="w-full h-full object-cover" />
          ) : (
            <span className="text-2xl">{uploading ? '⏳' : '🐾'}</span>
          )}
        </div>
        <div>
          <button
            onClick={() => fileRef.current?.click()}
            className="text-[11px] text-accent font-semibold hover:opacity-70"
            disabled={uploading}
          >
            {uploading ? 'Uploading…' : photoUrl ? 'Change photo' : 'Upload pet photo'}
          </button>
          {photoUrl && (
            <button onClick={() => setPhotoUrl('')} className="ml-2 text-[11px] text-text-muted hover:text-red-500">
              Remove
            </button>
          )}
          <div className="text-[10px] text-text-muted mt-0.5">JPG, PNG · max 5MB</div>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="hidden"
          onChange={e => { const f = e.target.files?.[0]; if (f) handlePhotoUpload(f) }}
        />
      </div>

      {/* Name */}
      <div>
        <label className="text-[10px] font-semibold text-text-muted uppercase tracking-wider block mb-1">Client Name</label>
        <input
          value={name}
          onChange={e => setName(e.target.value)}
          placeholder="e.g. The Smith Family"
          className="w-full bg-bg border border-border rounded-lg px-3 py-2 text-sm text-text placeholder:text-text-muted focus:outline-none focus:border-accent"
        />
      </div>

      {/* Dogs */}
      <div>
        <label className="text-[10px] font-semibold text-text-muted uppercase tracking-wider block mb-1">Dogs (comma-separated, match your calendar)</label>
        <input
          value={dogsText}
          onChange={e => setDogs(e.target.value)}
          placeholder="e.g. Maui, Jilly"
          className="w-full bg-bg border border-border rounded-lg px-3 py-2 text-sm text-text placeholder:text-text-muted focus:outline-none focus:border-accent"
        />
      </div>

      {/* Number of Pets */}
      <div>
        <label className="text-[10px] font-semibold text-text-muted uppercase tracking-wider block mb-1">Number of Pets</label>
        <div className="flex items-center gap-3">
          <input
            type="number"
            min={1}
            max={10}
            value={petCount}
            onChange={e => setPetCount(Math.max(1, parseInt(e.target.value) || 1))}
            className="w-20 bg-bg border border-border rounded-lg px-3 py-2 text-sm text-text focus:outline-none focus:border-accent"
          />
          {petCount > 1 && <span className="text-[10px] text-text-muted">Additional pet fee applies</span>}
        </div>
      </div>

      {/* Pricing per service */}
      <div>
        <label className="text-[10px] font-semibold text-text-muted uppercase tracking-wider block mb-2">Pricing (leave blank to use default)</label>
        <div className="space-y-3">
          {SERVICE_KEYS.map(key => {
            const total     = calcTotal(key)
            const hasCustom = Number(bases[key]) > 0
            const color     = SERVICE_COLORS[key]
            return (
              <div key={key} className="bg-bg rounded-xl border border-border p-3">
                <div className="flex items-center gap-1.5 mb-2">
                  <span className="text-sm">{SERVICE_ICONS[key]}</span>
                  <span className="text-xs font-semibold text-text">{SERVICE_LABELS[key]}</span>
                  {hasCustom && (
                    <span className="ml-auto text-[11px] font-bold" style={{ color }}>= ${total}</span>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <div className="text-[9px] text-text-muted uppercase tracking-wider mb-1">Base Price</div>
                    <div className="relative">
                      <span className="absolute left-2 top-1/2 -translate-y-1/2 text-xs text-text-muted">$</span>
                      <input
                        type="number"
                        value={bases[key]}
                        onChange={e => setBases(r => ({ ...r, [key]: e.target.value }))}
                        placeholder={String(DEFAULT_RATES[key])}
                        className="w-full bg-card border border-border rounded-lg pl-5 pr-2 py-1.5 text-sm text-text placeholder:text-text-muted focus:outline-none focus:border-accent"
                      />
                    </div>
                  </div>
                  <div>
                    <div className="text-[9px] text-text-muted uppercase tracking-wider mb-1">+Per Extra Pet</div>
                    <div className="relative">
                      <span className="absolute left-2 top-1/2 -translate-y-1/2 text-xs text-text-muted">$</span>
                      <input
                        type="number"
                        value={additionals[key]}
                        onChange={e => setAdditionals(r => ({ ...r, [key]: e.target.value }))}
                        placeholder={String(DEFAULT_ADDITIONAL_RATES[key])}
                        className="w-full bg-card border border-border rounded-lg pl-5 pr-2 py-1.5 text-sm text-text placeholder:text-text-muted focus:outline-none focus:border-accent"
                      />
                    </div>
                  </div>
                </div>
                {hasCustom && petCount > 1 && Number(additionals[key]) > 0 && (
                  <div className="mt-1.5 text-[10px] text-text-muted">
                    ${bases[key]} + {petCount - 1}×${additionals[key]} = <span className="font-semibold" style={{ color }}>${total}</span>
                  </div>
                )}
              </div>
            )
          })}
        </div>
      </div>

      {/* Notes */}
      <div>
        <label className="text-[10px] font-semibold text-text-muted uppercase tracking-wider block mb-1">Notes (optional)</label>
        <textarea
          value={notes}
          onChange={e => setNotes(e.target.value)}
          placeholder="Gate code, feeding instructions, etc."
          rows={2}
          className="w-full bg-bg border border-border rounded-lg px-3 py-2 text-sm text-text placeholder:text-text-muted focus:outline-none focus:border-accent resize-none"
        />
      </div>

      {error && <div className="text-xs text-red-500">{error}</div>}

      <div className="flex gap-2 justify-end">
        <button onClick={onCancel} className="px-3 py-1.5 text-xs text-text-muted hover:text-text transition-colors">Cancel</button>
        <button
          onClick={handleSave}
          disabled={saving || uploading}
          className="px-4 py-1.5 text-xs font-semibold bg-accent text-white rounded-lg hover:opacity-90 disabled:opacity-50 transition-opacity"
        >
          {saving ? 'Saving…' : 'Save'}
        </button>
      </div>
    </div>
  )
}

// ── Client Card ───────────────────────────────────────────────────────────────

function ClientCard({ client, onEdit, onDelete }: {
  client: RoverClient
  onEdit: () => void
  onDelete: () => void
}) {
  const [confirmDelete, setConfirmDelete] = useState(false)

  return (
    <div className="bg-card rounded-2xl border border-border p-4">
      <div className="flex items-start gap-3 mb-2">
        {client.photo_url && (
          <div className="w-12 h-12 rounded-xl border border-border overflow-hidden shrink-0">
            <img src={client.photo_url} alt={client.name} className="w-full h-full object-cover" />
          </div>
        )}
        <div className="flex-1 min-w-0">
          <div className="flex items-start justify-between">
            <div>
              <div className="text-sm font-bold text-text">{client.name}</div>
              <div className="text-[11px] text-text-muted mt-0.5">
                🐕 {client.dogs.length > 0 ? client.dogs.join(', ') : 'No dogs listed'}
                {client.pet_count > 1 && (
                  <span className="ml-1.5 text-[10px] opacity-60">({client.pet_count} pets)</span>
                )}
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0 ml-2">
              <button onClick={onEdit} className="text-[11px] text-accent hover:opacity-70 font-semibold">Edit</button>
              {confirmDelete ? (
                <div className="flex items-center gap-1">
                  <button onClick={onDelete} className="text-[11px] text-red-500 font-semibold hover:opacity-70">Confirm</button>
                  <button onClick={() => setConfirmDelete(false)} className="text-[11px] text-text-muted hover:text-text">×</button>
                </div>
              ) : (
                <button onClick={() => setConfirmDelete(true)} className="text-[11px] text-text-muted hover:text-red-500 transition-colors">Delete</button>
              )}
            </div>
          </div>
        </div>
      </div>

      {client.rover_rates.length > 0 && (
        <div className="grid grid-cols-2 gap-x-4 gap-y-1 mt-3">
          {client.rover_rates.map(r => {
            const color = SERVICE_COLORS[r.service_key] ?? '#888'
            const total = r.rate + Math.max(0, client.pet_count - 1) * (r.additional_rate ?? 0)
            return (
              <div key={r.service_key} className="flex items-center justify-between">
                <div className="flex items-center gap-1.5">
                  <span className="text-xs">{SERVICE_ICONS[r.service_key]}</span>
                  <span className="text-[11px] text-text-muted">{SERVICE_LABELS[r.service_key]}</span>
                </div>
                <span className="text-[11px] font-bold" style={{ color }}>
                  ${total}
                  {r.additional_rate > 0 && client.pet_count > 1 && (
                    <span className="font-normal text-text-muted ml-1 text-[10px]">
                      (${r.rate}+{client.pet_count - 1}×${r.additional_rate})
                    </span>
                  )}
                </span>
              </div>
            )
          })}
        </div>
      )}
      {client.rover_rates.length === 0 && (
        <div className="text-[11px] text-text-muted mt-2 italic">Using default rates</div>
      )}

      {client.notes && (
        <div className="mt-3 pt-3 border-t border-border text-[11px] text-text-muted">{client.notes}</div>
      )}
    </div>
  )
}

// ── Clients Tab ───────────────────────────────────────────────────────────────

function ClientsTab() {
  const [clients, setClients] = useState<RoverClient[]>([])
  const [loading, setLoading] = useState(true)
  const [editing, setEditing] = useState<RoverClient | null | 'new'>(null)

  const loadClients = useCallback(async () => {
    setLoading(true)
    try {
      const res = await fetch('/api/rover/clients')
      if (!res.ok) throw new Error()
      setClients(await res.json())
    } catch {
      setClients([])
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => { loadClients() }, [loadClients])

  const handleDelete = async (id: string) => {
    await fetch(`/api/rover/clients?id=${id}`, { method: 'DELETE' })
    loadClients()
  }

  if (loading) {
    return <div className="flex items-center justify-center py-12 text-text-muted text-sm">Loading clients…</div>
  }

  return (
    <div className="space-y-4">
      {!editing && (
        <button
          onClick={() => setEditing('new')}
          className="w-full py-2 rounded-xl border border-dashed border-border text-[11px] font-semibold text-text-muted hover:border-accent hover:text-accent transition-colors"
        >
          + Add Client
        </button>
      )}

      {editing === 'new' && (
        <ClientForm onSave={() => { setEditing(null); loadClients() }} onCancel={() => setEditing(null)} />
      )}

      {clients.map(client => (
        editing && editing !== 'new' && editing.id === client.id ? (
          <ClientForm
            key={client.id}
            initial={editing}
            onSave={() => { setEditing(null); loadClients() }}
            onCancel={() => setEditing(null)}
          />
        ) : (
          <ClientCard
            key={client.id}
            client={client}
            onEdit={() => setEditing(client)}
            onDelete={() => handleDelete(client.id)}
          />
        )
      ))}

      {clients.length === 0 && editing !== 'new' && (
        <div className="text-center py-8 text-text-muted text-sm">
          <div className="text-3xl mb-2">🐾</div>
          No clients yet — add one to set custom rates
        </div>
      )}
    </div>
  )
}

// ── Jobs Tab ──────────────────────────────────────────────────────────────────

function JobsTab({ data, onRefresh }: { data: RoverData; onRefresh: () => void }) {
  const [editingJob, setEditingJob]   = useState<Job | null>(null)
  const [deletingJob, setDeletingJob] = useState<Job | null>(null)

  const fmt       = (n: number) => `$${n.toLocaleString()}`
  const thisMonth = new Date().toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
  const upcoming  = data.allJobs.filter(j => !j.isPast || j.isToday)
  const pastJobs  = data.allJobs.filter(j => j.isPast && !j.isToday)
  const avgPerJob = data.monthJobs > 0 ? Math.round(data.monthIncome / data.monthJobs) : 0

  return (
    <>
      {editingJob && (
        <EditEventModal
          job={editingJob}
          onClose={() => setEditingJob(null)}
          onSaved={() => { setEditingJob(null); onRefresh() }}
        />
      )}
      {deletingJob && (
        <DeleteEventModal
          job={deletingJob}
          onClose={() => setDeletingJob(null)}
          onDeleted={() => { setDeletingJob(null); onRefresh() }}
        />
      )}

      <div className="space-y-5">
        <div className="grid grid-cols-3 gap-3">
          <StatCard label={thisMonth} value={fmt(data.monthIncome)}
            sub={`${data.monthJobs} job${data.monthJobs !== 1 ? 's' : ''}`} />
          <StatCard label="Upcoming" value={String(data.upcomingJobs)}
            sub={data.upcomingJobs > 0 ? `${fmt(data.upcomingIncome)} projected` : 'No jobs booked'} />
          <StatCard label="Avg Per Job" value={data.monthJobs > 0 ? fmt(avgPerJob) : '—'}
            sub="this month" />
        </div>

        {upcoming.length > 0 && (
          <div className="bg-card rounded-2xl border border-border p-4">
            <div className="text-[10px] font-semibold text-text-muted uppercase tracking-wider mb-3">Upcoming</div>
            {upcoming.map((job, i) => (
              <JobRow key={i} job={job} onEdit={setEditingJob} onDelete={setDeletingJob} />
            ))}
          </div>
        )}

        {pastJobs.length > 0 && (
          <div className="bg-card rounded-2xl border border-border p-4">
            <div className="text-[10px] font-semibold text-text-muted uppercase tracking-wider mb-3">Completed This Month</div>
            {pastJobs.map((job, i) => (
              <JobRow key={i} job={job} onEdit={setEditingJob} onDelete={setDeletingJob} />
            ))}
          </div>
        )}

        {data.allJobs.length === 0 && (
          <div className="bg-card rounded-2xl border border-border p-8 text-center">
            <div className="text-4xl mb-3">🐾</div>
            <div className="text-sm text-text-muted">No jobs on the calendar this month</div>
          </div>
        )}

        <div className="bg-card rounded-2xl border border-border p-4">
          <div className="text-[10px] font-semibold text-text-muted uppercase tracking-wider mb-3">Default Rates</div>
          <div className="grid grid-cols-2 gap-2">
            {SERVICE_KEYS.map(key => (
              <div key={key} className="flex items-center justify-between py-1">
                <div className="flex items-center gap-2">
                  <span>{SERVICE_ICONS[key]}</span>
                  <span className="text-xs text-text">{SERVICE_LABELS[key]}</span>
                </div>
                <span className="text-xs font-semibold" style={{ color: SERVICE_COLORS[key] }}>
                  ${DEFAULT_RATES[key]}+
                </span>
              </div>
            ))}
          </div>
        </div>
      </div>
    </>
  )
}

// ── Main View ─────────────────────────────────────────────────────────────────

type Tab = 'jobs' | 'clients'

export default function RoverView({ onBack }: { onBack: () => void }) {
  const [data, setData]       = useState<RoverData | null>(null)
  const [loading, setLoading] = useState(true)
  const [error, setError]     = useState(false)
  const [tab, setTab]         = useState<Tab>('jobs')

  const loadData = useCallback(() => {
    setLoading(true)
    fetch('/api/rover')
      .then(r => { if (!r.ok) throw new Error(); return r.json() as Promise<RoverData> })
      .then(d => { setData(d); setLoading(false) })
      .catch(() => { setError(true); setLoading(false) })
  }, [])

  useEffect(() => { loadData() }, [loadData])

  return (
    <div className="flex flex-col h-full overflow-hidden">
      <div className="flex items-center justify-between pt-1 pb-3 shrink-0">
        <button
          onClick={onBack}
          className="flex items-center gap-1.5 text-accent hover:opacity-70 transition-opacity text-sm font-semibold"
        >
          <span>←</span><span>Home</span>
        </button>
        <div className="text-[10px] font-semibold text-text-muted uppercase tracking-widest">PET SITTING</div>
        <div className="w-16" />
      </div>

      <div className="flex gap-1 mb-4 bg-card rounded-xl border border-border p-1 shrink-0">
        {(['jobs', 'clients'] as Tab[]).map(t => (
          <button
            key={t}
            onClick={() => setTab(t)}
            className={`flex-1 py-1.5 rounded-lg text-xs font-semibold transition-all capitalize ${
              tab === t ? 'bg-accent text-white shadow-sm' : 'text-text-muted hover:text-text'
            }`}
          >
            {t}
          </button>
        ))}
      </div>

      <div className="flex-1 overflow-y-auto pb-4">
        {tab === 'jobs' && loading && (
          <div className="flex items-center justify-center h-full text-text-muted">
            <div className="text-center">
              <div className="text-4xl mb-3 animate-pulse">🐕</div>
              <div className="text-sm">Loading jobs…</div>
            </div>
          </div>
        )}
        {tab === 'jobs' && error && !loading && (
          <div className="flex items-center justify-center h-full text-text-muted">
            <div className="text-center">
              <div className="text-4xl mb-3">🐾</div>
              <div className="text-sm">Could not load pet sitting data</div>
            </div>
          </div>
        )}
        {tab === 'jobs' && data && !loading && <JobsTab data={data} onRefresh={loadData} />}
        {tab === 'clients' && <ClientsTab />}
      </div>
    </div>
  )
}
