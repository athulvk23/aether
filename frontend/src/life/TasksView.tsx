import { useMemo, useState } from 'react'
import { genId, useAetherStore } from '../database/useAetherStore.ts'
import type { RecurrenceRule, Subtask, TaskItem, TaskPriority } from '../database/types.ts'
import { getTodayIso } from '../database/lifeScoreEngine.ts'
import { AetherIcon } from './AetherIcons.tsx'
import { AetherModal, AetherPageHeader } from './AetherUI.tsx'

const PRIORITY_META: Record<TaskPriority, { label: string; cls: string; rank: number }> = {
  p1: { label: 'P1 Critical', cls: 'ae-badge-red', rank: 1 },
  p2: { label: 'P2 High', cls: 'ae-badge-amber', rank: 2 },
  p3: { label: 'P3 Normal', cls: 'ae-badge-acc', rank: 3 },
  p4: { label: 'P4 Low', cls: '', rank: 4 },
}

export default function TasksView() {
  const tasks = useAetherStore(s => s.db.tasks)
  const goals = useAetherStore(s => s.db.goals)
  const saveTask = useAetherStore(s => s.saveTask)
  const toggleTaskComplete = useAetherStore(s => s.toggleTaskComplete)
  const toggleSubtask = useAetherStore(s => s.toggleSubtask)
  const deleteTask = useAetherStore(s => s.deleteTask)

  const todayIso = getTodayIso()
  const [view, setView] = useState<'today' | 'upcoming' | 'all' | 'completed' | 'calendar'>('today')
  const [calMonthOffset, setCalMonthOffset] = useState(0)
  const [selectedCalDate, setSelectedCalDate] = useState(todayIso)

  // Modal state
  const [modalOpen, setModalOpen] = useState(false)
  const [editId, setEditId] = useState<string | undefined>(undefined)
  const [title, setTitle] = useState('')
  const [notes, setNotes] = useState('')
  const [category, setCategory] = useState('Work')
  const [priority, setPriority] = useState<TaskPriority>('p2')
  const [dueDate, setDueDate] = useState(todayIso)
  const [dueTime, setDueTime] = useState('')
  const [recurring, setRecurring] = useState<RecurrenceRule>('none')
  const [linkedGoalId, setLinkedGoalId] = useState('')
  const [subtasks, setSubtasks] = useState<Subtask[]>([])
  const [newSubtaskText, setNewSubtaskText] = useState('')

  const openCreate = (presetDate?: string) => {
    setEditId(undefined)
    setTitle('')
    setNotes('')
    setCategory('Work')
    setPriority('p2')
    setDueDate(presetDate ?? todayIso)
    setDueTime('')
    setRecurring('none')
    setLinkedGoalId('')
    setSubtasks([])
    setNewSubtaskText('')
    setModalOpen(true)
  }

  const openEdit = (t: TaskItem) => {
    setEditId(t.id)
    setTitle(t.title)
    setNotes(t.notes)
    setCategory(t.category)
    setPriority(t.priority)
    setDueDate(t.dueDate ?? '')
    setDueTime(t.dueTime ?? '')
    setRecurring(t.recurring)
    setLinkedGoalId(t.linkedGoalId ?? '')
    setSubtasks(t.subtasks)
    setNewSubtaskText('')
    setModalOpen(true)
  }

  const handleSave = () => {
    if (!title.trim()) return
    saveTask({
      id: editId,
      title,
      notes,
      category: category.trim() || 'General',
      priority,
      dueDate: dueDate || null,
      dueTime: dueTime || null,
      recurring,
      subtasks,
      linkedGoalId: linkedGoalId || null,
    })
    setModalOpen(false)
  }

  const addSubtaskDraft = () => {
    if (!newSubtaskText.trim()) return
    setSubtasks(prev => [...prev, { id: genId('sub'), title: newSubtaskText.trim(), done: false }])
    setNewSubtaskText('')
  }

  const filteredTasks = useMemo(() => {
    let list = [...tasks]
    if (view === 'today') {
      list = list.filter(
        t =>
          (!t.completed && t.dueDate !== null && t.dueDate <= todayIso) ||
          (t.completed && t.dueDate === todayIso)
      )
    } else if (view === 'upcoming') {
      list = list.filter(t => !t.completed && t.dueDate !== null && t.dueDate > todayIso)
    } else if (view === 'all') {
      list = list.filter(t => !t.completed)
    } else if (view === 'completed') {
      list = list.filter(t => t.completed)
    } else if (view === 'calendar') {
      list = list.filter(t => t.dueDate === selectedCalDate)
    }

    return list.sort((a, b) => {
      if (a.completed !== b.completed) return a.completed ? 1 : -1
      const pa = PRIORITY_META[a.priority].rank
      const pb = PRIORITY_META[b.priority].rank
      if (pa !== pb) return pa - pb
      return (a.dueDate ?? '9999-99-99').localeCompare(b.dueDate ?? '9999-99-99')
    })
  }, [tasks, view, todayIso, selectedCalDate])

  const overdueCount = useMemo(
    () => tasks.filter(t => !t.completed && t.dueDate !== null && t.dueDate < todayIso).length,
    [tasks, todayIso]
  )

  // Calendar grid helper
  const calData = useMemo(() => {
    const base = new Date()
    const first = new Date(base.getFullYear(), base.getMonth() + calMonthOffset, 1)
    const year = first.getFullYear()
    const month = first.getMonth()
    const daysInMonth = new Date(year, month + 1, 0).getDate()
    const startPad = (first.getDay() + 6) % 7 // Mon-first
    const label = first.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })
    const cells: Array<{ iso: string | null; day: number; count: number }> = []
    for (let i = 0; i < startPad; i++) cells.push({ iso: null, day: 0, count: 0 })
    for (let d = 1; d <= daysInMonth; d++) {
      const iso = `${year}-${String(month + 1).padStart(2, '0')}-${String(d).padStart(2, '0')}`
      const count = tasks.filter(t => t.dueDate === iso && !t.completed).length
      cells.push({ iso, day: d, count })
    }
    return { label, cells }
  }, [tasks, calMonthOffset])

  return (
    <div className="ae-page">
      <AetherPageHeader
        eyebrow="EXECUTION PIPELINE"
        title="Task Management"
        subtitle="Priorities, subtasks, recurring routines, overdue tracking, and goal linkage."
        backTo="/aether/life"
        actions={
          <button
            type="button"
            className="ae-btn ae-btn-primary"
            onClick={() => openCreate(view === 'calendar' ? selectedCalDate : todayIso)}
          >
            <AetherIcon name="plus" size={16} /> New Task
          </button>
        }
      />

      {overdueCount > 0 && (
        <div
          className="ae-card"
          style={{
            marginBottom: 14,
            borderColor: 'rgba(239,68,68,0.35)',
            background: 'rgba(239,68,68,0.08)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, color: '#f87171', fontSize: '0.86rem', fontWeight: 600 }}>
            <AetherIcon name="alert" size={17} />
            <span>{overdueCount} overdue task{overdueCount === 1 ? '' : 's'} require attention</span>
          </div>
          <button type="button" className="ae-btn ae-btn-sm" onClick={() => setView('today')}>
            Review
          </button>
        </div>
      )}

      {/* Views Switcher */}
      <div className="ae-tabs">
        {(
          [
            ['today', 'Today'],
            ['upcoming', 'Upcoming'],
            ['all', 'All Active'],
            ['completed', 'Completed'],
            ['calendar', 'Calendar'],
          ] as const
        ).map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            className={`ae-tab ${view === k ? 'active' : ''}`}
            onClick={() => setView(k)}
          >
            {lbl}
          </button>
        ))}
      </div>

      {view === 'calendar' && (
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
              <div key={d} style={{ fontSize: '0.72rem', color: 'var(--ae-ink-2)', paddingBottom: 4 }}>
                {d}
              </div>
            ))}
            {calData.cells.map((c, idx) =>
              c.iso === null ? (
                <div key={`empty-${idx}`} />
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
                    gap: 3,
                  }}
                >
                  <span style={{ fontSize: '0.82rem', fontWeight: c.iso === todayIso ? 700 : 500 }}>{c.day}</span>
                  {c.count > 0 && (
                    <span style={{ fontSize: '0.64rem', color: 'var(--ae-acc)', fontWeight: 700 }}>{c.count} due</span>
                  )}
                </button>
              )
            )}
          </div>
        </div>
      )}

      {/* Task List */}
      {filteredTasks.length === 0 ? (
        <div className="ae-card ae-empty">No tasks in this view.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {filteredTasks.map(t => {
            const isOverdue = !t.completed && t.dueDate !== null && t.dueDate < todayIso
            const pMeta = PRIORITY_META[t.priority]
            const linkedGoal = t.linkedGoalId ? goals.find(g => g.id === t.linkedGoalId) : undefined
            return (
              <div key={t.id} className="ae-card">
                <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
                  <div style={{ display: 'flex', alignItems: 'flex-start', gap: 11, flex: 1 }}>
                    <button
                      type="button"
                      className={`ae-check ${t.completed ? 'done' : ''}`}
                      style={{ marginTop: 2 }}
                      onClick={() => toggleTaskComplete(t.id)}
                    >
                      {t.completed && <AetherIcon name="check" size={13} />}
                    </button>
                    <div style={{ flex: 1 }}>
                      <div
                        style={{
                          fontSize: '0.96rem',
                          fontWeight: 600,
                          textDecoration: t.completed ? 'line-through' : 'none',
                          opacity: t.completed ? 0.6 : 1,
                        }}
                      >
                        {t.title}
                      </div>
                      <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginTop: 6 }}>
                        <span className={`ae-badge ${pMeta.cls}`}>{pMeta.label}</span>
                        <span className="ae-badge">{t.category}</span>
                        {t.dueDate && (
                          <span className={`ae-badge ${isOverdue ? 'ae-badge-red' : ''}`}>
                            {isOverdue ? `Overdue · ${t.dueDate}` : t.dueDate}
                            {t.dueTime ? ` ${t.dueTime}` : ''}
                          </span>
                        )}
                        {t.recurring !== 'none' && <span className="ae-badge">↻ {t.recurring}</span>}
                        {linkedGoal && <span className="ae-badge ae-badge-acc">Goal: {linkedGoal.title}</span>}
                      </div>
                      {t.notes && (
                        <div style={{ fontSize: '0.8rem', color: 'var(--ae-ink-2)', marginTop: 6, whiteSpace: 'pre-wrap' }}>
                          {t.notes}
                        </div>
                      )}
                      {t.subtasks.length > 0 && (
                        <div style={{ marginTop: 10, paddingLeft: 4, display: 'flex', flexDirection: 'column', gap: 6 }}>
                          {t.subtasks.map(st => (
                            <div key={st.id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem' }}>
                              <button
                                type="button"
                                className={`ae-check ${st.done ? 'done' : ''}`}
                                style={{ width: 17, height: 17, borderRadius: 5 }}
                                onClick={() => toggleSubtask(t.id, st.id)}
                              >
                                {st.done && <AetherIcon name="check" size={11} />}
                              </button>
                              <span style={{ textDecoration: st.done ? 'line-through' : 'none', opacity: st.done ? 0.6 : 1 }}>
                                {st.title}
                              </span>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button type="button" className="ae-icon-btn" onClick={() => openEdit(t)} aria-label="Edit task">
                      <AetherIcon name="edit" size={15} />
                    </button>
                    <button
                      type="button"
                      className="ae-icon-btn"
                      onClick={() => deleteTask(t.id)}
                      aria-label="Delete task"
                    >
                      <AetherIcon name="trash" size={15} />
                    </button>
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Task Editor Modal */}
      <AetherModal
        open={modalOpen}
        title={editId ? 'Edit Task' : 'Create Task'}
        onClose={() => setModalOpen(false)}
      >
        <div className="ae-field">
          <label className="ae-field-label">Task Title</label>
          <input
            className="ae-input"
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder="Actionable task..."
            autoFocus
          />
        </div>
        <div className="ae-grid-2">
          <div className="ae-field">
            <label className="ae-field-label">Priority</label>
            <select
              className="ae-select"
              value={priority}
              onChange={e => setPriority(e.target.value as TaskPriority)}
            >
              <option value="p1">P1 — Critical</option>
              <option value="p2">P2 — High</option>
              <option value="p3">P3 — Normal</option>
              <option value="p4">P4 — Low</option>
            </select>
          </div>
          <div className="ae-field">
            <label className="ae-field-label">Category</label>
            <input
              className="ae-input"
              value={category}
              onChange={e => setCategory(e.target.value)}
              placeholder="Work, Personal, Gym, Study..."
            />
          </div>
        </div>
        <div className="ae-grid-3">
          <div className="ae-field">
            <label className="ae-field-label">Due Date</label>
            <input className="ae-input" type="date" value={dueDate} onChange={e => setDueDate(e.target.value)} />
          </div>
          <div className="ae-field">
            <label className="ae-field-label">Time (Optional)</label>
            <input className="ae-input" type="time" value={dueTime} onChange={e => setDueTime(e.target.value)} />
          </div>
          <div className="ae-field">
            <label className="ae-field-label">Recurrence</label>
            <select
              className="ae-select"
              value={recurring}
              onChange={e => setRecurring(e.target.value as RecurrenceRule)}
            >
              <option value="none">One-off</option>
              <option value="daily">Daily</option>
              <option value="weekly">Weekly</option>
              <option value="monthly">Monthly</option>
            </select>
          </div>
        </div>

        <div className="ae-field">
          <label className="ae-field-label">Link to Goal (Optional)</label>
          <select className="ae-select" value={linkedGoalId} onChange={e => setLinkedGoalId(e.target.value)}>
            <option value="">None</option>
            {goals.map(g => (
              <option key={g.id} value={g.id}>
                {g.title}
              </option>
            ))}
          </select>
        </div>

        <div className="ae-field">
          <label className="ae-field-label">Subtasks</label>
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              className="ae-input"
              value={newSubtaskText}
              onChange={e => setNewSubtaskText(e.target.value)}
              placeholder="Add subtask step..."
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  addSubtaskDraft()
                }
              }}
            />
            <button type="button" className="ae-btn" onClick={addSubtaskDraft}>
              Add
            </button>
          </div>
          {subtasks.map(st => (
            <div key={st.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6, fontSize: '0.84rem' }}>
              <span>• {st.title}</span>
              <button
                type="button"
                className="ae-btn ae-btn-sm ae-btn-danger"
                onClick={() => setSubtasks(prev => prev.filter(x => x.id !== st.id))}
              >
                Remove
              </button>
            </div>
          ))}
        </div>

        <div className="ae-field">
          <label className="ae-field-label">Notes</label>
          <textarea className="ae-textarea" value={notes} onChange={e => setNotes(e.target.value)} placeholder="Details, links, acceptance criteria..." />
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="ae-btn" onClick={() => setModalOpen(false)}>
            Cancel
          </button>
          <button type="button" className="ae-btn ae-btn-primary" onClick={handleSave}>
            Save Task
          </button>
        </div>
      </AetherModal>
    </div>
  )
}
