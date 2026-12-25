import { useMemo, useState } from 'react'
import { useAetherStore } from '../database/useAetherStore.ts'
import type { JournalEntry, MoodLevel } from '../database/types.ts'
import { getTodayIso } from '../database/lifeScoreEngine.ts'
import { AetherIcon } from './AetherIcons.tsx'
import { AetherModal, AetherPageHeader } from './AetherUI.tsx'

const MOOD_LABELS: Record<MoodLevel, { label: string; color: string }> = {
  1: { label: '1 · Drained', color: '#ef4444' },
  2: { label: '2 · Low', color: '#f97316' },
  3: { label: '3 · Steady', color: '#eab308' },
  4: { label: '4 · Strong', color: '#3b82f6' },
  5: { label: '5 · Peak Aura', color: '#22c55e' },
}

/** Lightweight safe Markdown block renderer (headings, bold, bullets, code) */
function SimpleMarkdown({ text }: { text: string }) {
  const lines = text.split('\n')
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 5, fontSize: '0.88rem', lineHeight: 1.55 }}>
      {lines.map((line, i) => {
        if (line.startsWith('### ')) {
          return <h4 key={i} style={{ margin: '6px 0 2px', fontSize: '0.95rem' }}>{line.slice(4)}</h4>
        }
        if (line.startsWith('## ')) {
          return <h3 key={i} style={{ margin: '8px 0 2px', fontSize: '1.04rem' }}>{line.slice(3)}</h3>
        }
        if (line.startsWith('# ')) {
          return <h2 key={i} style={{ margin: '8px 0 2px', fontSize: '1.14rem' }}>{line.slice(2)}</h2>
        }
        if (line.startsWith('- ') || line.startsWith('* ')) {
          return <div key={i} style={{ paddingLeft: 12 }}>• {line.slice(2)}</div>
        }
        if (!line.trim()) {
          return <div key={i} style={{ height: 4 }} />
        }
        return <div key={i}>{line}</div>
      })}
    </div>
  )
}

export default function PersonalJournalView() {
  const entries = useAetherStore(s => s.db.journalEntries)
  const saveJournalEntry = useAetherStore(s => s.saveJournalEntry)
  const deleteJournalEntry = useAetherStore(s => s.deleteJournalEntry)

  const todayIso = getTodayIso()
  const [viewMode, setViewMode] = useState<'feed' | 'calendar'>('feed')
  const [query, setQuery] = useState('')
  const [activeTag, setActiveTag] = useState<string>('all')
  const [calMonthOffset, setCalMonthOffset] = useState(0)
  const [selectedCalDate, setSelectedCalDate] = useState(todayIso)

  // Modal state
  const [modalOpen, setModalOpen] = useState(false)
  const [previewMd, setPreviewMd] = useState(false)
  const [editId, setEditId] = useState<string | undefined>(undefined)
  const [date, setDate] = useState(todayIso)
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [mood, setMood] = useState<MoodLevel>(4)
  const [energy, setEnergy] = useState<MoodLevel>(4)
  const [tagsStr, setTagsStr] = useState('')

  const allTags = useMemo(() => {
    const s = new Set<string>()
    for (const e of entries) for (const t of e.tags) s.add(t)
    return [...s].sort()
  }, [entries])

  const filteredEntries = useMemo(() => {
    const q = query.trim().toLowerCase()
    return entries
      .filter(e => {
        if (viewMode === 'calendar' && e.date !== selectedCalDate) return false
        if (activeTag !== 'all' && !e.tags.includes(activeTag)) return false
        if (!q) return true
        return (
          e.title.toLowerCase().includes(q) ||
          e.content.toLowerCase().includes(q) ||
          e.tags.some(t => t.toLowerCase().includes(q))
        )
      })
      .sort((a, b) => b.date.localeCompare(a.date) || b.updatedAt - a.updatedAt)
  }, [entries, viewMode, selectedCalDate, activeTag, query])

  const openCreate = (presetDate?: string) => {
    setEditId(undefined)
    setDate(presetDate ?? todayIso)
    setTitle('')
    setContent('')
    setMood(4)
    setEnergy(4)
    setTagsStr('')
    setPreviewMd(false)
    setModalOpen(true)
  }

  const openEdit = (e: JournalEntry) => {
    setEditId(e.id)
    setDate(e.date)
    setTitle(e.title)
    setContent(e.content)
    setMood(e.mood)
    setEnergy(e.energy)
    setTagsStr(e.tags.join(', '))
    setPreviewMd(false)
    setModalOpen(true)
  }

  const handleSave = () => {
    if (!title.trim() && !content.trim()) return
    saveJournalEntry({
      id: editId,
      date,
      title: title.trim() || `Reflection · ${date}`,
      content,
      mood,
      energy,
      tags: tagsStr
        .split(',')
        .map(t => t.trim())
        .filter(Boolean),
    })
    setModalOpen(false)
  }

  const calData = useMemo(() => {
    const base = new Date()
    const first = new Date(base.getFullYear(), base.getMonth() + calMonthOffset, 1)
    const year = first.getFullYear()
    const month = first.getMonth()
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const startPad = (first.getDay() + 6) % 7
    const label = first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    const cells: Array<{ iso: string | null; day: number; mood: MoodLevel | null }> = []
    for (let i = 0; i < startPad; i++) cells.push({ iso: null, day: 0, mood: null })
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      const found = entries.find(e => e.date === iso)
      cells.push({ iso, day: d, mood: found?.mood ?? null })
    }
    return { label, cells }
  }, [entries, calMonthOffset])

  return (
    <div className="ae-page">
      <AetherPageHeader
        eyebrow="PRIVATE SANCTUM"
        title="Personal Journal"
        subtitle="Encrypted-at-rest mindset: 100% local Markdown reflections, mood telemetry, and tags."
        backTo="/aether/life"
        actions={
          <button
            type="button"
            className="ae-btn ae-btn-primary"
            onClick={() => openCreate(viewMode === 'calendar' ? selectedCalDate : todayIso)}
          >
            <AetherIcon name="plus" size={16} /> Write Entry
          </button>
        }
      />

      {/* Search & Mode Controls */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 14 }}>
        <div style={{ flex: 1, minWidth: 210 }}>
          <input
            className="ae-input"
            placeholder="Search journal titles, thoughts, or tags..."
            value={query}
            onChange={e => setQuery(e.target.value)}
          />
        </div>
        <button
          type="button"
          className={`ae-btn ${viewMode === 'feed' ? 'ae-btn-primary' : ''}`}
          onClick={() => setViewMode('feed')}
        >
          Feed
        </button>
        <button
          type="button"
          className={`ae-btn ${viewMode === 'calendar' ? 'ae-btn-primary' : ''}`}
          onClick={() => setViewMode('calendar')}
        >
          Calendar
        </button>
      </div>

      {allTags.length > 0 && (
        <div className="ae-tabs">
          <button
            type="button"
            className={`ae-tab ${activeTag === 'all' ? 'active' : ''}`}
            onClick={() => setActiveTag('all')}
          >
            All Tags
          </button>
          {allTags.map(t => (
            <button
              key={t}
              type="button"
              className={`ae-tab ${activeTag === t ? 'active' : ''}`}
              onClick={() => setActiveTag(t)}
            >
              #{t}
            </button>
          ))}
        </div>
      )}

      {viewMode === 'calendar' && (
        <div className="ae-card" style={{ marginBottom: 14 }}>
          <div className="ae-card-head">
            <button type="button" className="ae-icon-btn" onClick={() => setCalMonthOffset(m => m - 1)}>
              <AetherIcon name="chevronLeft" size={16} />
            </button>
            <strong>{calData.label}</strong>
            <button type="button" className="ae-icon-btn" onClick={() => setCalMonthOffset(m => m + 1)}>
              <AetherIcon name="chevronRight" size={16} />
            </button>
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 6, textAlign: 'center' }}>
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => (
              <div key={d} style={{ fontSize: '0.72rem', color: 'var(--ae-ink-2)' }}>{d}</div>
            ))}
            {calData.cells.map((c, idx) =>
              c.iso === null ? (
                <div key={`pad-${idx}`} />
              ) : (
                <button
                  key={c.iso}
                  type="button"
                  onClick={() => setSelectedCalDate(c.iso!)}
                  style={{
                    padding: '8px 4px',
                    borderRadius: 10,
                    border: c.iso === selectedCalDate ? '1px solid var(--ae-acc)' : '1px solid var(--ae-border)',
                    background: c.iso === selectedCalDate ? 'var(--ae-acc-soft)' : 'var(--ae-card-2)',
                    color: 'var(--ae-ink)',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  <span style={{ fontSize: '0.82rem' }}>{c.day}</span>
                  {c.mood !== null && (
                    <span
                      style={{
                        width: 7,
                        height: 7,
                        borderRadius: '50%',
                        background: MOOD_LABELS[c.mood].color,
                      }}
                    />
                  )}
                </button>
              )
            )}
          </div>
        </div>
      )}

      {filteredEntries.length === 0 ? (
        <div className="ae-card ae-empty">
          No journal entries match this view. Your thoughts remain strictly local on this device.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {filteredEntries.map(e => (
            <div key={e.id} className="ae-card">
              <div className="ae-card-head">
                <div>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginBottom: 4 }}>
                    <span className="ae-badge">{e.date}</span>
                    <span
                      className="ae-badge"
                      style={{ borderColor: MOOD_LABELS[e.mood].color, color: MOOD_LABELS[e.mood].color }}
                    >
                      Mood {MOOD_LABELS[e.mood].label}
                    </span>
                    <span className="ae-badge">Energy {e.energy}/5</span>
                    {e.tags.map(tg => (
                      <span key={tg} className="ae-badge ae-badge-acc">
                        #{tg}
                      </span>
                    ))}
                  </div>
                  <h2 style={{ margin: 0, fontSize: '1.08rem', fontWeight: 650 }}>{e.title}</h2>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" className="ae-icon-btn" onClick={() => openEdit(e)} aria-label="Edit entry">
                    <AetherIcon name="edit" size={14} />
                  </button>
                  <button
                    type="button"
                    className="ae-icon-btn"
                    onClick={() => deleteJournalEntry(e.id)}
                    aria-label="Delete entry"
                  >
                    <AetherIcon name="trash" size={14} />
                  </button>
                </div>
              </div>
              <SimpleMarkdown text={e.content} />
            </div>
          ))}
        </div>
      )}

      {/* Entry Modal */}
      <AetherModal
        open={modalOpen}
        title={editId ? 'Edit Journal Entry' : 'New Journal Entry'}
        onClose={() => setModalOpen(false)}
      >
        <div className="ae-grid-2">
          <div className="ae-field">
            <label className="ae-field-label">Date</label>
            <input className="ae-input" type="date" value={date} onChange={e => setDate(e.target.value)} />
          </div>
          <div className="ae-field">
            <label className="ae-field-label">Tags (comma-separated)</label>
            <input
              className="ae-input"
              value={tagsStr}
              onChange={e => setTagsStr(e.target.value)}
              placeholder="gratitude, training, clarity"
            />
          </div>
        </div>
        <div className="ae-field">
          <label className="ae-field-label">Title</label>
          <input
            className="ae-input"
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder="Headline of today's chapter..."
            autoFocus
          />
        </div>
        <div className="ae-grid-2">
          <div className="ae-field">
            <label className="ae-field-label">Mood (1–5)</label>
            <select
              className="ae-select"
              value={mood}
              onChange={e => setMood(Number(e.target.value) as MoodLevel)}
            >
              {([1, 2, 3, 4, 5] as const).map(lv => (
                <option key={lv} value={lv}>
                  {MOOD_LABELS[lv].label}
                </option>
              ))}
            </select>
          </div>
          <div className="ae-field">
            <label className="ae-field-label">Energy Level ({energy}/5)</label>
            <input
              type="range"
              min={1}
              max={5}
              value={energy}
              onChange={e => setEnergy(Number(e.target.value) as MoodLevel)}
            />
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
          <span className="ae-field-label">Markdown Entry (# Heading, - Bullet)</span>
          <button type="button" className="ae-btn ae-btn-sm" onClick={() => setPreviewMd(p => !p)}>
            {previewMd ? 'Edit Raw' : 'Preview Markdown'}
          </button>
        </div>

        {previewMd ? (
          <div style={{ background: 'var(--ae-card-2)', padding: 12, borderRadius: 11, minHeight: 140, marginBottom: 12 }}>
            <SimpleMarkdown text={content || '*Nothing written yet*'} />
          </div>
        ) : (
          <div className="ae-field">
            <textarea
              className="ae-textarea"
              style={{ minHeight: 150 }}
              value={content}
              onChange={e => setContent(e.target.value)}
              placeholder="# Evening Reflection&#10;- Wins today&#10;- Lessons learned..."
            />
          </div>
        )}

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="ae-btn" onClick={() => setModalOpen(false)}>
            Cancel
          </button>
          <button type="button" className="ae-btn ae-btn-primary" onClick={handleSave}>
            Save Locally
          </button>
        </div>
      </AetherModal>
    </div>
  )
}
