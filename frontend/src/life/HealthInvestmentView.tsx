import { useMemo } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAetherStore } from '../database/useAetherStore.ts'
import { useStore } from '../store/useStore.js'
import { getTodayIso, isoDateOffset, type GymWorkoutSummary } from '../database/lifeScoreEngine.ts'
import { calibrateCharacterPhysique } from '../database/physiqueEngine.ts'
import { computeAllStreaks } from '../database/streakEngine.ts'
import { AetherBarChart, OrbitalScoreRing } from './AetherCharts.tsx'
import { AetherPageHeader } from './AetherUI.tsx'

export default function HealthInvestmentView() {
  const nav = useNavigate()
  const db = useAetherStore(s => s.db)
  const gymWorkouts: GymWorkoutSummary[] = useStore(
    (s: { S?: { workouts?: GymWorkoutSummary[] } }) => s.S?.workouts ?? []
  )
  const todayIso = getTodayIso()

  const streaks = useMemo(() => computeAllStreaks(db, gymWorkouts, todayIso), [db, gymWorkouts, todayIso])
  const morph = useMemo(
    () => calibrateCharacterPhysique(db.character, db.bodyLogs, gymWorkouts, 1, streaks.overallDiscipline.current),
    [db.character, db.bodyLogs, gymWorkouts, streaks.overallDiscipline.current]
  )

  const metrics = useMemo(() => {
    const start30 = isoDateOffset(todayIso, -29)
    const start7 = isoDateOffset(todayIso, -6)

    const gym30 = gymWorkouts.filter(w => w.d >= start30 && w.d <= todayIso)
    const gym7 = gymWorkouts.filter(w => w.d >= start7 && w.d <= todayIso)
    const totalVol30 = Math.round(gym30.reduce((s, w) => s + (w.vol ?? 0), 0))
    const totalMin30 = Math.round(gym30.reduce((s, w) => s + (w.dur ?? 0) / 60, 0))

    const mealsToday = db.mealLogs.filter(m => m.date === todayIso)
    const proteinToday = Math.round(mealsToday.reduce((s, m) => s + m.proteinG, 0))
    const kcalToday = Math.round(mealsToday.reduce((s, m) => s + m.calories, 0))
    const waterToday = db.waterLogs[todayIso] ?? 0

    const sleepEntries = db.bodyLogs.filter(b => b.sleepHours !== null && b.date >= start30)
    const avgSleep =
      sleepEntries.length > 0
        ? Math.round((sleepEntries.reduce((s, b) => s + (b.sleepHours ?? 0), 0) / sleepEntries.length) * 10) / 10
        : null

    // Weekly training + hydration + protein composite score (0..100 non-medical wellness index)
    const freqScore = Math.min(1, gym7.length / Math.max(1, db.character.workoutFreqTarget || 4))
    const protScore = db.nutritionTargets.proteinG > 0 ? Math.min(1, proteinToday / db.nutritionTargets.proteinG) : 0.5
    const waterScore = db.nutritionTargets.waterMl > 0 ? Math.min(1, waterToday / db.nutritionTargets.waterMl) : 0.5
    const sleepScore = avgSleep !== null ? Math.min(1, avgSleep / 7.5) : 0.65
    const healthCapitalScore = Math.round((freqScore * 0.35 + protScore * 0.25 + waterScore * 0.2 + sleepScore * 0.2) * 100)

    const last7Bars = Array.from({ length: 7 }, (_, idx) => {
      const iso = isoDateOffset(todayIso, -(6 - idx))
      const dayVol = gymWorkouts
        .filter(w => w.d === iso)
        .reduce((s, w) => s + Math.max(1, Math.round((w.vol ?? 600) / 100)), 0)
      return {
        label: iso.slice(8),
        value: dayVol,
      }
    })

    return {
      gym30Count: gym30.length,
      gym7Count: gym7.length,
      totalVol30,
      totalMin30,
      proteinToday,
      kcalToday,
      waterToday,
      avgSleep,
      healthCapitalScore,
      last7Bars,
    }
  }, [db, gymWorkouts, todayIso])

  return (
    <div className="ae-page">
      <AetherPageHeader
        eyebrow="PHYSICAL & LONGEVITY CAPITAL"
        title="Health Investment Tracker"
        subtitle="Unified wellness telemetry across OpenGym training, nutrition, hydration, recovery, and body composition."
        backTo="/aether/life"
        actions={
          <button type="button" className="ae-btn ae-btn-primary" onClick={() => nav('/aether/body')}>
            Body Progress →
          </button>
        }
      />

      {/* Hero Health Capital Score */}
      <div className="ae-card" style={{ display: 'flex', alignItems: 'center', gap: 18, marginBottom: 16, flexWrap: 'wrap' }}>
        <OrbitalScoreRing
          score={metrics.healthCapitalScore}
          size={124}
          label="Health Index"
          sublabel={`${streaks.workout.current}d Gym Streak`}
        />
        <div style={{ flex: 1, minWidth: 220 }}>
          <div className="ae-eyebrow">COMPOUNDING PHYSICAL DIVIDENDS</div>
          <h2 style={{ margin: '2px 0 6px', fontSize: '1.2rem' }}>{morph.categoryLabel}</h2>
          <p style={{ margin: 0, fontSize: '0.8rem', color: 'var(--ae-ink-2)' }}>
            {metrics.gym30Count} OpenGym sessions in the last 30 days ({metrics.totalVol30.toLocaleString()} vol · {metrics.totalMin30} active min). Personal fitness & wellness tracking only—not medical advice.
          </p>
          <div style={{ display: 'flex', gap: 8, marginTop: 10, flexWrap: 'wrap' }}>
            <button type="button" className="ae-btn ae-btn-primary" onClick={() => nav('/home')}>
              Open AETHER Gym
            </button>
            <button type="button" className="ae-btn ae-btn-ghost" onClick={() => nav('/aether/nutrition')}>
              Nutrition & Hydration
            </button>
          </div>
        </div>
      </div>

      {/* 4 Pillar Metrics */}
      <div className="ae-grid-4" style={{ marginBottom: 16 }}>
        <div className="ae-card" style={{ padding: 12 }}>
          <div style={{ fontSize: '0.7rem', color: 'var(--ae-ink-2)' }}>7-Day Training</div>
          <div style={{ fontSize: '1.3rem', fontWeight: 700 }}>
            {metrics.gym7Count} / {db.character.workoutFreqTarget}
          </div>
          <div style={{ fontSize: '0.7rem', color: 'var(--ae-ink-3)' }}>{streaks.weeklyWorkoutWeeks}w weekly streak</div>
        </div>
        <div className="ae-card" style={{ padding: 12 }}>
          <div style={{ fontSize: '0.7rem', color: 'var(--ae-ink-2)' }}>Protein & Intake</div>
          <div style={{ fontSize: '1.3rem', fontWeight: 700 }}>{metrics.proteinToday}g</div>
          <div style={{ fontSize: '0.7rem', color: 'var(--ae-ink-3)' }}>
            {metrics.kcalToday} / {db.nutritionTargets.calories} kcal
          </div>
        </div>
        <div className="ae-card" style={{ padding: 12 }}>
          <div style={{ fontSize: '0.7rem', color: 'var(--ae-ink-2)' }}>Hydration Today</div>
          <div style={{ fontSize: '1.3rem', fontWeight: 700 }}>{metrics.waterToday} ml</div>
          <div style={{ fontSize: '0.7rem', color: 'var(--ae-ink-3)' }}>Target {db.nutritionTargets.waterMl} ml</div>
        </div>
        <div className="ae-card" style={{ padding: 12 }}>
          <div style={{ fontSize: '0.7rem', color: 'var(--ae-ink-2)' }}>Avg Sleep (30d)</div>
          <div style={{ fontSize: '1.3rem', fontWeight: 700 }}>
            {metrics.avgSleep !== null ? `${metrics.avgSleep}h` : '—'}
          </div>
          <div style={{ fontSize: '0.7rem', color: 'var(--ae-ink-3)' }}>Logged via Body Check-Ins</div>
        </div>
      </div>

      {/* 7-Day Training Load & Milestones */}
      <div className="ae-grid-2">
        <div className="ae-card">
          <h3 className="ae-card-title" style={{ marginBottom: 8 }}>7-Day OpenGym Training Load Index</h3>
          <AetherBarChart data={metrics.last7Bars} height={140} />
        </div>

        <div className="ae-card">
          <h3 className="ae-card-title" style={{ marginBottom: 8 }}>Transformation Milestones</h3>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div className="ae-card-soft" style={{ padding: '9px 12px', display: 'flex', justifyContent: 'space-between' }}>
              <span>Total OpenGym Workouts Completed</span>
              <strong>{gymWorkouts.length}</strong>
            </div>
            <div className="ae-card-soft" style={{ padding: '9px 12px', display: 'flex', justifyContent: 'space-between' }}>
              <span>Body Composition Check-Ins</span>
              <strong>{db.bodyLogs.length + db.weightLogs.length}</strong>
            </div>
            <div className="ae-card-soft" style={{ padding: '9px 12px', display: 'flex', justifyContent: 'space-between' }}>
              <span>Estimated Lean Mass Index (FFMI)</span>
              <strong>{morph.ffmiEstimate}</strong>
            </div>
            <div className="ae-card-soft" style={{ padding: '9px 12px', display: 'flex', justifyContent: 'space-between' }}>
              <span>Current Body Mass & BMI</span>
              <strong>
                {db.character.weightKg} kg (BMI {morph.bmi})
              </strong>
            </div>
          </div>
        </div>
      </div>
    </div>
  )
}
