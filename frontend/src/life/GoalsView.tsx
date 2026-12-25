import { useMemo, useState } from 'react'
import { genId, useAetherStore } from '../database/useAetherStore.ts'
import type { GoalCategory, GoalHorizon, GoalItem, GoalMilestone, GoalStatus } from '../database/types.ts'
import { computeGoalProgress, getTodayIso, isoDateOffset } from '../database/lifeScoreEngine.ts'
import { AetherIcon } from './AetherIcons.tsx'
import { AetherModal, AetherPageHeader } from './AetherUI.tsx'

const GOAL_CATEGORIES: Array<{ value: GoalCategory; label: string }> = [
  { value: 'fitness', label: 'Fitness' },
  { value: 'financial', label: 'Financial' },
  { value: 'academic', label: 'Academic' },
  { value: 'career', label: 'Career' },
  { value: 'personal', label: 'Personal Development' },
  { value: 'lifestyle', label: 'Lifestyle' },
]

export default function GoalsView() {
  const goals = useAetherStore(s => s.db.goals)
  const tasks = useAetherStore(s => s.db.tasks)
  const saveGoal = useAetherStore(s => s.saveGoal)
  const logGoalProgress = useAetherStore(s => s.logGoalProgress)
  const toggleGoalMilestone = useAetherStore(s => s.toggleGoalMilestone)
  const deleteGoal = useAetherStore(s => s.deleteGoal)
  const saveTask = useAetherStore(s => s.saveTask)
  const toggleTaskComplete = useAetherStore(s => s.toggleTaskComplete)

  const todayIso = getTodayIso()
  const [catFilter, setCatFilter] = useState<'all' | GoalCategory>('all')
  const [horizonFilter, setHorizonFilter] = useState<'all' | GoalHorizon>('all')

  // Editor modal
  const [modalOpen, setModalOpen] = useState(false)
  const [editId, setEditId] = useState<string | undefined>(undefined)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState<GoalCategory>('career')
  const [horizon, setHorizon] = useState<GoalHorizon>('short')
  const [deadline, setDeadline] = useState(isoDateOffset(todayIso, 90))
  const [status, setStatus] = useState<GoalStatus>('active')
  const [manualProgress, setManualProgress] = useState(0)
  const [useTaskProgress, setUseTaskProgress] = useState(true)
  const [reminderDate, setReminderDate] = useState('')
  const [milestones, setMilestones] = useState<GoalMilestone[]>([])
  const [newMilestoneTitle, setNewMilestoneTitle] = useState('')

  // Inline task breakdown creator per goal
  const [breakdownGoalId, setBreakdownGoalId] = useState<string | null>(null)
  const [breakdownTaskTitle, setBreakdownTaskTitle] = useState('')

  const openCreate = () => {
    setEditId(undefined)
    setTitle('')
    setDescription('')
    setCategory('career')
    setHorizon('short')
    setDeadline(isoDateOffset(todayIso, 90))
    setStatus('active')
    setManualProgress(0)
    setUseTaskProgress(true)
    setReminderDate('')
    setMilestones([])
    setNewMilestoneTitle('')
    setModalOpen(true)
  }

  const openEdit = (g: GoalItem) => {
    setEditId(g.id)
    setTitle(g.title)
    setDescription(g.description)
    setCategory(g.category)
    setHorizon(g.horizon)
    setDeadline(g.deadline)
    setStatus(g.status)
    setManualProgress(g.manualProgress)
    setUseTaskProgress(g.useTaskProgress)
    setReminderDate(g.reminderDate ?? '')
    setMilestones(g.milestones)
    setNewMilestoneTitle('')
    setModalOpen(true)
  }

  const handleSave = () => {
    if (!title.trim()) return
    saveGoal({
      id: editId,
      title,
      description,
      category,
      horizon,
      deadline: deadline || isoDateOffset(todayIso, 90),
      status,
      manualProgress,
      useTaskProgress,
      milestones,
      reminderDate: reminderDate || null,
    })
    setModalOpen(false)
  }

  const addMilestoneDraft = () => {
    if (!newMilestoneTitle.trim()) return
    setMilestones(prev => [
      ...prev,
      { id: genId('ms'), title: newMilestoneTitle.trim(), done: false, targetDate: null },
    ])
    setNewMilestoneTitle('')
  }

  const addLinkedTask = (goalId: string) => {
    if (!breakdownTaskTitle.trim()) return
    saveTask({
      title: breakdownTaskTitle.trim(),
      notes: '',
      category: 'Goal Execution',
      priority: 'p2',
      dueDate: todayIso,
      dueTime: null,
      recurring: 'none',
      subtasks: [],
      linkedGoalId: goalId,
    })
    setBreakdownTaskTitle('')
  }

  const visibleGoals = useMemo(
    () =>
      goals.filter(
        g =>
          (catFilter === 'all' || g.category === catFilter) &&
          (horizonFilter === 'all' || g.horizon === horizonFilter)
      ),
    [goals, catFilter, horizonFilter]
  )

  return (
    <div className="ae-page">
      <AetherPageHeader
        eyebrow="NORTH STAR"
        title="Goals & Milestones"
        subtitle="Translate long-term ambition into measurable milestones and linked daily tasks."
        backTo="/aether/life"
        actions={
          <button type="button" className="ae-btn ae-btn-primary" onClick={openCreate}>
            <AetherIcon name="plus" size={16} /> New Goal
          </button>
        }
      />

      <div style={{ display: 'flex', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
        <div className="ae-tabs">
          <button
            type="button"
            className={`ae-tab ${horizonFilter === 'all' ? 'active' : ''}`}
            onClick={() => setHorizonFilter('all')}
          >
            All Horizons
          </button>
          <button
            type="button"
            className={`ae-tab ${horizonFilter === 'short' ? 'active' : ''}`}
            onClick={() => setHorizonFilter('short')}
          >
            Short-Term
          </button>
          <button
            type="button"
            className={`ae-tab ${horizonFilter === 'long' ? 'active' : ''}`}
            onClick={() => setHorizonFilter('long')}
          >
            Long-Term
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
          {GOAL_CATEGORIES.map(c => (
            <button
              key={c.value}
              type="button"
              className={`ae-tab ${catFilter === c.value ? 'active' : ''}`}
              onClick={() => setCatFilter(c.value)}
            >
              {c.label}
            </button>
          ))}
        </div>
      </div>

      {visibleGoals.length === 0 ? (
        <div className="ae-card ae-empty">
          No goals created yet. Define short-term and long-term targets across Fitness, Financial, Academic, Career, or Lifestyle.
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {visibleGoals.map(g => {
            const pct = computeGoalProgress(g, tasks)
            const linkedTasks = tasks.filter(t => t.linkedGoalId === g.id)
            return (
              <div key={g.id} className="ae-card">
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                  <div>
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 6 }}>
                      <span className="ae-badge ae-badge-acc">
                        {GOAL_CATEGORIES.find(c => c.value === g.category)?.label}
                      </span>
                      <span className="ae-badge">{g.horizon === 'short' ? 'Short-Term' : 'Long-Term'}</span>
                      <span
                        className={`ae-badge ${
                          g.status === 'completed'
                            ? 'ae-badge-green'
                            : g.status === 'paused'
                              ? 'ae-badge-amber'
                              : ''
                        }`}
                      >
                        {g.status.toUpperCase()}
                      </span>
                      <span className="ae-badge">Target: {g.deadline}</span>
                      {g.reminderDate && <span className="ae-badge">Reminder: {g.reminderDate}</span>}
                    </div>
                    <h2 style={{ margin: 0, fontSize: '1.12rem', fontWeight: 650 }}>{g.title}</h2>
                    {g.description && (
                      <div style={{ fontSize: '0.84rem', color: 'var(--ae-ink-2)', marginTop: 4 }}>{g.description}</div>
                    )}
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button type="button" className="ae-icon-btn" onClick={() => openEdit(g)} aria-label="Edit goal">
                      <AetherIcon name="edit" size={15} />
                    </button>
                    <button
                      type="button"
                      className="ae-icon-btn"
                      onClick={() => deleteGoal(g.id)}
                      aria-label="Delete goal"
                    >
                      <AetherIcon name="trash" size={15} />
                    </button>
                  </div>
                </div>

                {/* Progress Bar */}
                <div style={{ marginTop: 14 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: 5 }}>
                    <span style={{ color: 'var(--ae-ink-2)' }}>Goal Completion</span>
                    <strong>{pct}%</strong>
                  </div>
                  <div className="ae-progress-track" style={{ height: 8 }}>
                    <div className="ae-progress-fill" style={{ width: `${pct}%` }} />
                  </div>
                </div>

                {!g.useTaskProgress && (
                  <div style={{ marginTop: 10, display: 'flex', alignItems: 'center', gap: 10 }}>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={g.manualProgress}
                      style={{ flex: 1 }}
                      onChange={e => logGoalProgress(g.id, Number(e.target.value), 'Manual progress update')}
                    />
                  </div>
                )}

                {/* Milestones */}
                {g.milestones.length > 0 && (
                  <div style={{ marginTop: 14 }}>
                    <div style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--ae-ink-2)', marginBottom: 6 }}>
                      MILESTONES ({g.milestones.filter(m => m.done).length}/{g.milestones.length})
                    </div>
                    {g.milestones.map(m => (
                      <div key={m.id} className="ae-row" style={{ padding: '7px 0' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                          <button
                            type="button"
                            className={`ae-check ${m.done ? 'done' : ''}`}
                            onClick={() => toggleGoalMilestone(g.id, m.id)}
                          >
                            {m.done && <AetherIcon name="check" size={13} />}
                          </button>
                          <span style={{ fontSize: '0.86rem', textDecoration: m.done ? 'line-through' : 'none', opacity: m.done ? 0.65 : 1 }}>
                            {m.title}
                          </span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Linked Tasks Breakdown */}
                <div style={{ marginTop: 14, paddingTop: 12, borderTop: '1px solid var(--ae-border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 8 }}>
                    <span style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--ae-ink-2)' }}>
                      LINKED TASKS ({linkedTasks.filter(t => t.completed).length}/{linkedTasks.length})
                    </span>
                    <button
                      type="button"
                      className="ae-btn ae-btn-sm"
                      onClick={() => setBreakdownGoalId(breakdownGoalId === g.id ? null : g.id)}
                    >
                      <AetherIcon name="plus" size={13} /> Break into Task
                    </button>
                  </div>

                  {breakdownGoalId === g.id && (
                    <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                      <input
                        className="ae-input"
                        placeholder="Add concrete task towards this goal..."
                        value={breakdownTaskTitle}
                        onChange={e => setBreakdownTaskTitle(e.target.value)}
                        onKeyDown={e => {
                          if (e.key === 'Enter') addLinkedTask(g.id)
                        }}
                      />
                      <button type="button" className="ae-btn ae-btn-primary" onClick={() => addLinkedTask(g.id)}>
                        Add
                      </button>
                    </div>
                  )}

                  {linkedTasks.map(t => (
                    <div key={t.id} style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '4px 0', fontSize: '0.84rem' }}>
                      <button
                        type="button"
                        className={`ae-check ${t.completed ? 'done' : ''}`}
                        style={{ width: 18, height: 18 }}
                        onClick={() => toggleTaskComplete(t.id)}
                      >
                        {t.completed && <AetherIcon name="check" size={11} />}
                      </button>
                      <span style={{ textDecoration: t.completed ? 'line-through' : 'none', opacity: t.completed ? 0.6 : 1 }}>
                        {t.title}
                      </span>
                    </div>
                  ))}

                  {g.history.length > 0 && (
                    <div style={{ marginTop: 8, fontSize: '0.73rem', color: 'var(--ae-ink-3)' }}>
                      Latest log: {g.history[0]?.date} — {g.history[0]?.note} ({g.history[0]?.progress}%)
                    </div>
                  )}
                </div>
              </div>
            )
          })}
        </div>
      )}

      {/* Goal Editor Modal */}
      <AetherModal
        open={modalOpen}
        title={editId ? 'Edit Goal' : 'Create Goal'}
        onClose={() => setModalOpen(false)}
      >
        <div className="ae-field">
          <label className="ae-field-label">Goal Title</label>
          <input
            className="ae-input"
            value={title}
            onChange={e => setTitle(e.target.value)}
            placeholder="e.g. Hit 140kg Squat & Build ₹5L Emergency Fund"
            autoFocus
          />
        </div>
        <div className="ae-field">
          <label className="ae-field-label">Why / Description</label>
          <textarea
            className="ae-textarea"
            style={{ minHeight: 68 }}
            value={description}
            onChange={e => setDescription(e.target.value)}
            placeholder="Define exact success criteria..."
          />
        </div>
        <div className="ae-grid-2">
          <div className="ae-field">
            <label className="ae-field-label">Category</label>
            <select
              className="ae-select"
              value={category}
              onChange={e => setCategory(e.target.value as GoalCategory)}
            >
              {GOAL_CATEGORIES.map(c => (
                <option key={c.value} value={c.value}>
                  {c.label}
                </option>
              ))}
            </select>
          </div>
          <div className="ae-field">
            <label className="ae-field-label">Horizon</label>
            <select
              className="ae-select"
              value={horizon}
              onChange={e => setHorizon(e.target.value as GoalHorizon)}
            >
              <option value="short">Short-Term (&lt; 90 days)</option>
              <option value="long">Long-Term (90d – Multi-Year)</option>
            </select>
          </div>
        </div>
        <div className="ae-grid-3">
          <div className="ae-field">
            <label className="ae-field-label">Deadline</label>
            <input className="ae-input" type="date" value={deadline} onChange={e => setDeadline(e.target.value)} />
          </div>
          <div className="ae-field">
            <label className="ae-field-label">Reminder Date</label>
            <input
              className="ae-input"
              type="date"
              value={reminderDate}
              onChange={e => setReminderDate(e.target.value)}
            />
          </div>
          <div className="ae-field">
            <label className="ae-field-label">Status</label>
            <select className="ae-select" value={status} onChange={e => setStatus(e.target.value as GoalStatus)}>
              <option value="active">Active</option>
              <option value="completed">Completed</option>
              <option value="paused">Paused</option>
            </select>
          </div>
        </div>

        <div className="ae-field">
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.84rem', cursor: 'pointer' }}>
            <input
              type="checkbox"
              checked={useTaskProgress}
              onChange={e => setUseTaskProgress(e.target.checked)}
            />
            <span>Auto-calculate progress from Milestones &amp; Linked Tasks</span>
          </label>
        </div>

        {!useTaskProgress && (
          <div className="ae-field">
            <label className="ae-field-label">Manual Progress ({manualProgress}%)</label>
            <input
              type="range"
              min={0}
              max={100}
              value={manualProgress}
              onChange={e => setManualProgress(Number(e.target.value))}
            />
          </div>
        )}

        <div className="ae-field">
          <label className="ae-field-label">Milestones</label>
          <div style={{ display: 'flex', gap: 6 }}>
            <input
              className="ae-input"
              value={newMilestoneTitle}
              onChange={e => setNewMilestoneTitle(e.target.value)}
              placeholder="Add milestone checkpoint..."
              onKeyDown={e => {
                if (e.key === 'Enter') {
                  e.preventDefault()
                  addMilestoneDraft()
                }
              }}
            />
            <button type="button" className="ae-btn" onClick={addMilestoneDraft}>
              Add
            </button>
          </div>
          {milestones.map(m => (
            <div key={m.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 6, fontSize: '0.84rem' }}>
              <span>• {m.title}</span>
              <button
                type="button"
                className="ae-btn ae-btn-sm ae-btn-danger"
                onClick={() => setMilestones(prev => prev.filter(x => x.id !== m.id))}
              >
                Remove
              </button>
            </div>
          ))}
        </div>

        <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
          <button type="button" className="ae-btn" onClick={() => setModalOpen(false)}>
            Cancel
          </button>
          <button type="button" className="ae-btn ae-btn-primary" onClick={handleSave}>
            Save Goal
          </button>
        </div>
      </AetherModal>
    </div>
  )
}
