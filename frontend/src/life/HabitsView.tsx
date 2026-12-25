import { useMemo, useState } from 'react'
import { useAetherStore } from '../database/useAetherStore.ts'
import type { Habit, HabitCategory, HabitFrequency } from '../database/types.ts'
import {
  buildHabitHeatmap,
  computeHabitStreak,
  getTodayIso,
  isHabitScheduledOn,
  isoDateOffset,
} from '../database/lifeScoreEngine.ts'
import { AetherIcon } from './AetherIcons.tsx'
import { AetherModal, AetherPageHeader } from './AetherUI.tsx'

const HABIT_CATEGORIES: Array<{ value: HabitCategory; label: string }> = [
  { value: 'morning', label: 'Morning Routine' },
  { value: 'gym', label: 'Gym & Fitness' },
  { value: 'study', label: 'Study & Deep Work' },
  { value: 'nutrition', label: 'Nutrition & Hydration' },
  { value: 'personal', label: 'Personal Discipline' },
  { value: 'custom', label: 'Custom Habit' },
]

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat']

export default function HabitsView() {
  const habits = useAetherStore(s => s.db.habits)
  const saveHabit = useAetherStore(s => s.saveHabit)
  const setHabitStatus = useAetherStore(s => s.setHabitStatus)
  const deleteHabit = useAetherStore(s => s.deleteHabit)

  const todayIso = getTodayIso()
  const [viewMode, setViewMode] = useState<'today' | 'weekly' | 'monthly'>('today')
  const [catFilter, setCatFilter] = useState<'all' | HabitCategory>('all')

  // Editor modal state
  const [modalOpen, setModalOpen] = useState(false)
  const [editId, setEditId] = useState<string | undefined>(undefined)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState<HabitCategory>('morning')
  const [frequency, setFrequency] = useState<HabitFrequency>('daily')
  const [targetDaysPerWeek, setTargetDaysPerWeek] = useState(5)
  const [customDays, setCustomDays] = useState<number[]>([1, 2, 3, 4, 5])
  const [reminderTime, setReminderTime] = useState('')
  const [color, setColor] = useState('#7c5cff')

  const openCreate = () => {
    setEditId(undefined)
    setTitle('')
    setDescription('')
    setCategory('morning')
    setFrequency('daily')
    setTargetDaysPerWeek(5)
    setCustomDays([1, 2, 3, 4, 5])
    setReminderTime('')
    setColor('#7c5cff')
    setModalOpen(true)
  }

  const openEdit = (h: Habit) => {
    setEditId(h.id)
    setTitle(h.title)
    setDescription(h.description)
    setCategory(h.category)
    setFrequency(h.frequency)
    setTargetDaysPerWeek(h.targetDaysPerWeek)
    setCustomDays(h.customDays)
    setReminderTime(h.reminderTime ?? '')
    setColor(h.color)
    setModalOpen(true)
  }

  const handleSave = () => {
    if (!title.trim()) return
    saveHabit({
      id: editId,
      title,
      description,
      category,
      frequency,
      targetDaysPerWeek,
      customDays,
      reminderTime: reminderTime || null,
      color,
    })
    setModalOpen(false)
  }

  const activeHabits = useMemo(
    () => habits.filter(h => !h.archived && (catFilter === 'all' || h.category === catFilter)),
    [habits, catFilter]
  )

  const heatmap = useMemo(() => buildHabitHeatmap(habits, todayIso, 24), [habits, todayIso])

  const stats = useMemo(() => {
    const allActive = habits.filter(h => !h.archived)
    let totalCompletions = 0
    let totalMissed = 0
    let maxStreak = 0
    for (const h of allActive) {
      for (const v of Object.values(h.logs)) {
        if (v === 'done') totalCompletions++
        else if (v === 'missed') totalMissed++
      }
      const st = computeHabitStreak(h, todayIso)
      if (st.best > maxStreak) maxStreak = st.best
    }
    const dueToday = allActive.filter(h => h.logs[todayIso] === 'done' || isHabitScheduledOn(h, todayIso)).length
    const doneToday = allActive.filter(h => h.logs[todayIso] === 'done').length
    return { totalCompletions, totalMissed, maxStreak, dueToday, doneToday }
  }, [habits, todayIso])

  const last7Days = useMemo(
    () => Array.from({ length: 7 }, (_, i) => isoDateOffset(todayIso, -(6 - i))),
    [todayIso]
  )

  const last30Days = useMemo(
    () => Array.from({ length: 30 }, (_, i) => isoDateOffset(todayIso, -(29 - i))),
    [todayIso]
  )

  const cycleStatus = (h: Habit, dateIso: string) => {
    const cur = h.logs[dateIso]
    if (!cur) setHabitStatus(h.id, dateIso, 'done')
    else if (cur === 'done') setHabitStatus(h.id, dateIso, 'missed')
    else setHabitStatus(h.id, dateIso, null)
  }

  return (
    <div className="ae-page">
      <AetherPageHeader
        eyebrow="DISCIPLINE ENGINE"
        title="Habit Architecture"
        subtitle="Build compounding daily rituals with streak telemetry and contribution heatmaps."
        backTo="/aether/life"
        actions={
          <button type="button" className="ae-btn ae-btn-primary" onClick={openCreate}>
            <AetherIcon name="plus" size={16} /> New Habit
          </button>
        }
      />

      {/* Statistics Strip */}
      <div className="ae-grid-4" style={{ marginBottom: 14 }}>
        <div className="ae-card">
          <div className="ae-stat-val">
            {stats.doneToday}/{stats.dueToday}
          </div>
          <div className="ae-stat-lbl">Completed Today</div>
        </div>
        <div className="ae-card">
          <div className="ae-stat-val">{stats.maxStreak}d</div>
          <div className="ae-stat-lbl">Longest Habit Streak</div>
        </div>
        <div className="ae-card">
          <div className="ae-stat-val">{stats.totalCompletions}</div>
          <div className="ae-stat-lbl">Total Check-ins</div>
        </div>
        <div className="ae-card">
          <div className="ae-stat-val">{stats.totalMissed}</div>
          <div className="ae-stat-lbl">Logged Misses</div>
        </div>
      </div>

      {/* GitHub-style Contribution Heatmap */}
      <div className="ae-card" style={{ marginBottom: 16 }}>
        <div className="ae-card-head">
          <h2 className="ae-card-title">
            <AetherIcon name="flame" size={17} style={{ color: 'var(--ae-acc)' }} />
            <span>Contribution Heatmap (Last 24 Weeks)</span>
          </h2>
          <div style={{ display: 'flex', alignItems: 'center', gap: 4, fontSize: '0.7rem', color: 'var(--ae-ink-2)' }}>
            <span>Less</span>
            {[0, 1, 2, 3, 4].map(lv => (
              <span key={lv} className="ae-heat-cell" data-lv={lv} />
            ))}
            <span>More</span>
          </div>
        </div>
        <div className="ae-heatmap-wrap">
          <div className="ae-heatmap-grid">
            {heatmap.map(cell => (
              <div
                key={cell.date}
                className="ae-heat-cell"
                data-lv={cell.level}
                title={`${cell.date}: ${cell.doneCount}/${cell.scheduledCount} habits completed`}
              />
            ))}
          </div>
        </div>
      </div>

      {/* View & Category Controls */}
      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <div className="ae-tabs">
          <button
            type="button"
            className={`ae-tab ${viewMode === 'today' ? 'active' : ''}`}
            onClick={() => setViewMode('today')}
          >
            Today &amp; Streaks
          </button>
          <button
            type="button"
            className={`ae-tab ${viewMode === 'weekly' ? 'active' : ''}`}
            onClick={() => setViewMode('weekly')}
          >
            Weekly Matrix
          </button>
          <button
            type="button"
            className={`ae-tab ${viewMode === 'monthly' ? 'active' : ''}`}
            onClick={() => setViewMode('monthly')}
          >
            Monthly (30d)
          </button>
        </div>

        <div className="ae-tabs">
          <button
            type="button"
            className={`ae-tab ${catFilter === 'all' ? 'active' : ''}`}
            onClick={() => setCatFilter('all')}
          >
            All
          </button>
          {HABIT_CATEGORIES.map(c => (
            <button
              key={c.value}
              type="button"
              className={`ae-tab ${catFilter === c.value ? 'active' : ''}`}
              onClick={() => setCatFilter(c.value)}
            >
              {c.label.split(' ')[0]}
            </button>
          ))}
        </div>
      </div>

      {activeHabits.length === 0 ? (
        <div className="ae-card ae-empty">
          No habits in this view yet. Create morning routines, gym habits, study rituals, or nutrition targets.
        </div>
      ) : viewMode === 'today' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {activeHabits.map(h => {
            const st = computeHabitStreak(h, todayIso)
            const curLog = h.logs[todayIso]
            const scheduled = isHabitScheduledOn(h, todayIso)
            return (
              <div key={h.id} className="ae-card">
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <button
                      type="button"
                      className={`ae-check ${curLog === 'done' ? 'done' : ''}`}
                      style={
                        curLog === 'missed'
                          ? { borderColor: '#f87171', background: 'rgba(239,68,68,0.18)', color: '#f87171' }
                          : undefined
                      }
                      onClick={() => setHabitStatus(h.id, todayIso, curLog === 'done' ? null : 'done')}
                      title="Mark Done"
                    >
                      {curLog === 'done' ? <AetherIcon name="check" size={13} /> : curLog === 'missed' ? '✕' : null}
                    </button>
                    <div>
                      <div style={{ fontSize: '0.98rem', fontWeight: 600, display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span style={{ width: 8, height: 8, borderRadius: '50%', background: h.color }} />
                        <span>{h.title}</span>
                      </div>
                      <div style={{ fontSize: '0.76rem', color: 'var(--ae-ink-2)', marginTop: 2 }}>
                        {HABIT_CATEGORIES.find(c => c.value === h.category)?.label} ·{' '}
                        {h.frequency === 'daily'
                          ? 'Daily'
                          : h.frequency === 'weekly'
                            ? `${h.targetDaysPerWeek}x / week`
                            : h.customDays.map(d => WEEKDAYS[d]).join(', ')}
                        {h.reminderTime ? ` · Reminder ${h.reminderTime}` : ''}
                        {!scheduled && curLog !== 'done' ? ' · Rest day' : ''}
                      </div>
                    </div>
                  </div>

                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
                    <span className="ae-badge ae-badge-acc">
                      <AetherIcon name="flame" size={12} /> {st.current}d
                    </span>
                    <span className="ae-badge">{st.completionRate30d}% 30d</span>
                    <button
                      type="button"
                      className={`ae-btn ae-btn-sm ${curLog === 'missed' ? 'ae-btn-danger' : ''}`}
                      onClick={() => setHabitStatus(h.id, todayIso, curLog === 'missed' ? null : 'missed')}
                    >
                      Missed
                    </button>
                    <button type="button" className="ae-icon-btn" onClick={() => openEdit(h)} aria-label="Edit habit">
                      <AetherIcon name="edit" size={15} />
                    </button>
                    <button
                      type="button"
                      className="ae-icon-btn"
                      onClick={() => deleteHabit(h.id)}
                      aria-label="Delete habit"
                    >
                      <AetherIcon name="trash" size={15} />
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      ) : viewMode === 'weekly' ? (
        <div className="ae-card" style={{ overflowX: 'auto' }}>
          <div style={{ fontSize: '0.76rem', color: 'var(--ae-ink-2)', marginBottom: 10 }}>
            Tap any cell to cycle: <strong>Done (✓)</strong> → <strong>Missed (✕)</strong> → <strong>Unlogged</strong>
          </div>
          <table style={{ width: '100%', borderCollapse: 'collapse', minWidth: 520 }}>
            <thead>
              <tr>
                <th style={{ textAlign: 'left', padding: '8px 6px', fontSize: '0.76rem', color: 'var(--ae-ink-2)' }}>
                  Habit
                </th>
                {last7Days.map(d => (
                  <th key={d} style={{ textAlign: 'center', padding: '8px 4px', fontSize: '0.73rem', color: 'var(--ae-ink-2)' }}>
                    <div>{WEEKDAYS[new Date(d + 'T12:00:00').getDay()]}</div>
                    <div>{d.slice(8)}</div>
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {activeHabits.map(h => (
                <tr key={h.id} style={{ borderTop: '1px solid var(--ae-border)' }}>
                  <td style={{ padding: '10px 6px', fontWeight: 550, fontSize: '0.86rem' }}>{h.title}</td>
                  {last7Days.map(d => {
                    const st = h.logs[d]
                    return (
                      <td key={d} style={{ textAlign: 'center', padding: 6 }}>
                        <button
                          type="button"
                          onClick={() => cycleStatus(h, d)}
                          style={{
                            width: 28,
                            height: 28,
                            borderRadius: 8,
                            border: '1px solid var(--ae-border)',
                            background:
                              st === 'done'
                                ? 'var(--ae-acc)'
                                : st === 'missed'
                                  ? 'rgba(239,68,68,0.2)'
                                  : 'var(--ae-card-2)',
                            color: st === 'done' ? 'var(--ae-on-acc)' : st === 'missed' ? '#f87171' : 'var(--ae-ink-3)',
                            cursor: 'pointer',
                            fontWeight: 700,
                          }}
                        >
                          {st === 'done' ? '✓' : st === 'missed' ? '✕' : '·'}
                        </button>
                      </td>
                    )
                  })}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {activeHabits.map(h => (
            <div key={h.id} className="ae-card">
              <div className="ae-card-head">
                <span style={{ fontWeight: 600 }}>{h.title}</span>
                <span className="ae-badge ae-badge-acc">{computeHabitStreak(h, todayIso).completionRate30d}% in 30d</span>
              </div>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(10, minmax(0, 1fr))', gap: 6 }}>
                {last30Days.map(d => {
                  const st = h.logs[d]
                  return (
                    <button
                      key={d}
                      type="button"
                      onClick={() => cycleStatus(h, d)}
                      title={`${d}: ${st ?? 'unlogged'}`}
                      style={{
                        padding: '6px 0',
                        borderRadius: 7,
                        fontSize: '0.7rem',
                        border: '1px solid var(--ae-border)',
                        cursor: 'pointer',
                        background:
                          st === 'done'
                            ? 'var(--ae-acc)'
                            : st === 'missed'
                              ? 'rgba(239,68,68,0.22)'
                              : 'var(--ae-card-2)',
                        color: st === 'done' ? 'var(--ae-on-acc)' : st === 'missed' ? '#f87171' : 'var(--ae-ink-2)',
                      }}
                    >
                      {d.slice(8)}
                    </button>
                  )
                })}
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Create / Edit Habit Modal */}
      <AetherModal
        open={modalOpen}
        title={editId ? 'Edit Habit' : 'Create Habit'}
        onClose={() => setModalOpen(false)}
      >
        <div className="ae-field">
          <label className="ae-field-label">Habit Title</label>
          <input
            className="ae-input"
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder="e.g. 5:30 AM Cold Exposure & Mobility"
            autoFocus
          />
        </div>
        <div className="ae-field">
          <label className="ae-field-label">Description / Cue</label>
          <input
            className="ae-input"
            value={description}
            onChange={e => setDescription(e.target.value)}
            placeholder="Optional trigger or protocol"
          />
        </div>
        <div className="ae-grid-2">
          <div className="ae-field">
            <label className="ae-field-label">Category</label>
            <select
              className="ae-select"
              value={category}
              onChange={e => setCategory(e.target.value as HabitCategory)}
            >
              {HABIT_CATEGORIES.map(c => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div className="ae-field">
            <label className="ae-field-label">Schedule Type</label>
            <select
              className="ae-select"
              value={frequency}
              onChange={e => setFrequency(e.target.value as HabitFrequency)}
            >
              <option value="daily">Every Day</option>
              <option value="weekly">Target X Days / Week</option>
              <option value="custom">Specific Weekdays</option>
            </select>
          </div>
        </div>

        {frequency === 'weekly' && (
          <div className="ae-field">
            <label className="ae-field-label">Target Days Per Week ({targetDaysPerWeek} days)</label>
            <input
              type="range"
              min={1}
              max={7}
              value={targetDaysPerWeek}
              onChange={e => setTargetDaysPerWeek(Number(e.target.value))}
            />
          </div>
        )}

        {frequency === 'custom' && (
          <div className="ae-field">
            <label className="ae-field-label">Select Weekdays</label>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {WEEKDAYS.map((lbl, dow) => {
                const on = customDays.includes(dow)
                return (
                  <button
                    key={lbl}
                    type="button"
                    className={`ae-btn ae-btn-sm ${on ? 'ae-btn-primary' : ''}`}
                    onClick={() =>
                      setCustomDays(prev =>
                        prev.includes(dow) ? prev.filter(x => x !== dow) : [...prev, dow].sort()
                      )
                    }
                  >
                    {lbl}
                  </button>
                )
              })}
            </div>
          </div>
        )}

        <div className="ae-grid-2">
          <div className="ae-field">
            <label className="ae-field-label">Reminder Time (Optional)</label>
            <input
              className="ae-input"
              type="time"
              value={reminderTime}
              onChange={e => setReminderTime(e.target.value)}
            />
          </div>
          <div className="ae-field">
            <label className="ae-field-label">Accent Tag Color</label>
            <input
              className="ae-input"
              type="color"
              style={{ height: 42, padding: 4 }}
              value={color}
              onChange={e => setColor(e.target.value)}
            />
          </div>
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 12 }}>
          <button type="button" className="ae-btn" onClick={() => setModalOpen(false)}>
            Cancel
          </button>
          <button type="button" className="ae-btn ae-btn-primary" onClick={handleSave}>
            Save Habit
          </button>
        </div>
      </AetherModal>
    </div>
  )
}
