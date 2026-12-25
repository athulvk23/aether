import { useEffect, useMemo, useState } from 'react'
import { emptyDailyFocus, useAetherStore } from '../database/useAetherStore.ts'
import { getTodayIso, isHabitScheduledOn } from '../database/lifeScoreEngine.ts'
import { AetherIcon } from './AetherIcons.tsx'
import { OrbitalScoreRing } from './AetherCharts.tsx'
import { AetherPageHeader } from './AetherUI.tsx'

export default function TodaysFocusView() {
  const db = useAetherStore(s => s.db)
  const updateDailyFocus = useAetherStore(s => s.updateDailyFocus)
  const toggleTaskComplete = useAetherStore(s => s.toggleTaskComplete)
  const setHabitStatus = useAetherStore(s => s.setHabitStatus)

  const todayIso = getTodayIso()
  const focus = db.dailyFocus[todayIso] ?? emptyDailyFocus(todayIso)

  const openTasks = useMemo(() => db.tasks.filter(t => !t.completed), [db.tasks])
  const todayTasks = useMemo(
    () => db.tasks.filter(t => t.dueDate === todayIso || (!t.completed && t.dueDate !== null && t.dueDate < todayIso)),
    [db.tasks, todayIso]
  )
  const todayHabits = useMemo(
    () => db.habits.filter(h => !h.archived && (h.logs[todayIso] === 'done' || isHabitScheduledOn(h, todayIso))),
    [db.habits, todayIso]
  )

  // Focus Timer state
  const [durationMin, setDurationMin] = useState(25)
  const [secondsLeft, setSecondsLeft] = useState(25 * 60)
  const [running, setRunning] = useState(false)

  useEffect(() => {
    if (!running) return
    const id = setInterval(() => {
      setSecondsLeft(prev => {
        if (prev <= 1) {
          setRunning(false)
          updateDailyFocus(todayIso, cur => ({
            ...cur,
            focusMinutesLogged: cur.focusMinutesLogged + durationMin,
          }))
          return durationMin * 60
        }
        return prev - 1
      })
    }, 1000)
    return () => clearInterval(id)
  }, [running, durationMin, todayIso, updateDailyFocus])

  const selectTimerPreset = (mins: number) => {
    setRunning(false)
    setDurationMin(mins)
    setSecondsLeft(mins * 60)
  }

  // Daily Completion Percentage across Top 3 + Today Tasks + Today Habits + Daily Goal
  const completionPct = useMemo(() => {
    const filledPriorities = focus.priorities.filter(p => p.text.trim().length > 0)
    const donePriorities = filledPriorities.filter(p => p.done).length
    const doneTasks = todayTasks.filter(t => t.completed).length
    const doneHabits = todayHabits.filter(h => h.logs[todayIso] === 'done').length
    const hasGoal = focus.dailyGoalText.trim().length > 0 ? 1 : 0
    const doneGoal = hasGoal && focus.dailyGoalDone ? 1 : 0

    const total = filledPriorities.length + todayTasks.length + todayHabits.length + hasGoal
    if (total === 0) return 0
    return Math.round(((donePriorities + doneTasks + doneHabits + doneGoal) * 100) / total)
  }, [focus, todayTasks, todayHabits, todayIso])

  const mm = String(Math.floor(secondsLeft / 60)).padStart(2, '0')
  const ss = String(secondsLeft % 60).padStart(2, '0')

  return (
    <div className="ae-page">
      <AetherPageHeader
        eyebrow="EXECUTION COCKPIT"
        title="Today's Focus"
        subtitle="Lock in your Top 3 non-negotiable priorities and execute without distraction."
        backTo="/aether/life"
      />

      <div className="ae-grid-2" style={{ marginBottom: 14 }}>
        {/* Daily Completion + Main Daily Goal */}
        <div className="ae-card ae-card-hero" style={{ display: 'flex', alignItems: 'center', gap: 18 }}>
          <OrbitalScoreRing
            score={completionPct}
            size={112}
            strokeWidth={9}
            label="COMPLETE"
            sublabel={`${focus.focusMinutesLogged}m focus`}
          />
          <div style={{ flex: 1 }}>
            <div style={{ fontSize: '0.76rem', color: 'var(--ae-acc)', fontWeight: 600, marginBottom: 6 }}>
              SINGLE DAILY OUTCOME GOAL
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <button
                type="button"
                className={`ae-check ${focus.dailyGoalDone ? 'done' : ''}`}
                onClick={() =>
                  updateDailyFocus(todayIso, cur => ({ ...cur, dailyGoalDone: !cur.dailyGoalDone }))
                }
              >
                {focus.dailyGoalDone && <AetherIcon name="check" size={13} />}
              </button>
              <input
                className="ae-input"
                placeholder="If only one thing gets done today..."
                value={focus.dailyGoalText}
                onChange={e =>
                  updateDailyFocus(todayIso, cur => ({ ...cur, dailyGoalText: e.target.value }))
                }
              />
            </div>
          </div>
        </div>

        {/* Focus Timer */}
        <div className="ae-card">
          <div className="ae-card-head">
            <h2 className="ae-card-title">
              <AetherIcon name="clock" size={17} style={{ color: 'var(--ae-acc)' }} />
              <span>Deep Focus Timer</span>
            </h2>
            <div style={{ display: 'flex', gap: 5 }}>
              {[15, 25, 45, 60].map(m => (
                <button
                  key={m}
                  type="button"
                  className={`ae-btn ae-btn-sm ${durationMin === m ? 'ae-btn-soft' : ''}`}
                  onClick={() => selectTimerPreset(m)}
                >
                  {m}m
                </button>
              ))}
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: 8 }}>
            <div style={{ fontSize: '2.35rem', fontWeight: 700, letterSpacing: '-0.03em' }}>
              {mm}:{ss}
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="ae-btn ae-btn-primary"
                onClick={() => setRunning(r => !r)}
              >
                <AetherIcon name={running ? 'pause' : 'play'} size={15} />
                <span>{running ? 'Pause' : 'Start'}</span>
              </button>
              <button
                type="button"
                className="ae-icon-btn"
                onClick={() => {
                  setRunning(false)
                  setSecondsLeft(durationMin * 60)
                }}
                aria-label="Reset timer"
              >
                <AetherIcon name="reset" size={16} />
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Manual Top 3 Priorities */}
      <div className="ae-card" style={{ marginBottom: 14 }}>
        <div className="ae-card-head">
          <h2 className="ae-card-title">
            <AetherIcon name="focus" size={18} style={{ color: 'var(--ae-acc)' }} />
            <span>Top 3 Priorities (Manual Selection)</span>
          </h2>
        </div>
        {focus.priorities.map((slot, idx) => (
          <div key={slot.id} className="ae-row" style={{ flexWrap: 'wrap', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1, minWidth: 220 }}>
              <button
                type="button"
                className={`ae-check ${slot.done ? 'done' : ''}`}
                onClick={() =>
                  updateDailyFocus(todayIso, cur => ({
                    ...cur,
                    priorities: cur.priorities.map(p => (p.id === slot.id ? { ...p, done: !p.done } : p)),
                  }))
                }
              >
                {slot.done && <AetherIcon name="check" size={13} />}
              </button>
              <span className="ae-badge ae-badge-acc">#{idx + 1}</span>
              <input
                className="ae-input"
                placeholder={`Enter Priority #${idx + 1} or pick from open tasks...`}
                value={slot.text}
                onChange={e =>
                  updateDailyFocus(todayIso, cur => ({
                    ...cur,
                    priorities: cur.priorities.map(p =>
                      p.id === slot.id ? { ...p, text: e.target.value } : p
                    ),
                  }))
                }
              />
            </div>
            {openTasks.length > 0 && (
              <select
                className="ae-select"
                style={{ width: 'auto', maxWidth: 210, fontSize: '0.78rem', padding: '8px 10px' }}
                value={slot.linkedTaskId ?? ''}
                onChange={e => {
                  const picked = openTasks.find(t => t.id === e.target.value)
                  updateDailyFocus(todayIso, cur => ({
                    ...cur,
                    priorities: cur.priorities.map(p =>
                      p.id === slot.id
                        ? {
                            ...p,
                            linkedTaskId: picked?.id ?? null,
                            text: picked ? picked.title : p.text,
                          }
                        : p
                    ),
                  }))
                }}
              >
                <option value="">Link existing task...</option>
                {openTasks.map(t => (
                  <option key={t.id} value={t.id}>
                    {t.title}
                  </option>
                ))}
              </select>
            )}
          </div>
        ))}
      </div>

      {/* Daily Task List + Habit Checklist */}
      <div className="ae-grid-2">
        <div className="ae-card">
          <div className="ae-card-head">
            <h2 className="ae-card-title">Daily Task Checklist</h2>
            <span className="ae-badge">
              {todayTasks.filter(t => t.completed).length}/{todayTasks.length}
            </span>
          </div>
          {todayTasks.length === 0 ? (
            <div className="ae-empty">No tasks scheduled for today.</div>
          ) : (
            todayTasks.map(t => (
              <div key={t.id} className="ae-row">
                <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                  <button
                    type="button"
                    className={`ae-check ${t.completed ? 'done' : ''}`}
                    onClick={() => toggleTaskComplete(t.id)}
                  >
                    {t.completed && <AetherIcon name="check" size={13} />}
                  </button>
                  <span style={{ textDecoration: t.completed ? 'line-through' : 'none', opacity: t.completed ? 0.6 : 1 }}>
                    {t.title}
                  </span>
                </div>
                <span className="ae-badge">{t.priority.toUpperCase()}</span>
              </div>
            ))
          )}
        </div>

        <div className="ae-card">
          <div className="ae-card-head">
            <h2 className="ae-card-title">Habit Checklist</h2>
            <span className="ae-badge">
              {todayHabits.filter(h => h.logs[todayIso] === 'done').length}/{todayHabits.length}
            </span>
          </div>
          {todayHabits.length === 0 ? (
            <div className="ae-empty">No habits scheduled today.</div>
          ) : (
            todayHabits.map(h => {
              const done = h.logs[todayIso] === 'done'
              return (
                <div key={h.id} className="ae-row">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <button
                      type="button"
                      className={`ae-check ${done ? 'done' : ''}`}
                      onClick={() => setHabitStatus(h.id, todayIso, done ? null : 'done')}
                    >
                      {done && <AetherIcon name="check" size={13} />}
                    </button>
                    <span style={{ textDecoration: done ? 'line-through' : 'none', opacity: done ? 0.6 : 1 }}>
                      {h.title}
                    </span>
                  </div>
                  <span className="ae-badge" style={{ textTransform: 'capitalize' }}>
                    {h.category}
                  </span>
                </div>
              )
            })
          )}
        </div>
      </div>
    </div>
  )
}
