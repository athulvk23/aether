import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { useAetherStore } from '../database/useAetherStore.ts'
import {
  computeGoalProgress,
  computeLifeScore,
  getTodayIso,
  isHabitScheduledOn,
  isoDateOffset,
  type GymWorkoutSummary,
} from '../database/lifeScoreEngine.ts'
import { computeRpgSummary } from '../database/rpgEngine.ts'
import { computeAllStreaks } from '../database/streakEngine.ts'
import { analyzePersonalIntelligence } from '../database/personalIntelligence.ts'
import { formatMinor } from '../database/financeEngine.ts'
import { AetherAreaChart, AetherBarChart } from './AetherCharts.tsx'
import { AetherPageHeader } from './AetherUI.tsx'

export default function WeeklyInsightsView() {
  const nav = useNavigate()
  const db = useAetherStore(s => s.db)
  const gymState = useStore(
    (s: { S: { workouts?: GymWorkoutSummary[]; bodyweight?: Array<{ d: string; w: number }>; unit?: string } }) => s.S
  )
  const gymWorkouts = useMemo(
    () => (Array.isArray(gymState?.workouts) ? gymState.workouts : []),
    [gymState?.workouts]
  )

  const todayIso = getTodayIso()
  const weekStartIso = isoDateOffset(todayIso, -6)
  const days7 = useMemo(
    () => Array.from({ length: 7 }, (_, i) => isoDateOffset(todayIso, -(6 - i))),
    [todayIso]
  )

  const streaks = useMemo(() => computeAllStreaks(db, gymWorkouts, todayIso), [db, gymWorkouts, todayIso])
  const rpg = useMemo(
    () => computeRpgSummary(db, 0, streaks.overallDiscipline.current),
    [db, streaks.overallDiscipline.current]
  )
  const intelligence = useMemo(
    () => analyzePersonalIntelligence(db, gymWorkouts, todayIso),
    [db, gymWorkouts, todayIso]
  )

  const metrics = useMemo(() => {
    let hDone = 0
    let hSched = 0
    for (const d of days7) {
      for (const h of db.habits.filter(x => !x.archived)) {
        if (h.logs[d] === 'done') {
          hDone++
          hSched++
        } else if (isHabitScheduledOn(h, d)) {
          hSched++
        }
      }
    }
    const habitPct = hSched > 0 ? Math.round((hDone * 100) / hSched) : 0

    const tasksCompleted = db.tasks.filter(t => {
      if (!t.completed || !t.completedAt) return false
      const dt = new Date(t.completedAt)
      const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
      return iso >= weekStartIso && iso <= todayIso
    }).length

    const gymSessions = gymWorkouts.filter(w => w.d >= weekStartIso && w.d <= todayIso)

    const studyMin = db.studySessions
      .filter(s => s.date >= weekStartIso && s.date <= todayIso)
      .reduce((a, s) => a + s.durationMinutes, 0)

    const weekTx = db.transactions.filter(t => t.date >= weekStartIso && t.date <= todayIso)
    const spentMinor = weekTx.filter(t => t.kind === 'expense').reduce((a, t) => a + t.amountMinor, 0)
    const incomeMinor = weekTx.filter(t => t.kind === 'income').reduce((a, t) => a + t.amountMinor, 0)

    const loggedNutritionDays = days7.filter(d => db.mealLogs.some(m => m.date === d)).length
    const nutritionPct = Math.round((loggedNutritionDays * 100) / 7)

    const xpGained7d = db.rpg.xpLedger
      .filter(e => e.date >= weekStartIso && e.date <= todayIso)
      .reduce((s, e) => s + e.deltaXp, 0)

    const activeGoals = db.goals.filter(g => g.status === 'active')
    const avgGoalPct =
      activeGoals.length > 0
        ? Math.round(activeGoals.reduce((s, g) => s + computeGoalProgress(g, db.tasks), 0) / activeGoals.length)
        : 0

    const scoreSeries = days7.map(d => ({
      label: d.slice(5),
      value: computeLifeScore(db, gymWorkouts, d).totalScore,
    }))

    const habitDailyBars = days7.map(d => ({
      label: d.slice(8),
      value: db.habits.filter(h => !h.archived && h.logs[d] === 'done').length,
    }))

    return {
      habitPct,
      hDone,
      hSched,
      tasksCompleted,
      gymCount: gymSessions.length,
      studyHours: (studyMin / 60).toFixed(1),
      spentMinor,
      netCashflowMinor: incomeMinor - spentMinor,
      nutritionPct,
      loggedNutritionDays,
      xpGained7d,
      avgGoalPct,
      scoreSeries,
      habitDailyBars,
    }
  }, [db, gymWorkouts, days7, weekStartIso, todayIso])

  const cur = db.profile.currency

  return (
    <div className="ae-page">
      <AetherPageHeader
        eyebrow="7-DAY EXECUTIVE REVIEW"
        title="Weekly Insights"
        subtitle={`${weekStartIso} → ${todayIso} · Grounded strictly in verified local records.`}
        backTo="/aether/life"
      />

      {/* 8-METRIC SUMMARY GRID */}
      <div className="ae-grid-4" style={{ marginBottom: 14 }}>
        <div className="ae-card" style={{ padding: 12 }}>
          <div style={{ fontSize: '0.7rem', color: 'var(--ae-ink-2)' }}>Life Score Δ</div>
          <div style={{ fontSize: '1.32rem', fontWeight: 750 }}>
            {intelligence.lifeScoreToday}{' '}
            <span style={{ fontSize: '0.8rem', color: intelligence.lifeScoreDelta7d >= 0 ? 'var(--ae-green)' : 'var(--ae-amber)' }}>
              ({intelligence.lifeScoreDelta7d >= 0 ? `+${intelligence.lifeScoreDelta7d}` : intelligence.lifeScoreDelta7d})
            </span>
          </div>
          <div style={{ fontSize: '0.68rem', color: 'var(--ae-ink-3)' }}>7-day trajectory</div>
        </div>

        <div className="ae-card" style={{ padding: 12 }}>
          <div style={{ fontSize: '0.7rem', color: 'var(--ae-ink-2)' }}>Commander XP (7d)</div>
          <div className="ae-num" style={{ fontSize: '1.32rem', fontWeight: 700, color: 'var(--ae-acc-ink)' }}>
            {metrics.xpGained7d >= 0 ? `+${metrics.xpGained7d}` : metrics.xpGained7d} XP
          </div>
          <div style={{ fontSize: '0.68rem', color: 'var(--ae-ink-3)' }}>Lv.{rpg.levelInfo.level} · {streaks.overallDiscipline.current}d streak</div>
        </div>

        <div className="ae-card" style={{ padding: 12 }}>
          <div style={{ fontSize: '0.7rem', color: 'var(--ae-ink-2)' }}>Habits &amp; Tasks</div>
          <div style={{ fontSize: '1.32rem', fontWeight: 750 }}>{metrics.habitPct}%</div>
          <div style={{ fontSize: '0.68rem', color: 'var(--ae-ink-3)' }}>{metrics.hDone} habits · {metrics.tasksCompleted} tasks done</div>
        </div>

        <div className="ae-card" style={{ padding: 12 }}>
          <div style={{ fontSize: '0.7rem', color: 'var(--ae-ink-2)' }}>Gym &amp; Fuel</div>
          <div style={{ fontSize: '1.32rem', fontWeight: 750 }}>{metrics.gymCount} sessions</div>
          <div style={{ fontSize: '0.68rem', color: 'var(--ae-ink-3)' }}>Nutrition logged {metrics.loggedNutritionDays}/7d ({metrics.nutritionPct}%)</div>
        </div>

        <div className="ae-card" style={{ padding: 12 }}>
          <div style={{ fontSize: '0.7rem', color: 'var(--ae-ink-2)' }}>Study Hours</div>
          <div style={{ fontSize: '1.32rem', fontWeight: 750 }}>{metrics.studyHours}h</div>
          <div style={{ fontSize: '0.68rem', color: 'var(--ae-ink-3)' }}>7-day deep study</div>
        </div>

        <div className="ae-card" style={{ padding: 12 }}>
          <div style={{ fontSize: '0.7rem', color: 'var(--ae-ink-2)' }}>Goal Velocity</div>
          <div style={{ fontSize: '1.32rem', fontWeight: 750 }}>{metrics.avgGoalPct}%</div>
          <div style={{ fontSize: '0.68rem', color: 'var(--ae-ink-3)' }}>Mean active goal completion</div>
        </div>

        <div className="ae-card" style={{ padding: 12 }}>
          <div style={{ fontSize: '0.7rem', color: 'var(--ae-ink-2)' }}>7-Day Spend</div>
          <div style={{ fontSize: '1.32rem', fontWeight: 750 }}>{formatMinor(metrics.spentMinor, cur)}</div>
          <div style={{ fontSize: '0.68rem', color: 'var(--ae-ink-3)' }}>Recorded expenses</div>
        </div>

        <div className="ae-card" style={{ padding: 12 }}>
          <div style={{ fontSize: '0.7rem', color: 'var(--ae-ink-2)' }}>7-Day Cashflow</div>
          <div style={{ fontSize: '1.32rem', fontWeight: 750, color: metrics.netCashflowMinor >= 0 ? 'var(--ae-green)' : 'var(--ae-amber)' }}>
            {formatMinor(metrics.netCashflowMinor, cur, { signed: true })}
          </div>
          <div style={{ fontSize: '0.68rem', color: 'var(--ae-ink-3)' }}>Income minus outflows</div>
        </div>
      </div>

      {/* PROGRESS CHARTS */}
      <div className="ae-grid-2" style={{ marginBottom: 14 }}>
        <div className="ae-card">
          <h3 className="ae-card-title" style={{ marginBottom: 8 }}>7-Day Life Score Trajectory</h3>
          <AetherAreaChart points={metrics.scoreSeries} height={135} color="var(--ae-acc)" />
        </div>
        <div className="ae-card">
          <h3 className="ae-card-title" style={{ marginBottom: 8 }}>Daily Habits Completed</h3>
          <AetherBarChart data={metrics.habitDailyBars} height={135} color="var(--ae-green)" />
        </div>
      </div>

      {/* WINS, BOTTLENECKS & NEXT WEEK'S FOCUS */}
      <div className="ae-grid-2">
        <div className="ae-card">
          <h3 className="ae-card-title" style={{ marginBottom: 10 }}>Wins &amp; Positive Momentum</h3>
          {intelligence.wins.length === 0 ? (
            <div className="ae-empty">Complete habits, workouts, study sessions, or savings deposits this week to surface verified wins.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {intelligence.wins.map(w => (
                <div key={w.id} className="ae-card-soft" style={{ borderLeft: '3px solid var(--ae-green)' }}>
                  <div style={{ fontWeight: 650, fontSize: '0.86rem' }}>{w.title}</div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--ae-ink-2)', marginTop: 2 }}>{w.detail}</div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="ae-card">
          <h3 className="ae-card-title" style={{ marginBottom: 10 }}>Areas Needing Focus Next Week</h3>
          {intelligence.bottlenecks.length === 0 && intelligence.recommendedFocus.length === 0 ? (
            <div className="ae-empty">No critical bottlenecks detected. Set next week&apos;s goals to keep pushing upward.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {intelligence.bottlenecks.map(b => (
                <div
                  key={b.id}
                  className="ae-card-soft ae-card-interactive"
                  onClick={() => nav(b.actionRoute)}
                  style={{ borderLeft: '3px solid var(--ae-amber)' }}
                >
                  <div style={{ fontWeight: 650, fontSize: '0.86rem' }}>{b.title}</div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--ae-ink-2)', marginTop: 2 }}>{b.detail}</div>
                </div>
              ))}
              {intelligence.recommendedFocus.slice(0, 2).map(rec => (
                <div
                  key={rec.id}
                  className="ae-card-soft ae-card-interactive"
                  onClick={() => nav(rec.route)}
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                >
                  <div>
                    <div style={{ fontSize: '0.84rem', fontWeight: 650 }}>Recommended: {rec.title}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--ae-ink-2)' }}>{rec.reason}</div>
                  </div>
                  <span className="ae-badge ae-badge-acc">{rec.priorityBadge}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
