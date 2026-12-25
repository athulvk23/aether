import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { effectiveRoutines } from '../lib/history.js'
import { useAetherStore } from '../database/useAetherStore.ts'
import { formatMinor } from '../database/financeEngine.ts'
import { getTodayIso, isoDateOffset, type GymWorkoutSummary } from '../database/lifeScoreEngine.ts'
import { AetherModal, AetherPageHeader } from './AetherUI.tsx'

type EventKind = 'task' | 'habit' | 'goal' | 'study' | 'gym' | 'bill' | 'network' | 'reminder'

interface UnifiedEvent {
  id: string
  date: string
  time?: string | null
  title: string
  kind: EventKind
  color: string
  route: string
  done?: boolean
  remId?: string
}

export default function UnifiedCalendarView() {
  const nav = useNavigate()
  const db = useAetherStore(s => s.db)
  const saveReminder = useAetherStore(s => s.saveReminder)
  const toggleReminder = useAetherStore(s => s.toggleReminder)
  const deleteReminder = useAetherStore(s => s.deleteReminder)

  const gymState = useStore((s: { S: { workouts?: GymWorkoutSummary[] } }) => s.S)
  const gymWorkouts = useMemo(
    () => (Array.isArray(gymState?.workouts) ? gymState.workouts : []),
    [gymState?.workouts]
  )

  const todayIso = getTodayIso()
  const [viewMode, setViewMode] = useState<'month' | 'week' | 'day' | 'agenda'>('month')
  const [kindFilter, setKindFilter] = useState<'all' | EventKind>('all')
  const [selectedDate, setSelectedDate] = useState(todayIso)
  const [monthOffset, setMonthOffset] = useState(0)

  const [remModal, setRemModal] = useState(false)
  const [remTitle, setRemTitle] = useState('')
  const [remTime, setRemTime] = useState('')
  const [remCategory, setRemCategory] = useState('Personal')

  const getEventsForDate = useMemo(() => {
    return (dateIso: string): UnifiedEvent[] => {
      const list: UnifiedEvent[] = []
      const cur = db.profile.currency

      for (const t of db.tasks) {
        if (t.dueDate === dateIso) {
          list.push({
            id: `tsk-${t.id}`,
            date: dateIso,
            time: t.dueTime,
            title: `Task: ${t.title}`,
            kind: 'task',
            color: '#38bdf8',
            route: '/aether/tasks',
            done: t.completed,
          })
        }
      }

      const doneHabits = db.habits.filter(h => h.logs[dateIso] === 'done')
      if (doneHabits.length > 0) {
        list.push({
          id: `hab-${dateIso}`,
          date: dateIso,
          title: `${doneHabits.length} habit${doneHabits.length === 1 ? '' : 's'} completed`,
          kind: 'habit',
          color: '#22c55e',
          route: '/aether/habits',
          done: true,
        })
      }

      for (const g of db.goals) {
        if (g.deadline === dateIso) {
          list.push({
            id: `gol-${g.id}`,
            date: dateIso,
            title: `Goal Deadline: ${g.title}`,
            kind: 'goal',
            color: '#f59e0b',
            route: '/aether/goals',
          })
        }
      }

      for (const b of db.wealth.bills) {
        if (!b.paid && b.dueDate === dateIso) {
          list.push({
            id: `bil-${b.id}`,
            date: dateIso,
            title: `Bill Due: ${b.title} (${formatMinor(b.amountMinor, cur)})`,
            kind: 'bill',
            color: '#f43f5e',
            route: '/aether/finance',
          })
        }
      }

      for (const s of db.studySessions) {
        if (s.date === dateIso) {
          list.push({
            id: `std-${s.id}`,
            date: dateIso,
            title: `Study: ${s.topic} (${s.durationMinutes}m)`,
            kind: 'study',
            color: '#a855f7',
            route: '/aether/learning',
            done: true,
          })
        }
      }

      for (const w of gymWorkouts) {
        if (w.d === dateIso) {
          list.push({
            id: `gym-w-${w.id ?? w.start ?? w.d}`,
            date: dateIso,
            title: `Workout: ${w.name || 'Training Session'}`,
            kind: 'gym',
            color: '#10b981',
            route: '/history',
            done: true,
          })
        }
      }

      if (dateIso >= todayIso && !gymWorkouts.some(w => w.d === dateIso)) {
        try {
          const planned = effectiveRoutines(gymState, dateIso) as Array<{ id: string; name: string }>
          for (const pr of planned) {
            list.push({
              id: `gym-p-${dateIso}-${pr.id}`,
              date: dateIso,
              title: `Scheduled Gym: ${pr.name}`,
              kind: 'gym',
              color: '#f0643b',
              route: '/plan',
            })
          }
        } catch {
          // Safe fallback
        }
      }

      for (const c of db.contacts) {
        if (c.followUpDate === dateIso) {
          list.push({
            id: `net-f-${c.id}`,
            date: dateIso,
            title: `Follow Up: ${c.name}`,
            kind: 'network',
            color: '#ec4899',
            route: '/aether/network',
          })
        }
        if (c.birthday && c.birthday.slice(-5) === dateIso.slice(5)) {
          list.push({
            id: `net-b-${c.id}`,
            date: dateIso,
            title: `Birthday: ${c.name}`,
            kind: 'network',
            color: '#f472b6',
            route: '/aether/network',
          })
        }
      }

      for (const r of db.reminders) {
        if (r.date === dateIso) {
          list.push({
            id: `rem-${r.id}`,
            date: dateIso,
            time: r.time,
            title: r.title,
            kind: 'reminder',
            color: '#cbd5e1',
            route: '/aether/calendar',
            done: r.done,
            remId: r.id,
          })
        }
      }

      return kindFilter === 'all' ? list : list.filter(x => x.kind === kindFilter)
    }
  }, [db, gymWorkouts, gymState, todayIso, kindFilter])

  // Month grid calculation
  const monthMeta = useMemo(() => {
    const base = new Date(todayIso + 'T12:00:00')
    const view = new Date(base.getFullYear(), base.getMonth() + monthOffset, 1, 12)
    const year = view.getFullYear()
    const month = view.getMonth()
    const label = view.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    const startDow = (new Date(year, month, 1).getDay() + 6) % 7
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const cells: Array<string | null> = Array.from({ length: startDow }, () => null)
    for (let d = 1; d <= daysInMonth; d++) {
      cells.push(`${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`)
    }
    return { label, cells }
  }, [todayIso, monthOffset])

  const weekDays = useMemo(() => {
    const d = new Date(selectedDate + 'T12:00:00')
    const offset = (d.getDay() + 6) % 7
    const mon = isoDateOffset(selectedDate, -offset)
    return Array.from({ length: 7 }, (_, i) => isoDateOffset(mon, i))
  }, [selectedDate])

  const agendaDays = useMemo(
    () => Array.from({ length: 21 }, (_, i) => isoDateOffset(todayIso, i)),
    [todayIso]
  )

  const selectedEvents = getEventsForDate(selectedDate)

  return (
    <div className="ae-page">
      <AetherPageHeader
        eyebrow="UNIFIED TEMPORAL MATRIX"
        title="Unified Calendar"
        subtitle="Tasks, Habits, Goals, Protected Gym, Learning, Bills, Network & Reminders."
        backTo="/aether/life"
        actions={
          <button type="button" className="ae-btn ae-btn-primary ae-btn-sm" onClick={() => setRemModal(true)}>
            + Event / Reminder
          </button>
        }
      />

      <div className="ae-seg-bar">
        {(
          [
            ['month', 'Month'],
            ['week', 'Week'],
            ['day', 'Day'],
            ['agenda', 'Agenda'],
          ] as const
        ).map(([m, lbl]) => (
          <button
            key={m}
            type="button"
            className={`ae-seg-pill ${viewMode === m ? 'active' : ''}`}
            onClick={() => setViewMode(m)}
          >
            {lbl}
          </button>
        ))}
      </div>

      {/* Category Filter Chips */}
      <div className="ae-tabs">
        {(['all', 'task', 'gym', 'bill', 'goal', 'study', 'habit', 'network', 'reminder'] as const).map(k => (
          <button
            key={k}
            type="button"
            className={`ae-chip ${kindFilter === k ? 'active' : ''}`}
            onClick={() => setKindFilter(k)}
          >
            {k.toUpperCase()}
          </button>
        ))}
      </div>

      {viewMode === 'month' && (
        <div className="ae-card" style={{ marginBottom: 14 }}>
          <div className="ae-card-head">
            <button type="button" className="ae-btn ae-btn-sm" onClick={() => setMonthOffset(o => o - 1)}>
              ←
            </button>
            <strong>{monthMeta.label}</strong>
            <button type="button" className="ae-btn ae-btn-sm" onClick={() => setMonthOffset(o => o + 1)}>
              →
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4, textAlign: 'center', fontSize: '0.7rem', color: 'var(--ae-ink-2)', marginBottom: 6 }}>
            {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(d => (
              <span key={d}>{d}</span>
            ))}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 5 }}>
            {monthMeta.cells.map((iso, idx) => {
              if (!iso) return <div key={`empty-${idx}`} />
              const evs = getEventsForDate(iso)
              const active = iso === selectedDate
              const isToday = iso === todayIso
              return (
                <button
                  key={iso}
                  type="button"
                  onClick={() => setSelectedDate(iso)}
                  style={{
                    minHeight: 48,
                    borderRadius: 10,
                    border: active
                      ? '1.5px solid var(--ae-acc-2)'
                      : isToday
                        ? '1px solid var(--ae-border-silver)'
                        : '1px solid var(--ae-border)',
                    background: active ? 'var(--ae-acc-soft)' : 'var(--ae-card-2)',
                    color: 'var(--ae-ink)',
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: 4,
                    cursor: 'pointer',
                    padding: 4,
                  }}
                >
                  <span style={{ fontSize: '0.78rem', fontWeight: isToday || active ? 750 : 500 }}>
                    {Number(iso.slice(8))}
                  </span>
                  <div style={{ display: 'flex', gap: 2 }}>
                    {evs.slice(0, 3).map(e => (
                      <span key={e.id} style={{ width: 5, height: 5, borderRadius: '50%', background: e.color }} />
                    ))}
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      )}

      {viewMode === 'week' && (
        <div className="ae-week-strip">
          {weekDays.map(iso => {
            const d = new Date(iso + 'T12:00:00')
            return (
              <button
                key={iso}
                type="button"
                className={`ae-day-pill ${selectedDate === iso ? 'active' : ''}`}
                onClick={() => setSelectedDate(iso)}
              >
                <span className="dow">{d.toLocaleDateString('en-US', { weekday: 'short' })}</span>
                <span className="dom">{Number(iso.slice(8))}</span>
              </button>
            )
          })}
        </div>
      )}

      {viewMode === 'agenda' ? (
        <div className="ae-card">
          <h3 className="ae-card-title" style={{ marginBottom: 10 }}>Upcoming 21-Day Agenda</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {agendaDays.flatMap(d => getEventsForDate(d)).length === 0 ? (
              <div className="ae-empty">No scheduled events across the next 21 days.</div>
            ) : (
              agendaDays.flatMap(d =>
                getEventsForDate(d).map(ev => (
                  <div
                    key={ev.id}
                    className="ae-card-soft ae-card-interactive"
                    onClick={() => nav(ev.route)}
                    style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderLeft: `3px solid ${ev.color}` }}
                  >
                    <div>
                      <div style={{ fontWeight: 650, fontSize: '0.87rem' }}>{ev.title}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--ae-ink-2)' }}>
                        {ev.date} {ev.time ? `· ${ev.time}` : ''}
                      </div>
                    </div>
                    <span className="ae-badge">{ev.kind.toUpperCase()}</span>
                  </div>
                ))
              )
            )}
          </div>
        </div>
      ) : (
        <div className="ae-card">
          <div className="ae-card-head">
            <h3 className="ae-card-title">Records on {selectedDate}</h3>
            <span className="ae-badge">{selectedEvents.length} item(s)</span>
          </div>
          {selectedEvents.length === 0 ? (
            <div className="ae-empty">No events or deadlines on {selectedDate}.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {selectedEvents.map(ev => (
                <div
                  key={ev.id}
                  className="ae-card-soft"
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, borderLeft: `3px solid ${ev.color}` }}
                >
                  <div onClick={() => nav(ev.route)} style={{ cursor: 'pointer', flex: 1 }}>
                    <div style={{ fontWeight: 650, fontSize: '0.88rem', textDecoration: ev.done ? 'line-through' : 'none' }}>
                      {ev.title}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--ae-ink-2)' }}>
                      {ev.kind.toUpperCase()} {ev.time ? `· ${ev.time}` : '· Tap to open source'}
                    </div>
                  </div>
                  {ev.remId && (
                    <div style={{ display: 'flex', gap: 6 }}>
                      <button type="button" className="ae-btn ae-btn-sm" onClick={() => toggleReminder(ev.remId!)}>
                        {ev.done ? 'Undo' : 'Done'}
                      </button>
                      <button type="button" className="ae-btn ae-btn-sm" onClick={() => deleteReminder(ev.remId!)}>
                        ✕
                      </button>
                    </div>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      <AetherModal open={remModal} title={`Add Event on ${selectedDate}`} onClose={() => setRemModal(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label className="ae-field">
            <span>Event Title</span>
            <input className="ae-input" value={remTitle} onChange={e => setRemTitle(e.target.value)} />
          </label>
          <div className="ae-grid-2" style={{ gap: 10 }}>
            <label className="ae-field">
              <span>Time (Optional)</span>
              <input type="time" className="ae-input" value={remTime} onChange={e => setRemTime(e.target.value)} />
            </label>
            <label className="ae-field">
              <span>Category</span>
              <input className="ae-input" value={remCategory} onChange={e => setRemCategory(e.target.value)} />
            </label>
          </div>
          <button
            type="button"
            className="ae-btn ae-btn-primary"
            onClick={() => {
              if (!remTitle.trim()) return
              saveReminder({
                date: selectedDate,
                time: remTime || null,
                title: remTitle,
                category: remCategory,
                done: false,
              })
              setRemTitle('')
              setRemModal(false)
            }}
          >
            Save Event
          </button>
        </div>
      </AetherModal>
    </div>
  )
}
