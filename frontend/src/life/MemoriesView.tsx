import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react'
import { genId, useAetherStore } from '../database/useAetherStore.ts'
import type { MemoryItem, MoodLevel } from '../database/types.ts'
import { compressImageFile, loadMemoryPhoto, saveMemoryPhoto } from '../database/storage.ts'
import { getTodayIso } from '../database/lifeScoreEngine.ts'
import { AetherModal, AetherPageHeader } from './AetherUI.tsx'

function LocalVaultImage({ photoId, height = 210 }: { photoId: string; height?: number }) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    let mounted = true
    void loadMemoryPhoto(photoId).then(res => {
      if (mounted) setSrc(res)
    })
    return () => {
      mounted = false
    }
  }, [photoId])

  if (!src) {
    return (
      <div
        style={{
          height,
          borderRadius: 14,
          background: 'var(--ae-card-2)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          fontSize: '0.75rem',
          color: 'var(--ae-ink-2)',
        }}
      >
        Loading local photo...
      </div>
    )
  }
  return (
    <img
      src={src}
      alt="Memory"
      style={{
        width: '100%',
        height,
        objectFit: 'cover',
        borderRadius: 14,
        border: '1px solid var(--ae-border-strong)',
        display: 'block',
      }}
    />
  )
}

function MemoryMapCard({ memories }: { memories: MemoryItem[] }) {
  const mapEl = useRef<HTMLDivElement | null>(null)
  const geoMemories = useMemo(
    () => memories.filter(m => m.lat !== null && m.lng !== null),
    [memories]
  )

  useEffect(() => {
    const el = mapEl.current
    if (!el || geoMemories.length === 0) return
    let mapInstance: { remove: () => void } | null = null
    let cancelled = false

    void (async () => {
      try {
        await import('leaflet/dist/leaflet.css')
        const L = await import('leaflet')
        if (cancelled || !mapEl.current) return
        const first = geoMemories[0]!
        const m = L.map(mapEl.current, { zoomControl: true }).setView([first.lat!, first.lng!], 6)
        mapInstance = m
        L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
          attribution: '© OpenStreetMap',
        }).addTo(m)
        for (const item of geoMemories) {
          L.circleMarker([item.lat!, item.lng!], {
            radius: 7,
            color: '#f0643b',
            fillColor: '#e2a856',
            fillOpacity: 0.88,
          })
            .addTo(m)
            .bindPopup(`<b>${item.title}</b><br/>${item.locationName || item.date}`)
        }
      } catch {
        // Offline / headless environment gracefully falls back to coordinate cards below
      }
    })()

    return () => {
      cancelled = true
      mapInstance?.remove()
    }
  }, [geoMemories])

  if (geoMemories.length === 0) {
    return (
      <div className="ae-card ae-empty">
        Add optional GPS coordinates when recording a ride or journey to pin locations on your local map.
      </div>
    )
  }

  return (
    <div className="ae-card" style={{ marginBottom: 12 }}>
      <div
        ref={mapEl}
        style={{
          width: '100%',
          height: 240,
          borderRadius: 14,
          overflow: 'hidden',
          background: 'var(--ae-card-2)',
        }}
      />
    </div>
  )
}

export default function MemoriesView() {
  const db = useAetherStore(s => s.db)
  const saveMemory = useAetherStore(s => s.saveMemory)
  const deleteMemory = useAetherStore(s => s.deleteMemory)
  const saveJournalEntry = useAetherStore(s => s.saveJournalEntry)
  const deleteJournalEntry = useAetherStore(s => s.deleteJournalEntry)

  const todayIso = getTodayIso()
  const [tab, setTab] = useState<'memories' | 'journey' | 'journal'>('memories')
  const [query, setQuery] = useState('')
  const [activeTag, setActiveTag] = useState<string>('all')

  // Memory / Ride Modal
  const [memModal, setMemModal] = useState(false)
  const [mKind, setMKind] = useState<'memory' | 'journey' | 'ride'>('memory')
  const [mDate, setMDate] = useState(todayIso)
  const [mTitle, setMTitle] = useState('')
  const [mDesc, setMDesc] = useState('')
  const [mLoc, setMLoc] = useState('')
  const [mLat, setMLat] = useState('')
  const [mLng, setMLng] = useState('')
  const [mTags, setMTags] = useState('')
  const [mPhotoIds, setMPhotoIds] = useState<string[]>([])
  const [mVehicle, setMVehicle] = useState('')
  const [mDistKm, setMDistKm] = useState('')

  // Journal Modal
  const [jModal, setJModal] = useState(false)
  const [jDate, setJDate] = useState(todayIso)
  const [jTitle, setJTitle] = useState('')
  const [jContent, setJContent] = useState('')
  const [jMood, setJMood] = useState<MoodLevel>(4)
  const [jEnergy, setJEnergy] = useState<MoodLevel>(4)
  const [jTags, setJTags] = useState('')

  const allTags = useMemo(() => {
    const s = new Set<string>()
    for (const m of db.memories) for (const t of m.tags) if (t) s.add(t)
    for (const j of db.journalEntries) for (const t of j.tags) if (t) s.add(t)
    return [...s]
  }, [db.memories, db.journalEntries])

  const filteredMemories = useMemo(() => {
    const q = query.trim().toLowerCase()
    return db.memories
      .filter(m => {
        if (tab === 'journey' && m.kind === 'memory') return false
        if (activeTag !== 'all' && !m.tags.includes(activeTag)) return false
        if (!q) return true
        return (
          m.title.toLowerCase().includes(q) ||
          m.description.toLowerCase().includes(q) ||
          m.locationName.toLowerCase().includes(q)
        )
      })
      .sort((a, b) => b.date.localeCompare(a.date))
  }, [db.memories, tab, activeTag, query])

  const filteredJournals = useMemo(() => {
    const q = query.trim().toLowerCase()
    return db.journalEntries
      .filter(j => {
        if (activeTag !== 'all' && !j.tags.includes(activeTag)) return false
        if (!q) return true
        return j.title.toLowerCase().includes(q) || j.content.toLowerCase().includes(q)
      })
      .sort((a, b) => b.date.localeCompare(a.date))
  }, [db.journalEntries, activeTag, query])

  const handlePhotoUpload = async (e: ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.currentTarget
    const files = Array.from(inputEl.files ?? [])
    for (const file of files) {
      const dataUrl = await compressImageFile(file, 1280, 0.82)
      const pid = genId('memp')
      await saveMemoryPhoto(pid, dataUrl)
      setMPhotoIds(prev => [...prev, pid])
    }
    try {
      inputEl.value = ''
    } catch {
      // Ignore reset on detached synthetic file input
    }
  }

  return (
    <div className="ae-page">
      <AetherPageHeader
        eyebrow="PERSONAL ARCHIVE & TIMELINE"
        title="Memories"
        subtitle="Encrypted local photo memories, ride journeys, and private journal entries."
        backTo="/aether/life"
        actions={
          tab === 'journal' ? (
            <button type="button" className="ae-btn ae-btn-primary ae-btn-sm" onClick={() => setJModal(true)}>
              + Journal Entry
            </button>
          ) : (
            <button
              type="button"
              className="ae-btn ae-btn-primary ae-btn-sm"
              onClick={() => {
                setMKind(tab === 'journey' ? 'ride' : 'memory')
                setMPhotoIds([])
                setMTitle('')
                setMDesc('')
                setMemModal(true)
              }}
            >
              + Add Memory
            </button>
          )
        }
      />

      {/* SCREEN 9 — SEGMENTED TABS: MEMORIES | JOURNEY | JOURNAL */}
      <div className="ae-seg-bar">
        {(
          [
            ['memories', 'Memories'],
            ['journey', 'Journey'],
            ['journal', `Journal (${db.journalEntries.length})`],
          ] as const
        ).map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            className={`ae-seg-pill ${tab === k ? 'active' : ''}`}
            onClick={() => setTab(k)}
          >
            {lbl}
          </button>
        ))}
      </div>

      {/* Search & Tag Filters */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 12, flexWrap: 'wrap' }}>
        <input
          className="ae-input"
          style={{ flex: '1 1 220px' }}
          placeholder="Search memories, places, or journal notes..."
          value={query}
          onChange={e => setQuery(e.target.value)}
        />
        {allTags.length > 0 && (
          <div style={{ display: 'flex', gap: 6, overflowX: 'auto' }}>
            <button
              type="button"
              className={`ae-chip ${activeTag === 'all' ? 'active' : ''}`}
              onClick={() => setActiveTag('all')}
            >
              All
            </button>
            {allTags.slice(0, 6).map(t => (
              <button
                key={t}
                type="button"
                className={`ae-chip ${activeTag === t ? 'active' : ''}`}
                onClick={() => setActiveTag(t)}
              >
                #{t}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* TAB 1 & 2 — MEMORIES & JOURNEY */}
      {tab !== 'journal' && (
        <div>
          {tab === 'journey' && <MemoryMapCard memories={filteredMemories} />}

          {filteredMemories.length === 0 ? (
            <div className="ae-card ae-empty">
              No {tab === 'journey' ? 'journeys or rides' : 'photo memories'} stored yet. Tap &ldquo;+ Add Memory&rdquo; to preserve milestones locally.
            </div>
          ) : (
            <div className="ae-grid-2">
              {filteredMemories.map(mem => (
                <div key={mem.id} className="ae-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                  {mem.photoIds[0] && <LocalVaultImage photoId={mem.photoIds[0]} height={200} />}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <div>
                      <div style={{ fontSize: '1.02rem', fontWeight: 700 }}>{mem.title}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--ae-ink-2)' }}>
                        {mem.date}
                        {mem.locationName ? ` · ${mem.locationName}` : ''}
                        {mem.photoIds.length > 0 ? ` · ${mem.photoIds.length} photo${mem.photoIds.length === 1 ? '' : 's'}` : ''}
                      </div>
                    </div>
                    <button type="button" className="ae-btn ae-btn-sm" onClick={() => void deleteMemory(mem.id)}>
                      ✕
                    </button>
                  </div>
                  {mem.description && (
                    <div style={{ fontSize: '0.82rem', color: 'var(--ae-ink-2)', lineHeight: 1.45 }}>
                      {mem.description}
                    </div>
                  )}
                  {mem.rideStats && (
                    <div className="ae-badge ae-badge-silver" style={{ alignSelf: 'flex-start' }}>
                      {mem.rideStats.vehicle} · {mem.rideStats.distanceKm} km
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TAB 3 — JOURNAL */}
      {tab === 'journal' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {filteredJournals.length === 0 ? (
            <div className="ae-card ae-empty">No journal reflections written yet. Tap &ldquo;+ Journal Entry&rdquo; to begin.</div>
          ) : (
            filteredJournals.map(j => (
              <div key={j.id} className="ae-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                  <div>
                    <strong style={{ fontSize: '0.98rem' }}>{j.title}</strong>
                    <div style={{ fontSize: '0.73rem', color: 'var(--ae-ink-2)' }}>
                      {j.date} · Mood {j.mood}/5 · Energy {j.energy}/5
                    </div>
                  </div>
                  <button type="button" className="ae-btn ae-btn-sm" onClick={() => deleteJournalEntry(j.id)}>
                    ✕
                  </button>
                </div>
                <div style={{ fontSize: '0.84rem', color: 'var(--ae-ink)', whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>
                  {j.content}
                </div>
              </div>
            ))
          )}
        </div>
      )}

      {/* ADD MEMORY / JOURNEY MODAL */}
      <AetherModal open={memModal} title="Save Memory / Ride" onClose={() => setMemModal(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="ae-grid-2" style={{ gap: 10 }}>
            <label className="ae-field">
              <span>Record Type</span>
              <select className="ae-select" value={mKind} onChange={e => setMKind(e.target.value as 'memory' | 'journey' | 'ride')}>
                <option value="memory">Memory</option>
                <option value="journey">Journey / Milestone</option>
                <option value="ride">Ride Log</option>
              </select>
            </label>
            <label className="ae-field">
              <span>Date</span>
              <input type="date" className="ae-input" value={mDate} onChange={e => setMDate(e.target.value)} />
            </label>
          </div>
          <label className="ae-field">
            <span>Title</span>
            <input className="ae-input" placeholder="Ladakh Ride / Sunset Summit" value={mTitle} onChange={e => setMTitle(e.target.value)} />
          </label>
          <label className="ae-field">
            <span>Story / Notes</span>
            <textarea className="ae-textarea" rows={3} value={mDesc} onChange={e => setMDesc(e.target.value)} />
          </label>
          <div className="ae-grid-3" style={{ gap: 8 }}>
            <label className="ae-field">
              <span>Place Name</span>
              <input className="ae-input" value={mLoc} onChange={e => setMLoc(e.target.value)} />
            </label>
            <label className="ae-field">
              <span>Lat (Optional)</span>
              <input className="ae-input" type="number" step="0.0001" value={mLat} onChange={e => setMLat(e.target.value)} />
            </label>
            <label className="ae-field">
              <span>Lng (Optional)</span>
              <input className="ae-input" type="number" step="0.0001" value={mLng} onChange={e => setMLng(e.target.value)} />
            </label>
          </div>

          {mKind === 'ride' && (
            <div className="ae-grid-2" style={{ gap: 10 }}>
              <label className="ae-field">
                <span>Machine / Vehicle</span>
                <input className="ae-input" placeholder="Interceptor 650" value={mVehicle} onChange={e => setMVehicle(e.target.value)} />
              </label>
              <label className="ae-field">
                <span>Distance (km)</span>
                <input className="ae-input" type="number" value={mDistKm} onChange={e => setMDistKm(e.target.value)} />
              </label>
            </div>
          )}

          <label className="ae-field">
            <span>Tags (comma separated)</span>
            <input className="ae-input" placeholder="ride, mountains, milestone" value={mTags} onChange={e => setMTags(e.target.value)} />
          </label>

          <label className="ae-btn" style={{ cursor: 'pointer' }}>
            + Attach Local Photos ({mPhotoIds.length} selected)
            <input type="file" accept="image/*" multiple style={{ display: 'none' }} onChange={e => void handlePhotoUpload(e)} />
          </label>

          <button
            type="button"
            className="ae-btn ae-btn-primary"
            onClick={() => {
              if (!mTitle.trim()) return
              saveMemory({
                date: mDate,
                title: mTitle,
                description: mDesc,
                kind: mKind,
                tags: mTags
                  .split(',')
                  .map(x => x.trim())
                  .filter(Boolean),
                photoIds: mPhotoIds,
                locationName: mLoc.trim(),
                lat: mLat ? Number(mLat) : null,
                lng: mLng ? Number(mLng) : null,
                rideStats:
                  mKind === 'ride'
                    ? {
                        vehicle: mVehicle || 'Motorcycle',
                        startPoint: '',
                        endPoint: mLoc,
                        distanceKm: Number(mDistKm) || 0,
                        durationMin: 0,
                      }
                    : null,
              })
              setMemModal(false)
            }}
          >
            Save to Local Vault
          </button>
        </div>
      </AetherModal>

      {/* ADD JOURNAL MODAL */}
      <AetherModal open={jModal} title="New Journal Entry" onClose={() => setJModal(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="ae-grid-3" style={{ gap: 8 }}>
            <label className="ae-field">
              <span>Date</span>
              <input type="date" className="ae-input" value={jDate} onChange={e => setJDate(e.target.value)} />
            </label>
            <label className="ae-field">
              <span>Mood (1–5)</span>
              <input type="number" min={1} max={5} className="ae-input" value={jMood} onChange={e => setJMood(Math.max(1, Math.min(5, Number(e.target.value) || 4)) as MoodLevel)} />
            </label>
            <label className="ae-field">
              <span>Energy (1–5)</span>
              <input type="number" min={1} max={5} className="ae-input" value={jEnergy} onChange={e => setJEnergy(Math.max(1, Math.min(5, Number(e.target.value) || 4)) as MoodLevel)} />
            </label>
          </div>
          <label className="ae-field">
            <span>Headline</span>
            <input className="ae-input" value={jTitle} onChange={e => setJTitle(e.target.value)} />
          </label>
          <label className="ae-field">
            <span>Reflection</span>
            <textarea className="ae-textarea" rows={5} value={jContent} onChange={e => setJContent(e.target.value)} />
          </label>
          <label className="ae-field">
            <span>Tags</span>
            <input className="ae-input" value={jTags} onChange={e => setJTags(e.target.value)} />
          </label>
          <button
            type="button"
            className="ae-btn ae-btn-primary"
            onClick={() => {
              if (!jTitle.trim()) return
              saveJournalEntry({
                date: jDate,
                title: jTitle,
                content: jContent,
                mood: jMood,
                energy: jEnergy,
                tags: jTags
                  .split(',')
                  .map(x => x.trim())
                  .filter(Boolean),
              })
              setJTitle('')
              setJContent('')
              setJModal(false)
            }}
          >
            Save Journal Reflection
          </button>
        </div>
      </AetherModal>
    </div>
  )
}
