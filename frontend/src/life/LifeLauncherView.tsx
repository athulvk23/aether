import { useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAetherStore } from '../database/useAetherStore.ts'
import { useStore } from '../store/useStore.js'
import {
  computeGoalProgress,
  computeHabitStreak,
  getTodayIso,
  isHabitScheduledOn,
  isoDateOffset,
  type GymWorkoutSummary,
} from '../database/lifeScoreEngine.ts'
import type { GoalCategory, HabitCategory, TaskPriority } from '../database/types.ts'
import { AetherIcon, type AetherIconName } from './AetherIcons.tsx'
import { AetherModal, AetherPageHeader } from './AetherUI.tsx'

export default function LifeLauncherView() {
  const nav = useNavigate()
  const db = useAetherStore(s => s.db)
  const saveTask = useAetherStore(s => s.saveTask)
  const toggleTaskComplete = useAetherStore(s => s.toggleTaskComplete)
  const deleteTask = useAetherStore(s => s.deleteTask)
  const saveHabit = useAetherStore(s => s.saveHabit)
  const setHabitStatus = useAetherStore(s => s.setHabitStatus)
  const saveGoal = useAetherStore(s => s.saveGoal)
  const logGoalProgress = useAetherStore(s => s.logGoalProgress)

  const gymWorkouts: GymWorkoutSummary[] = useStore(
    (s: { S?: { workouts?: GymWorkoutSummary[] } }) => s.S?.workouts ?? []
  )

  const todayIso = getTodayIso()
  const [tab, setTab] = useState<'tasks' | 'habits' | 'goals' | 'calendar'>('tasks')

  // Quick Create Modals
  const [modal, setModal] = useState<'task' | 'habit' | 'goal' | null>(null)
  const [mTitle, setMTitle] = useState('')
  const [mSub, setMSub] = useState('')
  const [mDate, setMDate] = useState(todayIso)
  const [mPriority, setMPriority] = useState<TaskPriority>('p1')
  const [mHabitCat, setMHabitCat] = useState<HabitCategory>('morning')
  const [mGoalCat, setMGoalCat] = useState<GoalCategory>('fitness')

  // Mon..Sun dates for the current week (matching Screen 3 reference chart M T W T F S S circles!)
  const weekDates = useMemo(() => {
    const d = new Date(todayIso + 'T12:00:00')
    const offsetToMon = (d.getDay() + 6) % 7
    const mon = isoDateOffset(todayIso, -offsetToMon)
    const labels = ['M', 'T', 'W', 'T', 'F', 'S', 'S']
    return Array.from({ length: 7 }, (_, i) => ({
      iso: isoDateOffset(mon, i),
      label: labels[i] ?? 'D',
    }))
  }, [todayIso])

  const activeHabits = useMemo(() => db.habits.filter(h => !h.archived), [db.habits])
  const scheduledTodayHabits = useMemo(
    () => activeHabits.filter(h => isHabitScheduledOn(h, todayIso) || h.logs[todayIso] === 'done'),
    [activeHabits, todayIso]
  )
  const doneHabitsTodayCount = scheduledTodayHabits.filter(h => h.logs[todayIso] === 'done').length

  const sortedTasks = useMemo(
    () =>
      [...db.tasks].sort(
        (a, b) =>
          Number(a.completed) - Number(b.completed) ||
          a.priority.localeCompare(b.priority) ||
          (a.dueDate ?? '9999').localeCompare(b.dueDate ?? '9999')
      ),
    [db.tasks]
  )
  const doneTasksCount = db.tasks.filter(t => t.completed).length
  const activeGoals = useMemo(() => db.goals.filter(g => g.status !== 'paused'), [db.goals])

  // Upcoming 14-day unified agenda for Calendar tab preview
  const agendaItems = useMemo(() => {
    const endIso = isoDateOffset(todayIso, 14)
    const rows: Array<{ id: string; date: string; title: string; badge: string; route: string }> = []
    for (const t of db.tasks) {
      if (!t.completed && t.dueDate && t.dueDate <= endIso) {
        rows.push({
          id: `t_${t.id}`,
          date: t.dueDate,
          title: t.title,
          badge: t.dueDate < todayIso ? 'OVERDUE TASK' : `TASK · ${t.priority.toUpperCase()}`,
          route: '/aether/tasks',
        })
      }
    }
    for (const b of db.wealth.bills) {
      if (!b.paid && b.dueDate <= endIso) {
        rows.push({
          id: `b_${b.id}`,
          date: b.dueDate,
          title: `Bill: ${b.title}`,
          badge: b.category.toUpperCase(),
          route: '/aether/finance',
        })
      }
    }
    for (const g of db.goals) {
      if (g.status === 'active' && g.deadline <= endIso) {
        rows.push({
          id: `g_${g.id}`,
          date: g.deadline,
          title: `Goal: ${g.title}`,
          badge: 'GOAL DEADLINE',
          route: '/aether/goals',
        })
      }
    }
    for (const r of db.reminders) {
      if (!r.done && r.date >= todayIso && r.date <= endIso) {
        rows.push({
          id: `r_${r.id}`,
          date: r.date,
          title: r.title,
          badge: 'REMINDER',
          route: '/aether/calendar',
        })
      }
    }
    for (const c of db.contacts) {
      if (c.followUpDate && c.followUpDate <= endIso) {
        rows.push({
          id: `c_${c.id}`,
          date: c.followUpDate,
          title: `Follow up with ${c.name}`,
          badge: 'NETWORK',
          route: '/aether/network',
        })
      }
    }
    return rows.sort((a, b) => a.date.localeCompare(b.date))
  }, [db, todayIso])

  const enabled = db.profile.enabledModules ?? {}
  const allSubModules: Array<{
    key: string
    title: string
    metric: string
    path: string
    icon: AetherIconName
  }> = [
    { key: 'rpg', title: 'Commander RPG', metric: '3D & Stats', path: '/aether/character', icon: 'shield' },
    { key: 'rpg', title: 'Quest Board', metric: `${db.rpg.quests.filter(q => q.status === 'active').length} active`, path: '/aether/quests', icon: 'sparkles' },
    { key: 'nutrition', title: 'Nutrition', metric: `${db.mealLogs.filter(m => m.date === todayIso).length} meals`, path: '/aether/nutrition', icon: 'nutrition' },
    { key: 'learning', title: 'Learning', metric: `${db.courses.length} courses`, path: '/aether/learning', icon: 'learning' },
    { key: 'network', title: 'Network', metric: `${db.contacts.length} contacts`, path: '/aether/network', icon: 'network' },
    { key: 'memories', title: 'Memories & Journal', metric: `${db.memories.length + db.journalEntries.length} records`, path: '/aether/memories', icon: 'memories' },
    { key: 'rpg', title: 'Body & Health', metric: `${db.character.weightKg} kg`, path: '/aether/body', icon: 'flame' },
    { key: 'rpg', title: 'Weekly Insights', metric: `${gymWorkouts.length} workouts`, path: '/aether/insights', icon: 'insights' },
    { key: 'rpg', title: 'How It Works', metric: 'Field Manual', path: '/aether/guide', icon: 'sparkles' },
  ]
  const subModules = allSubModules.filter(m => enabled[m.key] !== false)

  return (
    <div className="ae-page">
      <AetherPageHeader
        eyebrow="DAILY EXECUTION & PLANNING"
        title="Life Workspace"
        subtitle="Tasks, daily rituals, active milestones, and your 14-day schedule."
        backTo="/aether/home"
      />

      {/* SCREEN 3 — SEGMENTED PILL BAR: TASKS | HABITS | GOALS | CALENDAR */}
      <div className="ae-seg-bar">
        {(
          [
            ['tasks', 'Tasks'],
            ['habits', 'Habits'],
            ['goals', 'Goals'],
            ['calendar', 'Calendar'],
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

      {/* TAB 1: UNIFIED TASKS + HABITS STRIP + GOALS SNAPSHOT (Screen 3 exact reference layout!) */}
      {tab === 'tasks' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="ae-card">
            <div className="ae-card-head">
              <h2 className="ae-card-title">Today&apos;s Tasks</h2>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="ae-badge ae-badge-silver">
                  {doneTasksCount} / {db.tasks.length}
                </span>
                <button
                  type="button"
                  className="ae-btn ae-btn-primary ae-btn-sm"
                  onClick={() => {
                    setMTitle('')
                    setMDate(todayIso)
                    setModal('task')
                  }}
                >
                  + Task
                </button>
                <button type="button" className="ae-btn ae-btn-sm" onClick={() => nav('/aether/tasks')}>
                  All Tasks
                </button>
              </div>
            </div>

            {sortedTasks.length === 0 ? (
              <div className="ae-empty">No tasks yet. Tap &ldquo;+ Task&rdquo; to schedule your priorities and earn +FOC XP.</div>
            ) : (
              <div>
                {sortedTasks.slice(0, 6).map(t => (
                  <div key={t.id} className="ae-row">
                    <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1 }}>
                      <button
                        type="button"
                        className={`ae-check ${t.completed ? 'done' : ''}`}
                        onClick={() => toggleTaskComplete(t.id)}
                      >
                        {t.completed ? '✓' : ''}
                      </button>
                      <div>
                        <div
                          style={{
                            fontSize: '0.9rem',
                            fontWeight: 600,
                            textDecoration: t.completed ? 'line-through' : 'none',
                            opacity: t.completed ? 0.65 : 1,
                          }}
                        >
                          {t.title}
                        </div>
                        <div style={{ fontSize: '0.72rem', color: 'var(--ae-ink-2)' }}>
                          {t.priority.toUpperCase()} {t.dueDate ? `· Due ${t.dueDate}` : ''} {t.category ? `· ${t.category}` : ''}
                        </div>
                      </div>
                    </div>
                    <button
                      type="button"
                      className="ae-icon-btn"
                      style={{ width: 28, height: 28 }}
                      onClick={() => deleteTask(t.id)}
                      aria-label="Delete task"
                    >
                      ✕
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Habits Weekly Circle Card (Matches Screen 3 Reference!) */}
          <div className="ae-card">
            <div className="ae-card-head">
              <h2 className="ae-card-title">Habits</h2>
              <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                <span className="ae-badge ae-badge-silver">
                  {doneHabitsTodayCount} / {scheduledTodayHabits.length}
                </span>
                <button
                  type="button"
                  className="ae-icon-btn"
                  style={{ width: 30, height: 30 }}
                  onClick={() => {
                    setMTitle('')
                    setModal('habit')
                  }}
                >
                  +
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 8, textAlign: 'center', marginBottom: 10 }}>
              {weekDates.map(wd => {
                const anyDone = activeHabits.some(h => h.logs[wd.iso] === 'done')
                const allDone =
                  activeHabits.length > 0 &&
                  activeHabits
                    .filter(h => isHabitScheduledOn(h, wd.iso))
                    .every(h => h.logs[wd.iso] === 'done')
                const isToday = wd.iso === todayIso
                return (
                  <div key={wd.iso} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 5 }}>
                    <div
                      style={{
                        width: 32,
                        height: 32,
                        borderRadius: '50%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '0.78rem',
                        fontWeight: 700,
                        background: allDone
                          ? 'rgba(34, 197, 94, 0.2)'
                          : anyDone
                            ? 'var(--ae-acc-soft)'
                            : 'var(--ae-card-2)',
                        border: allDone
                          ? '1.5px solid var(--ae-green)'
                          : isToday
                            ? '1.5px solid var(--ae-acc-2)'
                            : '1px solid var(--ae-border-strong)',
                        color: allDone ? 'var(--ae-green)' : 'var(--ae-ink)',
                      }}
                    >
                      {allDone || anyDone ? '✓' : '·'}
                    </div>
                    <span style={{ fontSize: '0.69rem', color: isToday ? 'var(--ae-ink)' : 'var(--ae-ink-2)' }}>
                      {wd.label}
                    </span>
                  </div>
                )
              })}
            </div>

            {scheduledTodayHabits.slice(0, 3).map(h => {
              const done = h.logs[todayIso] === 'done'
              return (
                <div key={h.id} className="ae-row" style={{ padding: '8px 0' }}>
                  <span style={{ fontSize: '0.85rem', fontWeight: 550 }}>{h.title}</span>
                  <button
                    type="button"
                    className={`ae-btn ae-btn-sm ${done ? 'ae-btn-soft' : 'ae-btn-primary'}`}
                    onClick={() => setHabitStatus(h.id, todayIso, done ? null : 'done')}
                  >
                    {done ? '✓ Done' : 'Check In'}
                  </button>
                </div>
              )
            })}
          </div>

          {/* Goals Card (Matches Screen 3 Reference!) */}
          <div className="ae-card">
            <div className="ae-card-head">
              <h2 className="ae-card-title">Goals</h2>
              <div style={{ display: 'flex', gap: 8 }}>
                <button
                  type="button"
                  className="ae-btn ae-btn-primary ae-btn-sm"
                  onClick={() => {
                    setMTitle('')
                    setMDate(isoDateOffset(todayIso, 60))
                    setModal('goal')
                  }}
                >
                  +
                </button>
                <button type="button" className="ae-btn ae-btn-sm" onClick={() => nav('/aether/goals')}>
                  All Goals
                </button>
              </div>
            </div>
            {activeGoals.length === 0 ? (
              <div className="ae-empty">Set a fitness, financial, or career goal to track milestone velocity.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {activeGoals.slice(0, 3).map(g => {
                  const pct = computeGoalProgress(g, db.tasks)
                  return (
                    <div key={g.id}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.86rem', fontWeight: 600, marginBottom: 5 }}>
                        <span>{g.title}</span>
                        <span>{pct}%</span>
                      </div>
                      <div className="ae-progress-track">
                        <div className="ae-progress-fill" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TAB 2: HABITS WORKSPACE */}
      {tab === 'habits' && (
        <div className="ae-card">
          <div className="ae-card-head">
            <h2 className="ae-card-title">Daily Habits &amp; Streaks</h2>
            <div style={{ display: 'flex', gap: 8 }}>
              <button type="button" className="ae-btn ae-btn-primary ae-btn-sm" onClick={() => { setMTitle(''); setModal('habit') }}>
                + New Habit
              </button>
              <button type="button" className="ae-btn ae-btn-sm" onClick={() => nav('/aether/habits')}>
                Heatmap &amp; Stats
              </button>
            </div>
          </div>

          {activeHabits.length === 0 ? (
            <div className="ae-empty">Create your first habit to build daily streaks and earn +DEX XP.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {activeHabits.map(h => {
                const st = computeHabitStreak(h, todayIso)
                const done = h.logs[todayIso] === 'done'
                return (
                  <div key={h.id} className="ae-card-soft" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                    <div>
                      <div style={{ fontWeight: 650, fontSize: '0.9rem' }}>{h.title}</div>
                      <div className="ae-mono" style={{ fontSize: '0.72rem', color: 'var(--ae-ink-2)', display: 'flex', alignItems: 'center', gap: 5, marginTop: 2 }}>
                        <AetherIcon name="flame" size={13} style={{ color: 'var(--ae-acc)' }} />
                        <span>{st.current}d streak · {st.completionRate30d}% (30d) · {h.category}</span>
                      </div>
                    </div>
                    <button
                      type="button"
                      className={`ae-btn ae-btn-sm ${done ? 'ae-btn-soft' : 'ae-btn-primary'}`}
                      onClick={() => setHabitStatus(h.id, todayIso, done ? null : 'done')}
                    >
                      {done ? '✓ Completed' : 'Complete'}
                    </button>
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 3: GOALS WORKSPACE */}
      {tab === 'goals' && (
        <div className="ae-card">
          <div className="ae-card-head">
            <h2 className="ae-card-title">Active Goals &amp; Milestones</h2>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="ae-btn ae-btn-primary ae-btn-sm"
                onClick={() => {
                  setMTitle('')
                  setMDate(isoDateOffset(todayIso, 60))
                  setModal('goal')
                }}
              >
                + New Goal
              </button>
              <button type="button" className="ae-btn ae-btn-sm" onClick={() => nav('/aether/goals')}>
                Milestones
              </button>
            </div>
          </div>

          {activeGoals.length === 0 ? (
            <div className="ae-empty">No goals configured yet.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {activeGoals.map(g => {
                const pct = computeGoalProgress(g, db.tasks)
                return (
                  <div key={g.id} className="ae-card-soft">
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                      <div>
                        <strong style={{ fontSize: '0.92rem' }}>{g.title}</strong>
                        <div style={{ fontSize: '0.72rem', color: 'var(--ae-ink-2)' }}>
                          {g.category.toUpperCase()} · Target {g.deadline}
                        </div>
                      </div>
                      <span className="ae-badge ae-badge-acc">{pct}%</span>
                    </div>
                    <div className="ae-progress-track" style={{ marginBottom: 8 }}>
                      <div className="ae-progress-fill" style={{ width: `${pct}%` }} />
                    </div>
                    {!g.useTaskProgress && (
                      <div style={{ display: 'flex', gap: 6 }}>
                        {[25, 50, 75, 100].map(step => (
                          <button
                            key={step}
                            type="button"
                            className="ae-btn ae-btn-sm"
                            onClick={() => logGoalProgress(g.id, step, `Updated to ${step}%`)}
                          >
                            {step}%
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                )
              })}
            </div>
          )}
        </div>
      )}

      {/* TAB 4: UNIFIED CALENDAR AGENDA */}
      {tab === 'calendar' && (
        <div className="ae-card">
          <div className="ae-card-head">
            <h2 className="ae-card-title">Unified 14-Day Schedule &amp; Deadlines</h2>
            <button type="button" className="ae-btn ae-btn-primary ae-btn-sm" onClick={() => nav('/aether/calendar')}>
              Month / Week / Day View
            </button>
          </div>
          {agendaItems.length === 0 ? (
            <div className="ae-empty">No upcoming tasks, bills, reminders, or follow-ups in the next 14 days.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {agendaItems.map(ev => (
                <div
                  key={ev.id}
                  className="ae-card-soft ae-card-interactive"
                  onClick={() => nav(ev.route)}
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
                >
                  <div>
                    <div style={{ fontWeight: 650, fontSize: '0.88rem' }}>{ev.title}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--ae-ink-2)' }}>{ev.date}</div>
                  </div>
                  <span className={`ae-badge ${ev.badge.includes('OVERDUE') ? 'ae-badge-red' : 'ae-badge-acc'}`}>
                    {ev.badge}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* CONNECTED AETHER SCREENS MATRIX */}
      <div style={{ marginTop: 18 }}>
        <div className="ae-eyebrow" style={{ marginBottom: 8 }}>CONNECTED AETHER SYSTEMS</div>
        <div className="ae-grid-4">
          {subModules.map(m => (
            <button
              key={m.path}
              type="button"
              className="ae-quick-tile"
              style={{ alignItems: 'flex-start', padding: '12px' }}
              onClick={() => nav(m.path)}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center' }}>
                <span className="ae-quick-icon" style={{ width: 30, height: 30 }}>
                  <AetherIcon name={m.icon} size={15} />
                </span>
                <span style={{ fontSize: '0.68rem', color: 'var(--ae-ink-2)' }}>{m.metric}</span>
              </div>
              <span style={{ fontSize: '0.82rem', fontWeight: 650, marginTop: 4 }}>{m.title}</span>
            </button>
          ))}
        </div>
      </div>

      {/* QUICK CREATE MODALS */}
      <AetherModal
        open={modal !== null}
        title={modal === 'task' ? 'Create Task' : modal === 'habit' ? 'Create Daily Habit' : 'Create Goal'}
        onClose={() => setModal(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label className="ae-field">
            <span>Title</span>
            <input className="ae-input" value={mTitle} onChange={e => setMTitle(e.target.value)} />
          </label>
          {modal === 'task' && (
            <>
              <div className="ae-grid-2" style={{ gap: 10 }}>
                <label className="ae-field">
                  <span>Priority</span>
                  <select className="ae-select" value={mPriority} onChange={e => setMPriority(e.target.value as TaskPriority)}>
                    <option value="p1">P1 — Critical</option>
                    <option value="p2">P2 — High</option>
                    <option value="p3">P3 — Standard</option>
                  </select>
                </label>
                <label className="ae-field">
                  <span>Due Date</span>
                  <input type="date" className="ae-input" value={mDate} onChange={e => setMDate(e.target.value)} />
                </label>
              </div>
              <button
                type="button"
                className="ae-btn ae-btn-primary"
                onClick={() => {
                  if (!mTitle.trim()) return
                  saveTask({
                    title: mTitle,
                    notes: '',
                    category: 'Life',
                    priority: mPriority,
                    dueDate: mDate || null,
                    dueTime: null,
                    recurring: 'none',
                    subtasks: [],
                    linkedGoalId: null,
                  })
                  setModal(null)
                }}
              >
                Save Task
              </button>
            </>
          )}
          {modal === 'habit' && (
            <>
              <label className="ae-field">
                <span>Category</span>
                <select className="ae-select" value={mHabitCat} onChange={e => setMHabitCat(e.target.value as HabitCategory)}>
                  <option value="morning">Morning Routine</option>
                  <option value="gym">Gym &amp; Mobility</option>
                  <option value="study">Study &amp; Reading</option>
                  <option value="nutrition">Nutrition &amp; Hydration</option>
                  <option value="personal">Personal Discipline</option>
                </select>
              </label>
              <button
                type="button"
                className="ae-btn ae-btn-primary"
                onClick={() => {
                  if (!mTitle.trim()) return
                  saveHabit({
                    title: mTitle,
                    description: mSub,
                    category: mHabitCat,
                    frequency: 'daily',
                    targetDaysPerWeek: 7,
                    customDays: [],
                    reminderTime: null,
                    color: '#f0643b',
                  })
                  setModal(null)
                }}
              >
                Save Habit
              </button>
            </>
          )}
          {modal === 'goal' && (
            <>
              <div className="ae-grid-2" style={{ gap: 10 }}>
                <label className="ae-field">
                  <span>Category</span>
                  <select className="ae-select" value={mGoalCat} onChange={e => setMGoalCat(e.target.value as GoalCategory)}>
                    <option value="fitness">Fitness</option>
                    <option value="financial">Financial</option>
                    <option value="academic">Academic</option>
                    <option value="career">Career</option>
                    <option value="personal">Personal</option>
                  </select>
                </label>
                <label className="ae-field">
                  <span>Target Deadline</span>
                  <input type="date" className="ae-input" value={mDate} onChange={e => setMDate(e.target.value)} />
                </label>
              </div>
              <button
                type="button"
                className="ae-btn ae-btn-primary"
                onClick={() => {
                  if (!mTitle.trim()) return
                  saveGoal({
                    title: mTitle,
                    description: '',
                    category: mGoalCat,
                    horizon: 'short',
                    deadline: mDate,
                    status: 'active',
                    manualProgress: 0,
                    useTaskProgress: false,
                    milestones: [],
                    reminderDate: null,
                  })
                  setModal(null)
                }}
              >
                Save Goal
              </button>
            </>
          )}
        </div>
      </AetherModal>
    </div>
  )
}
