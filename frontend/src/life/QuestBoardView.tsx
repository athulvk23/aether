import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAetherStore } from '../database/useAetherStore.ts'
import { useStore } from '../store/useStore.js'
import { getTodayIso, isoDateOffset, type GymWorkoutSummary } from '../database/lifeScoreEngine.ts'
import { computeRpgSummary } from '../database/rpgEngine.ts'
import { computeAllStreaks } from '../database/streakEngine.ts'
import { AetherPageHeader } from './AetherUI.tsx'

export default function QuestBoardView() {
  const nav = useNavigate()
  const db = useAetherStore(s => s.db)
  const syncRpgWithGym = useAetherStore(s => s.syncRpgWithGym)
  const setHabitStatus = useAetherStore(s => s.setHabitStatus)
  const toggleTaskComplete = useAetherStore(s => s.toggleTaskComplete)
  const toggleLearningResource = useAetherStore(s => s.toggleLearningResource)

  const gymWorkouts: GymWorkoutSummary[] = useStore(
    (s: { S?: { workouts?: GymWorkoutSummary[] } }) => s.S?.workouts ?? []
  )
  const gymRoutines = useStore(
    (s: { S?: { routines?: Array<{ id?: string; name?: string }> } }) => s.S?.routines ?? []
  )

  const todayIso = getTodayIso()
  const [scopeFilter, setScopeFilter] = useState<'all' | 'daily' | 'weekly' | 'main' | 'milestone' | 'missed'>('all')
  const primaryRoutineName = gymRoutines[0]?.name ?? null

  useEffect(() => {
    syncRpgWithGym(gymWorkouts, primaryRoutineName)
  }, [gymWorkouts.length, primaryRoutineName, syncRpgWithGym])

  const streaks = useMemo(() => computeAllStreaks(db, gymWorkouts, todayIso), [db, gymWorkouts, todayIso])
  const rpg = useMemo(
    () => computeRpgSummary(db, 0, streaks.overallDiscipline.current),
    [db, streaks.overallDiscipline.current]
  )

  const dObj = new Date(todayIso + 'T12:00:00')
  const monIso = isoDateOffset(todayIso, -((dObj.getDay() + 6) % 7))
  const sunIso = isoDateOffset(monIso, 6)

  const visibleQuests = useMemo(
    () =>
      db.rpg.quests.filter(q => {
        if (scopeFilter === 'missed') return q.status === 'missed'
        if (q.status === 'missed') return false
        if (scopeFilter === 'daily') return q.scope === 'daily' && q.dueDate === todayIso
        if (scopeFilter === 'weekly') return q.scope === 'weekly' && q.dueDate >= monIso && q.dueDate <= sunIso
        if (scopeFilter === 'main') return q.scope === 'main' || q.scope === 'side'
        if (scopeFilter === 'milestone') return q.scope === 'milestone'
        if (q.scope === 'daily') return q.dueDate === todayIso
        return true
      }),
    [db.rpg.quests, scopeFilter, todayIso, monIso, sunIso]
  )

  const clearedCount = db.rpg.quests.filter(
    q => (q.dueDate >= todayIso || q.scope === 'main' || q.scope === 'milestone') && (q.status === 'completed' || q.status === 'claimed')
  ).length
  const activeCount = db.rpg.quests.filter(q => q.status === 'active').length
  const missedCount = db.rpg.quests.filter(q => q.status === 'missed').length
  const questXpToday = db.rpg.xpLedger
    .filter(e => e.date === todayIso && e.category === 'quest' && e.deltaXp > 0)
    .reduce((s, e) => s + e.deltaXp, 0)

  return (
    <div className="ae-page">
      <AetherPageHeader
        eyebrow="MISSIONS & MILESTONES"
        title="Quest Board"
        subtitle="Daily, weekly, main, and milestone missions synced directly to your real logs."
        backTo="/aether/character"
      />

      <div className="ae-ledger-strip" style={{ marginBottom: 16 }}>
        <div className="ae-ledger-cell">
          <div className="ae-mono" style={{ fontSize: '0.69rem', color: 'var(--ae-ink-2)' }}>Cleared</div>
          <div className="ae-num" style={{ fontSize: '1.38rem', fontWeight: 700, color: 'var(--ae-green)' }}>{clearedCount}</div>
          <div style={{ fontSize: '0.7rem', color: 'var(--ae-ink-3)' }}>{activeCount} active</div>
        </div>
        <div className="ae-ledger-cell">
          <div className="ae-mono" style={{ fontSize: '0.69rem', color: 'var(--ae-ink-2)' }}>Quest XP Today</div>
          <div className="ae-num" style={{ fontSize: '1.38rem', fontWeight: 700, color: 'var(--ae-acc-ink)' }}>+{questXpToday} XP</div>
          <div style={{ fontSize: '0.7rem', color: 'var(--ae-ink-3)' }}>Lv. {rpg.levelInfo.level}</div>
        </div>
        <div className="ae-ledger-cell">
          <div className="ae-mono" style={{ fontSize: '0.69rem', color: 'var(--ae-ink-2)' }}>Quest Streak</div>
          <div className="ae-num" style={{ fontSize: '1.38rem', fontWeight: 700 }}>{streaks.quest.current}d</div>
          <div style={{ fontSize: '0.7rem', color: 'var(--ae-ink-3)' }}>Policy: {streaks.policy}</div>
        </div>
        <div className="ae-ledger-cell">
          <div className="ae-mono" style={{ fontSize: '0.69rem', color: 'var(--ae-ink-2)' }}>Missed</div>
          <div className="ae-num" style={{ fontSize: '1.38rem', fontWeight: 700, color: missedCount > 0 ? 'var(--ae-amber)' : 'var(--ae-ink)' }}>
            {missedCount}
          </div>
          <div style={{ fontSize: '0.7rem', color: 'var(--ae-ink-3)' }}>Audited daily</div>
        </div>
      </div>

      <div className="ae-seg-bar">
        {(
          [
            ['all', 'All Active'],
            ['daily', 'Daily'],
            ['weekly', 'Weekly'],
            ['main', 'Main & Side'],
            ['milestone', 'Milestones'],
            ['missed', `Missed (${missedCount})`],
          ] as const
        ).map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            className={`ae-seg-pill ${scopeFilter === k ? 'active' : ''}`}
            onClick={() => setScopeFilter(k)}
          >
            {lbl}
          </button>
        ))}
      </div>

      {visibleQuests.length === 0 ? (
        <div className="ae-card ae-empty">
          <div style={{ fontWeight: 650, color: 'var(--ae-ink)', marginBottom: 6 }}>No quests in this filter</div>
          <div style={{ marginBottom: 14 }}>
            Create habits, tasks, active goals, savings targets, or OpenGym routines to generate quests automatically.
          </div>
          <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
            <button type="button" className="ae-btn ae-btn-primary" onClick={() => nav('/aether/life')}>
              Open Life Workspace
            </button>
            <button type="button" className="ae-btn" onClick={() => nav('/plan')}>
              Open Gym Routines
            </button>
          </div>
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {visibleQuests.map(q => {
            const isDone = q.status === 'completed' || q.status === 'claimed'
            const pct = q.targetValue > 0 ? Math.min(100, Math.round((q.currentValue * 100) / q.targetValue)) : 0
            return (
              <div
                key={q.id}
                className="ae-card"
                style={{
                  borderLeft: `3px solid ${
                    isDone ? 'var(--ae-green)' : q.status === 'missed' ? 'var(--ae-red)' : 'var(--ae-acc)'
                  }`,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
                  <div style={{ flex: 1 }}>
                    <div style={{ display: 'flex', gap: 6, alignItems: 'center', flexWrap: 'wrap', marginBottom: 4 }}>
                      <span className="ae-badge ae-badge-silver">{q.scope.toUpperCase()}</span>
                      <span className="ae-badge">{q.difficulty.toUpperCase()}</span>
                      <span className="ae-mono" style={{ fontSize: '0.73rem', color: 'var(--ae-acc-ink)', fontWeight: 700 }}>
                        +{q.xpReward} {q.attribute} XP
                      </span>
                    </div>
                    <div style={{ fontSize: '0.96rem', fontWeight: 650, textDecoration: isDone ? 'line-through' : 'none' }}>
                      {q.title}
                    </div>
                    <div style={{ fontSize: '0.78rem', color: 'var(--ae-ink-2)', marginTop: 2 }}>{q.description}</div>
                    <div className="ae-progress-track" style={{ marginTop: 8, height: 6 }}>
                      <div
                        className="ae-progress-fill"
                        style={{ width: `${pct}%`, background: isDone ? 'var(--ae-green)' : undefined }}
                      />
                    </div>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: 'var(--ae-ink-3)', marginTop: 4 }}>
                      <span>Progress: {q.currentValue} / {q.targetValue}</span>
                      <span>Target Date: {q.dueDate}</span>
                    </div>
                  </div>

                  <div>
                    {isDone ? (
                      <span className="ae-badge ae-badge-green">✓ Claimed</span>
                    ) : q.status === 'missed' ? (
                      <span className="ae-badge ae-badge-red">Missed</span>
                    ) : q.domain === 'habit' ? (
                      <button type="button" className="ae-btn ae-btn-primary ae-btn-sm" onClick={() => setHabitStatus(q.sourceRefId, todayIso, 'done')}>
                        Complete
                      </button>
                    ) : q.domain === 'task' ? (
                      <button type="button" className="ae-btn ae-btn-primary ae-btn-sm" onClick={() => toggleTaskComplete(q.sourceRefId)}>
                        Complete
                      </button>
                    ) : q.scope === 'side' && q.domain === 'learning' ? (
                      <button type="button" className="ae-btn ae-btn-primary ae-btn-sm" onClick={() => toggleLearningResource(q.sourceRefId)}>
                        Complete
                      </button>
                    ) : (
                      <button
                        type="button"
                        className="ae-btn ae-btn-sm"
                        onClick={() =>
                          nav(
                            q.domain === 'fitness'
                              ? '/home'
                              : q.domain === 'learning'
                                ? '/aether/learning'
                                : q.domain === 'nutrition'
                                  ? '/aether/nutrition'
                                  : q.domain === 'finance'
                                    ? '/aether/finance'
                                    : '/aether/goals'
                          )
                        }
                      >
                        Open →
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )
          })}
        </div>
      )}
    </div>
  )
}
