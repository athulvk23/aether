import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { effectiveRoutines } from '../lib/history.js'
import { emptyDailyFocus, useAetherStore } from '../database/useAetherStore.ts'
import {
  computeGoalProgress,
  computeLifeScore,
  getTodayIso,
  isHabitScheduledOn,
  isoDateOffset,
  type GymWorkoutSummary,
} from '../database/lifeScoreEngine.ts'
import {
  EXPENSE_CATEGORIES,
  computeMonthFinanceSummary,
  computeWealthSummary,
  formatMinor,
  parseMajorToMinor,
} from '../database/financeEngine.ts'
import { calibrateCharacterPhysique } from '../database/physiqueEngine.ts'
import {
  computeHunterSystemStatus,
  computeRpgSummary,
  deriveCommanderSkillsAndPerks,
  RPG_ATTRIBUTES,
} from '../database/rpgEngine.ts'
import { computeRpgGearProgression } from '../database/rpgLoadoutEngine.ts'
import { computeAllStreaks } from '../database/streakEngine.ts'
import { analyzePersonalIntelligence } from '../database/personalIntelligence.ts'
import type { GoalCategory, TaskPriority } from '../database/types.ts'
import { AetherIcon, AetherLogoMark } from './AetherIcons.tsx'
import { OrbitalScoreRing } from './AetherCharts.tsx'
import {
  AetherModal,
  AetherProfileSettingsButton,
  AetherScreenLauncherButton,
  AetherThemeToggleButton,
} from './AetherUI.tsx'
import { UnifiedMealComposerModal } from './UnifiedMealComposerModal.tsx'
import { EvolutionFormPortrait, RankHexBadge } from './EvolutionFormPortrait.tsx'

function greetingForHour(h: number): string {
  if (h < 5) return 'Late night'
  if (h < 12) return 'Good morning'
  if (h < 17) return 'Good afternoon'
  return 'Good evening'
}

function dayPhaseForHour(h: number): { label: string; wakingPct: number } {
  // Waking horizon: 06:00 -> 23:00 (17h window)
  const clamped = Math.max(0, Math.min(100, Math.round(((h - 6) / 17) * 100)))
  if (h < 6) return { label: 'Recovery Hours', wakingPct: 0 }
  if (h < 12) return { label: 'Morning Window', wakingPct: clamped }
  if (h < 17) return { label: 'Midday Block', wakingPct: clamped }
  if (h < 21) return { label: 'Evening Block', wakingPct: clamped }
  return { label: 'Wind-Down', wakingPct: Math.min(100, clamped) }
}

export default function DashboardView() {
  const nav = useNavigate()
  const db = useAetherStore(s => s.db)
  const updateCharacter = useAetherStore(s => s.updateCharacter)
  const syncRpgWithGym = useAetherStore(s => s.syncRpgWithGym)
  const setHabitStatus = useAetherStore(s => s.setHabitStatus)
  const toggleTaskComplete = useAetherStore(s => s.toggleTaskComplete)
  const updateDailyFocus = useAetherStore(s => s.updateDailyFocus)
  const saveTask = useAetherStore(s => s.saveTask)
  const saveTransaction = useAetherStore(s => s.saveTransaction)
  const setWaterMl = useAetherStore(s => s.setWaterMl)
  const saveBodyLog = useAetherStore(s => s.saveBodyLog)
  const saveJournalEntry = useAetherStore(s => s.saveJournalEntry)
  const saveGoal = useAetherStore(s => s.saveGoal)

  // Protected OpenGym read-only adapter
  const gymState = useStore(
    (s: { S: { workouts?: GymWorkoutSummary[]; active?: { start?: number } | null; unit?: string } }) => s.S
  )
  const gymWorkouts: GymWorkoutSummary[] = useMemo(
    () => (Array.isArray(gymState?.workouts) ? gymState.workouts : []),
    [gymState?.workouts]
  )

  const todayIso = getTodayIso()
  const [clockNow, setClockNow] = useState(() => new Date())
  useEffect(() => {
    const t = window.setInterval(() => setClockNow(new Date()), 30_000)
    return () => window.clearInterval(t)
  }, [])

  const formattedDate = clockNow.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'short',
    day: 'numeric',
  })
  const timeHHMM = clockNow.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  })
  const dayPhase = dayPhaseForHour(clockNow.getHours())

  const plannedGymRoutines = useMemo(() => {
    try {
      return effectiveRoutines(gymState, todayIso) as Array<{ id: string; name: string; ex?: unknown[] }>
    } catch {
      return []
    }
  }, [gymState, todayIso])
  const primaryScheduledRoutine = plannedGymRoutines[0]?.name ?? null

  useEffect(() => {
    syncRpgWithGym(gymWorkouts, primaryScheduledRoutine)
  }, [gymWorkouts.length, primaryScheduledRoutine, syncRpgWithGym])

  const streaks = useMemo(() => computeAllStreaks(db, gymWorkouts, todayIso), [db, gymWorkouts, todayIso])
  const lifeScore = useMemo(() => computeLifeScore(db, gymWorkouts, todayIso), [db, gymWorkouts, todayIso])
  const rpg = useMemo(
    () => computeRpgSummary(db, lifeScore.totalScore, streaks.overallDiscipline.current),
    [db, lifeScore.totalScore, streaks.overallDiscipline.current]
  )
  const commanderMeta = useMemo(
    () => deriveCommanderSkillsAndPerks(rpg, streaks.overallDiscipline.current),
    [rpg, streaks.overallDiscipline.current]
  )
  const hunterSystem = useMemo(
    () => computeHunterSystemStatus(db, rpg, gymWorkouts, todayIso),
    [db, rpg, gymWorkouts, todayIso]
  )
  const morph = useMemo(
    () =>
      calibrateCharacterPhysique(
        db.character,
        db.bodyLogs,
        gymWorkouts,
        rpg.levelInfo.level,
        streaks.overallDiscipline.current
      ),
    [db.character, db.bodyLogs, gymWorkouts, rpg.levelInfo.level, streaks.overallDiscipline.current]
  )
  const gear = useMemo(
    () =>
      computeRpgGearProgression(
        db,
        gymWorkouts,
        streaks.overallDiscipline.current,
        rpg.levelInfo.level
      ),
    [db, gymWorkouts, streaks.overallDiscipline.current, rpg.levelInfo.level]
  )
  const [heroPulse, setHeroPulse] = useState(0)
  const intelligence = useMemo(
    () => analyzePersonalIntelligence(db, gymWorkouts, todayIso, primaryScheduledRoutine),
    [db, gymWorkouts, todayIso, primaryScheduledRoutine]
  )

  const todayFocus = db.dailyFocus[todayIso] ?? emptyDailyFocus(todayIso)
  const hasManualFocus = todayFocus.priorities.some(p => p.text.trim().length > 0)

  const dailyQuests = useMemo(
    () => db.rpg.quests.filter(q => q.scope === 'daily' && q.dueDate === todayIso),
    [db.rpg.quests, todayIso]
  )

  // Configurable Focus Sprint Clock (15 / 25 / 50 min)
  const [sprintPresetMin, setSprintPresetMin] = useState<15 | 25 | 50>(25)
  const [timerRunning, setTimerRunning] = useState(false)
  const [secondsLeft, setSecondsLeft] = useState(25 * 60)
  const [alertsOpen, setAlertsOpen] = useState(false)

  useEffect(() => {
    if (!timerRunning) return
    const id = window.setInterval(() => {
      setSecondsLeft(prev => {
        if (prev <= 1) {
          setTimerRunning(false)
          updateDailyFocus(todayIso, cur => ({
            ...cur,
            focusMinutesLogged: cur.focusMinutesLogged + sprintPresetMin,
          }))
          return sprintPresetMin * 60
        }
        return prev - 1
      })
    }, 1000)
    return () => window.clearInterval(id)
  }, [timerRunning, sprintPresetMin, todayIso, updateDailyFocus])

  // Gym, Finance & Nutrition live telemetry
  const todayGymWorkouts = gymWorkouts.filter(w => w.d === todayIso)
  const weekStartIso = isoDateOffset(todayIso, -6)
  const weekGymWorkouts = gymWorkouts.filter(w => w.d >= weekStartIso && w.d <= todayIso)
  const latestGymWorkout = gymWorkouts[0]

  const last7DaysGymDots = useMemo(() => {
    const workoutDays = new Set(gymWorkouts.map(w => w.d))
    return Array.from({ length: 7 }, (_, i) => {
      const iso = isoDateOffset(todayIso, -(6 - i))
      const d = new Date(iso + 'T12:00:00')
      const lbl = ['S', 'M', 'T', 'W', 'T', 'F', 'S'][d.getDay()] ?? 'D'
      return { iso, lbl, trained: workoutDays.has(iso), isToday: iso === todayIso }
    })
  }, [gymWorkouts, todayIso])

  const monthKey = todayIso.slice(0, 7)
  const finSummary = useMemo(
    () => computeMonthFinanceSummary(db.transactions, db.budgets, monthKey),
    [db.transactions, db.budgets, monthKey]
  )
  const wealth = useMemo(() => computeWealthSummary(db, todayIso), [db, todayIso])
  const cur = db.profile.currency
  const primaryAccountId = db.wealth.accounts[0]?.id ?? null

  const habitsToday = useMemo(
    () => db.habits.filter(h => !h.archived && (h.logs[todayIso] === 'done' || isHabitScheduledOn(h, todayIso))),
    [db.habits, todayIso]
  )
  const habitsDoneCount = habitsToday.filter(h => h.logs[todayIso] === 'done').length
  const todayMeals = useMemo(() => db.mealLogs.filter(m => m.date === todayIso), [db.mealLogs, todayIso])
  const todayKcal = Math.round(todayMeals.reduce((acc, m) => acc + m.calories, 0))
  const todayProtein = Math.round(todayMeals.reduce((acc, m) => acc + m.proteinG, 0))
  const todayWaterMl = db.waterLogs[todayIso] ?? 0
  const activeGoals = useMemo(() => db.goals.filter(g => g.status === 'active'), [db.goals])

  // Quick-Add Modal State
  const [quickModal, setQuickModal] = useState<'task' | 'expense' | 'meal' | 'body' | 'journal' | 'gate' | null>(null)
  const [qTitle, setQTitle] = useState('')
  const [qAmount, setQAmount] = useState('')
  const [qSubValue, setQSubValue] = useState('')
  const [qPriority, setQPriority] = useState<TaskPriority>('p1')
  const [qGoalCategory, setQGoalCategory] = useState<GoalCategory>('personal')

  const hoursLeftInDay = Math.max(0, 23 - clockNow.getHours())
  const minsLeftInDay = Math.max(0, 59 - clockNow.getMinutes())

  const timerMM = String(Math.floor(secondsLeft / 60)).padStart(2, '0')
  const timerSS = String(secondsLeft % 60).padStart(2, '0')

  const focusDoneCount = hasManualFocus
    ? todayFocus.priorities.filter(p => p.done && p.text.trim()).length
    : intelligence.recommendedFocus.filter(r => r.done).length
  const focusTotalCount = hasManualFocus
    ? Math.max(1, todayFocus.priorities.filter(p => p.text.trim()).length)
    : Math.max(1, intelligence.recommendedFocus.length)

  // Grounded one-line human daily pulse
  const dailyBriefingLine = useMemo(() => {
    const parts: string[] = []
    if (intelligence.overdueTasks.length > 0) {
      parts.push(`${intelligence.overdueTasks.length} overdue ${intelligence.overdueTasks.length === 1 ? 'task' : 'tasks'}`)
    } else if (habitsToday.length > 0) {
      const rem = habitsToday.length - habitsDoneCount
      parts.push(rem === 0 ? 'All daily rituals complete' : `${rem} daily ${rem === 1 ? 'ritual' : 'rituals'} open`)
    }
    if (todayGymWorkouts.length > 0) {
      parts.push(`${todayGymWorkouts[0]?.name || 'Workout'} logged`)
    } else if (primaryScheduledRoutine) {
      parts.push(`${primaryScheduledRoutine} on deck`)
    }
    if (streaks.overallDiscipline.current > 0) {
      parts.push(`${streaks.overallDiscipline.current}-day streak active`)
    }
    return parts.length > 0
      ? parts.join(' · ')
      : 'Quiet slate today — set your three anchors or start a training session.'
  }, [
    intelligence.overdueTasks.length,
    habitsToday.length,
    habitsDoneCount,
    todayGymWorkouts,
    primaryScheduledRoutine,
    streaks.overallDiscipline.current,
  ])

  const kcalPct = Math.min(100, Math.round((todayKcal * 100) / Math.max(1, db.nutritionTargets.calories)))
  const protPct = Math.min(100, Math.round((todayProtein * 100) / Math.max(1, db.nutritionTargets.proteinG)))

  return (
    <div className="ae-page">
      {/* EDITORIAL DAILY MASTHEAD */}
      <header className="ae-topbar" style={{ marginBottom: 12 }}>
        <div style={{ display: 'flex', alignItems: 'flex-start', gap: 13 }}>
          <AetherLogoMark size={38} />
          <div>
            <div className="ae-eyebrow" style={{ flexWrap: 'wrap', rowGap: 2 }}>
              <span>AETHER — LIFE OS</span>
              <span style={{ opacity: 0.45 }}>·</span>
              <span style={{ color: 'var(--ae-acc-ink)' }}>[ SYSTEM · {rpg.levelInfo.rank.tier}-RANK HUNTER ]</span>
              <span style={{ opacity: 0.45 }}>/</span>
              <span>{hunterSystem.hunterTitle}</span>
              <span style={{ opacity: 0.45 }}>·</span>
              <span>{formattedDate}</span>
            </div>
            <h1 className="ae-title" style={{ fontSize: '1.68rem' }}>
              {greetingForHour(clockNow.getHours())},{' '}
              <span className="ae-title-silver">{db.character.displayName || db.profile.name}</span>
            </h1>
            <div className="ae-subtitle" style={{ marginTop: 3 }}>
              {dailyBriefingLine}
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
          <button
            type="button"
            className="ae-btn ae-btn-sm"
            onClick={() => nav('/aether/guide')}
            title="Plain-English guide to how AETHER & automatic RPG leveling work"
          >
            How It Works
          </button>
          <button
            type="button"
            className="ae-icon-btn"
            aria-label="Open notifications and deadlines"
            onClick={() => setAlertsOpen(true)}
          >
            <AetherIcon name="bell" size={17} />
            {intelligence.alerts.length > 0 && (
              <span
                style={{
                  position: 'absolute',
                  top: 6,
                  right: 6,
                  width: 7,
                  height: 7,
                  borderRadius: '50%',
                  background: 'var(--ae-acc)',
                }}
              />
            )}
          </button>
          <button type="button" className="ae-btn ae-btn-sm" onClick={() => nav('/aether/quests')}>
            Missions ({dailyQuests.filter(q => q.status === 'active').length})
          </button>
          <button type="button" className="ae-btn ae-btn-primary ae-btn-sm" onClick={() => nav('/aether/battle')}>
            <AetherIcon name="battle" size={14} />
            <span>Battle &amp; Character</span>
          </button>
          <AetherThemeToggleButton />
          <AetherScreenLauncherButton />
          <AetherProfileSettingsButton />
        </div>
      </header>

      {/* LIVING WAKING-DAY HORIZON & HYDRATION MICRO-BAR */}
      <div className="ae-horizon-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <span className="ae-live-dot" />
          <span style={{ color: 'var(--ae-ink)', fontWeight: 600 }}>{timeHHMM}</span>
          <span>{dayPhase.label}</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 9, flex: 1, justifyContent: 'center' }}>
          <span style={{ fontSize: '0.66rem' }}>06:00</span>
          <div className="ae-horizon-track" title={`${dayPhase.wakingPct}% of waking day elapsed`}>
            <div className="ae-horizon-fill" style={{ width: `${dayPhase.wakingPct}%` }} />
          </div>
          <span style={{ fontSize: '0.66rem' }}>{dayPhase.wakingPct}%</span>
        </div>

        <button
          type="button"
          onClick={() => {
            const nextMl = todayWaterMl + 250
            setWaterMl(todayIso, nextMl)
            if (nextMl === 1000 || nextMl === 2000) setHeroPulse(p => p + 1)
          }}
          title="Tap to add +250ml hydration (auto-awards VIT XP at 1.0L & 2.0L)"
          style={{
            display: 'inline-flex',
            alignItems: 'center',
            gap: 5,
            padding: '3px 9px',
            borderRadius: 6,
            border: '1px solid var(--ae-border-strong)',
            background: 'var(--ae-card)',
            color: 'var(--ae-ink)',
            fontFamily: 'var(--ae-font-mono)',
            fontSize: '0.69rem',
            fontWeight: 600,
            cursor: 'pointer',
          }}
        >
          <AetherIcon name="water" size={12} style={{ color: 'var(--ae-blue)' }} />
          <span>{(todayWaterMl / 1000).toFixed(2)}L</span>
          <span style={{ color: 'var(--ae-acc-ink)' }}>+250ml</span>
        </button>
      </div>

      {/* HERO TELEMETRY + CINEMATIC CHARACTER EVOLUTION ENTRY CARD (3D Stage Moved to Battle Centerpiece) */}
      <div className="ae-grid-2" style={{ marginBottom: 14, alignItems: 'stretch' }}>
        <div
          className="ae-card ae-card-hero"
          style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12, padding: 18 }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
            <span className="ae-badge ae-badge-acc" style={{ whiteSpace: 'nowrap' }}>
              Lv. {rpg.levelInfo.level} · {rpg.levelInfo.rank.tier}-Rank
            </span>
            <span className="ae-mono" style={{ fontSize: '0.73rem', color: 'var(--ae-ink-2)', whiteSpace: 'nowrap' }}>
              PWR {rpg.levelInfo.powerScore + gear.totalGearPower}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <OrbitalScoreRing
              score={lifeScore.totalScore}
              size={98}
              strokeWidth={7}
              label="LIFE SCORE"
              sublabel={`Grade ${lifeScore.grade}`}
            />

            <div style={{ flex: 1, minWidth: 0 }}>
              <div
                className="ae-num"
                style={{
                  fontSize: '1.24rem',
                  fontWeight: 700,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {db.character.displayName || db.profile.name}
              </div>
              <div
                className="ae-mono"
                style={{
                  fontSize: '0.73rem',
                  color: rpg.todayNetXp >= 0 ? 'var(--ae-green)' : 'var(--ae-red)',
                  fontWeight: 600,
                  marginTop: 2,
                }}
              >
                {rpg.todayNetXp >= 0 ? `+${rpg.todayNetXp}` : rpg.todayNetXp} XP today
              </div>

              <div className="ae-progress-track" style={{ marginTop: 9 }}>
                <div className="ae-progress-fill" style={{ width: `${rpg.levelInfo.levelProgressPct}%` }} />
              </div>

              <div
                className="ae-mono"
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  gap: 8,
                  fontSize: '0.68rem',
                  color: 'var(--ae-ink-2)',
                  marginTop: 5,
                }}
              >
                <span>
                  {rpg.levelInfo.currentLevelXp} / {rpg.levelInfo.nextLevelSpanXp} XP
                </span>
                <span>{rpg.levelInfo.levelProgressPct}%</span>
              </div>
            </div>
          </div>

          {/* Live 6-Attribute Hunter Status Strip (STR · DEX · INT · VIT · WLT · FOC) */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(6, minmax(0, 1fr))',
              gap: 6,
              padding: '8px 10px',
              borderRadius: 9,
              background: 'var(--ae-card-2)',
              border: '1px solid var(--ae-border)',
            }}
          >
            {RPG_ATTRIBUTES.map(attrMeta => {
              const detail = rpg.attributes[attrMeta.key]
              return (
                <div key={attrMeta.key} title={`${attrMeta.label}: ${detail.statValue} (${detail.progressToNextStatPct}% to next point)`}>
                  <div
                    className="ae-mono"
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'baseline',
                      fontSize: '0.62rem',
                    }}
                  >
                    <span style={{ color: 'var(--ae-ink-2)', fontWeight: 600 }}>{attrMeta.key}</span>
                    <strong style={{ color: 'var(--ae-ink)', fontSize: '0.74rem' }}>{detail.statValue}</strong>
                  </div>
                  <div className="ae-progress-track" style={{ height: 3, marginTop: 3 }}>
                    <div
                      className="ae-progress-fill"
                      style={{ width: `${Math.max(12, detail.progressToNextStatPct)}%`, background: attrMeta.color }}
                    />
                  </div>
                </div>
              )
            })}
          </div>

          {/* Unified 3-Column Instrument Hairline Readout */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
              borderTop: '1px solid var(--ae-border)',
              paddingTop: 12,
              gap: 10,
            }}
          >
            <button
              type="button"
              onClick={() => nav('/aether/insights')}
              style={{
                background: 'transparent',
                border: 'none',
                padding: 0,
                textAlign: 'left',
                color: 'inherit',
                cursor: 'pointer',
              }}
            >
              <div className="ae-mono" style={{ fontSize: '0.66rem', color: 'var(--ae-ink-2)' }}>
                7d Score
              </div>
              <div className="ae-num" style={{ fontSize: '1.14rem', fontWeight: 700, marginTop: 2 }}>
                {lifeScore.totalScore}
              </div>
              <div
                className="ae-mono"
                style={{
                  fontSize: '0.66rem',
                  color: intelligence.lifeScoreDelta7d >= 0 ? 'var(--ae-green)' : 'var(--ae-amber)',
                }}
              >
                {intelligence.lifeScoreDelta7d >= 0 ? `+${intelligence.lifeScoreDelta7d}` : intelligence.lifeScoreDelta7d} vs 7d
              </div>
            </button>

            <button
              type="button"
              onClick={() => nav('/aether/habits')}
              style={{
                background: 'transparent',
                border: 'none',
                borderLeft: '1px solid var(--ae-border)',
                paddingLeft: 12,
                textAlign: 'left',
                color: 'inherit',
                cursor: 'pointer',
              }}
            >
              <div className="ae-mono" style={{ fontSize: '0.66rem', color: 'var(--ae-ink-2)' }}>
                Streak
              </div>
              <div className="ae-num" style={{ fontSize: '1.14rem', fontWeight: 700, marginTop: 2 }}>
                {streaks.overallDiscipline.current}d
              </div>
              <div className="ae-mono" style={{ fontSize: '0.66rem', color: 'var(--ae-ink-3)' }}>
                best {streaks.overallDiscipline.best}d
              </div>
            </button>

            <button
              type="button"
              onClick={() => nav('/aether/rewards')}
              style={{
                background: 'transparent',
                border: 'none',
                borderLeft: '1px solid var(--ae-border)',
                paddingLeft: 12,
                textAlign: 'left',
                color: 'inherit',
                cursor: 'pointer',
              }}
            >
              <div className="ae-mono" style={{ fontSize: '0.66rem', color: 'var(--ae-ink-2)' }}>
                Vault
              </div>
              <div
                className="ae-num"
                style={{ fontSize: '1.14rem', fontWeight: 700, marginTop: 2, color: 'var(--ae-acc-ink)' }}
              >
                {rpg.levelInfo.availableXp}
              </div>
              <div className="ae-mono" style={{ fontSize: '0.66rem', color: 'var(--ae-ink-3)' }}>
                XP banked
              </div>
            </button>
          </div>
        </div>

        {/* SCREEN 1 — HOME CHARACTER PROGRESSION CARD (Opens Battle Character Hub Centerpiece) */}
        <button
          type="button"
          data-testid="home-character-progression-card"
          onClick={() => nav('/aether/battle')}
          style={{
            width: '100%',
            textAlign: 'left',
            padding: 18,
            borderRadius: 'var(--ae-radius-lg)',
            background: 'linear-gradient(135deg, #090c18 0%, #130f26 56%, #070a14 100%)',
            border: '1px solid rgba(168, 85, 247, 0.45)',
            boxShadow: '0 12px 32px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(255, 255, 255, 0.08)',
            color: '#f8fafc',
            cursor: 'pointer',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: 14,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <RankHexBadge tier={rpg.levelInfo.rank.tier} size={32} active />
              <span className="ae-mono" style={{ fontSize: '0.7rem', color: '#c4b5fd', fontWeight: 700 }}>
                CHARACTER EVOLUTION · STAGE {gear.classMeta.stage}/17
              </span>
            </div>
            <span
              className="ae-mono"
              style={{
                fontSize: '0.7rem',
                padding: '3px 9px',
                borderRadius: 999,
                background: 'rgba(168, 85, 247, 0.2)',
                border: '1px solid rgba(168, 85, 247, 0.45)',
                color: '#e9d5ff',
                fontWeight: 700,
              }}
            >
              Lv.{rpg.levelInfo.level} / 100
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 15 }}>
            <EvolutionFormPortrait formId={gear.rpgClass} size={74} />
            <div style={{ flex: 1, minWidth: 0 }}>
              <div style={{ fontSize: '1.16rem', fontWeight: 750, letterSpacing: '-0.02em', color: '#ffffff' }}>
                {gear.classMeta.name}
              </div>
              <div style={{ fontSize: '0.78rem', color: '#c4b5fd', marginTop: 2 }}>
                Human → AETHER Ascendant
              </div>
              <div className="ae-mono" style={{ fontSize: '0.71rem', color: '#94a3b8', marginTop: 6 }}>
                {rpg.levelInfo.rank.tier}-Rank · PWR {rpg.levelInfo.powerScore + gear.totalGearPower}
              </div>
            </div>
            <AetherIcon name="chevronRight" size={20} style={{ color: '#c4b5fd', flexShrink: 0 }} />
          </div>

          <div>
            <div
              className="ae-mono"
              style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.68rem', color: '#cbd5e1', marginBottom: 5 }}
            >
              <span>
                {gear.nextClassUnlock
                  ? `Next Form: ${gear.nextClassUnlock.name} (Lv.${gear.nextClassUnlock.minLevel} · ${gear.nextClassUnlock.requiredRank}-Rank)`
                  : 'Level 100 EX-Rank AETHER Ascendant Awakened'}
              </span>
              <span>{rpg.levelInfo.levelProgressPct}%</span>
            </div>
            <div
              style={{
                width: '100%',
                height: 7,
                borderRadius: 999,
                background: 'rgba(15, 23, 42, 0.9)',
                border: '1px solid rgba(148, 163, 184, 0.2)',
                overflow: 'hidden',
              }}
            >
              <div
                style={{
                  width: `${rpg.levelInfo.levelProgressPct}%`,
                  height: '100%',
                  borderRadius: 999,
                  background: 'linear-gradient(90deg, #7c3aed 0%, #a855f7 60%, #e879f9 100%)',
                }}
              />
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              paddingTop: 10,
              borderTop: '1px solid rgba(148, 163, 184, 0.16)',
              fontSize: '0.76rem',
              fontWeight: 650,
              color: '#e9d5ff',
            }}
          >
            <span>Open 3D Character Hub, Evolution Tree &amp; 1v1 Battle</span>
            <span className="ae-mono" style={{ color: '#c084fc' }}>Enter Battle →</span>
          </div>
        </button>
      </div>

      {/* 6-KEY TACTILE CAPTURE KEYPAD */}
      <section aria-label="Quick capture" style={{ marginBottom: 16 }}>
        <div className="ae-quick-strip-6">
          <button
            type="button"
            className="ae-quick-tile"
            onClick={() => {
              setQTitle('')
              setQuickModal('task')
            }}
          >
            <span className="ae-quick-icon">
              <AetherIcon name="tasks" size={16} />
            </span>
            <span>New Task</span>
          </button>

          <button
            type="button"
            className="ae-quick-tile"
            onClick={() => nav(gymState?.active ? '/workout' : '/home')}
          >
            <span className="ae-quick-icon">
              <AetherIcon name="gym" size={16} />
            </span>
            <span>{gymState?.active ? 'Resume Gym' : 'Train'}</span>
          </button>

          <button
            type="button"
            className="ae-quick-tile"
            onClick={() => {
              setQuickModal('meal')
            }}
          >
            <span className="ae-quick-icon">
              <AetherIcon name="nutrition" size={16} />
            </span>
            <span>Log Meal</span>
          </button>

          <button
            type="button"
            className="ae-quick-tile"
            onClick={() => {
              setQTitle('')
              setQAmount('')
              setQuickModal('expense')
            }}
          >
            <span className="ae-quick-icon">
              <AetherIcon name="finance" size={16} />
            </span>
            <span>Log Spend</span>
          </button>

          <button
            type="button"
            className="ae-quick-tile"
            onClick={() => {
              setQAmount(String(db.character.weightKg))
              setQTitle('')
              setQuickModal('body')
            }}
          >
            <span className="ae-quick-icon">
              <AetherIcon name="scale" size={16} />
            </span>
            <span>Weigh-in</span>
          </button>

          <button
            type="button"
            className="ae-quick-tile"
            onClick={() => {
              setQTitle('')
              setQSubValue('')
              setQuickModal('journal')
            }}
          >
            <span className="ae-quick-icon">
              <AetherIcon name="journal" size={16} />
            </span>
            <span>Reflection</span>
          </button>
        </div>

        {/* DAILY FUEL & HYDRATION QUICK BAR */}
        <div
          className="ae-card-soft"
          style={{ marginTop: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}
        >
          <div>
            <div style={{ fontSize: '0.8rem', fontWeight: 700 }}>
              Fuel Today: <span className="ae-mono">{todayKcal} / {db.nutritionTargets.calories} kcal</span>
            </div>
            <div className="ae-mono" style={{ fontSize: '0.7rem', color: 'var(--ae-ink-2)', marginTop: 2 }}>
              Protein {todayProtein}/{db.nutritionTargets.proteinG}g ({protPct}%) · Water {todayWaterMl}/{db.nutritionTargets.waterMl}ml ({kcalPct}% kcal)
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" className="ae-btn ae-btn-primary ae-btn-sm" onClick={() => setQuickModal('meal')}>
              Meal Presets
            </button>
            <button
              type="button"
              className="ae-btn ae-btn-sm"
              onClick={() => setWaterMl(todayIso, todayWaterMl + 500)}
            >
              +500ml
            </button>
            <button type="button" className="ae-btn ae-btn-sm" onClick={() => nav('/aether/nutrition')}>
              Nutrition
            </button>
          </div>
        </div>
      </section>

      {/* DAILY ANCHORS (TOP 3 + SPRINT CLOCK) & DAILY RITUALS (1-TAP HABITS + MISSIONS) */}
      <div className="ae-grid-2" style={{ marginBottom: 16 }}>
        {/* Left: Today's 3 Anchors & Focus Clock */}
        <div className="ae-card">
          <div className="ae-card-head" style={{ alignItems: 'flex-start' }}>
            <div>
              <h2 className="ae-card-title">Today&apos;s Focus</h2>
              <div style={{ fontSize: '0.76rem', color: 'var(--ae-ink-2)', marginTop: 2 }}>
                {hasManualFocus ? 'Pinned Top 3 anchors' : 'Ranked from deadlines'} · {todayFocus.focusMinutesLogged}m logged
              </div>
            </div>

            {/* Tactile Focus Sprint Clock */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
              {!timerRunning && (
                <div style={{ display: 'flex', gap: 3 }}>
                  {([15, 25, 50] as const).map(mins => (
                    <button
                      key={mins}
                      type="button"
                      onClick={() => {
                        setSprintPresetMin(mins)
                        setSecondsLeft(mins * 60)
                      }}
                      className="ae-mono"
                      style={{
                        padding: '4px 6px',
                        fontSize: '0.67rem',
                        borderRadius: 6,
                        border: `1px solid ${sprintPresetMin === mins ? 'var(--ae-acc-border)' : 'var(--ae-border)'}`,
                        background: sprintPresetMin === mins ? 'var(--ae-acc-soft)' : 'transparent',
                        color: sprintPresetMin === mins ? 'var(--ae-acc-ink)' : 'var(--ae-ink-2)',
                        cursor: 'pointer',
                      }}
                    >
                      {mins}m
                    </button>
                  ))}
                </div>
              )}
              <button
                type="button"
                className={`ae-btn ae-btn-sm ae-mono ${timerRunning ? 'ae-btn-primary' : ''}`}
                onClick={() => setTimerRunning(r => !r)}
              >
                <AetherIcon name={timerRunning ? 'pause' : 'play'} size={12} />
                <span>
                  {timerMM}:{timerSS}
                </span>
              </button>
              {(timerRunning || secondsLeft !== sprintPresetMin * 60) && (
                <button
                  type="button"
                  className="ae-btn ae-btn-sm"
                  aria-label="Reset focus timer"
                  title="Reset focus timer"
                  onClick={() => {
                    setTimerRunning(false)
                    setSecondsLeft(sprintPresetMin * 60)
                  }}
                >
                  <AetherIcon name="reset" size={12} />
                </button>
              )}
              <button
                type="button"
                className="ae-btn ae-btn-sm ae-mono"
                title="Log a completed 15-minute offline focus block (+20 FOC XP)"
                onClick={() => {
                  updateDailyFocus(todayIso, cur => ({
                    ...cur,
                    focusMinutesLogged: cur.focusMinutesLogged + 15,
                  }))
                  setHeroPulse(p => p + 1)
                }}
              >
                +15m
              </button>
            </div>
          </div>

          {!hasManualFocus && intelligence.recommendedFocus.length > 0 ? (
            <div>
              {intelligence.recommendedFocus.map(item => (
                <div key={item.id} className="ae-row">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1 }}>
                    <button
                      type="button"
                      className={`ae-check ${item.done ? 'done' : ''}`}
                      aria-label={`Mark ${item.title} complete`}
                      onClick={() => {
                        if (item.taskId) {
                          toggleTaskComplete(item.taskId)
                          setHeroPulse(p => p + 1)
                        } else nav(item.route)
                      }}
                    >
                      {item.done ? '✓' : ''}
                    </button>
                    <div>
                      <div
                        style={{
                          fontSize: '0.89rem',
                          fontWeight: 600,
                          textDecoration: item.done ? 'line-through' : 'none',
                          opacity: item.done ? 0.6 : 1,
                        }}
                      >
                        {item.title}
                      </div>
                      <div style={{ fontSize: '0.73rem', color: 'var(--ae-ink-2)' }}>{item.reason}</div>
                    </div>
                  </div>
                  <span className={`ae-badge ${item.priorityBadge === 'OVERDUE' ? 'ae-badge-red' : 'ae-badge-acc'}`}>
                    {item.priorityBadge}
                  </span>
                </div>
              ))}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: 12 }}>
                <span className="ae-mono" style={{ fontSize: '0.71rem', color: 'var(--ae-ink-2)' }}>
                  {focusDoneCount} / {focusTotalCount} completed
                </span>
                <button
                  type="button"
                  className="ae-btn ae-btn-sm"
                  onClick={() =>
                    updateDailyFocus(todayIso, curPlan => ({
                      ...curPlan,
                      priorities: curPlan.priorities.map((slot, idx) => ({
                        ...slot,
                        text: intelligence.recommendedFocus[idx]?.title ?? slot.text,
                        linkedTaskId: intelligence.recommendedFocus[idx]?.taskId ?? null,
                      })),
                    }))
                  }
                >
                  Edit Top 3 manually
                </button>
              </div>
            </div>
          ) : (
            <div>
              {todayFocus.priorities.map((slot, idx) => (
                <div key={slot.id} className="ae-row" style={{ padding: '8px 0' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1 }}>
                    <button
                      type="button"
                      className={`ae-check ${slot.done ? 'done' : ''}`}
                      aria-label={`Toggle priority ${idx + 1}`}
                      onClick={() =>
                        updateDailyFocus(todayIso, curPlan => ({
                          ...curPlan,
                          priorities: curPlan.priorities.map(p => (p.id === slot.id ? { ...p, done: !p.done } : p)),
                        }))
                      }
                    >
                      {slot.done ? '✓' : ''}
                    </button>
                    <span className="ae-badge">{idx + 1}</span>
                    <input
                      className="ae-input"
                      style={{
                        border: 'none',
                        boxShadow: 'none',
                        background: 'transparent',
                        minHeight: 34,
                        padding: '4px 6px',
                        textDecoration: slot.done ? 'line-through' : 'none',
                        opacity: slot.done ? 0.65 : 1,
                      }}
                      placeholder={`Write anchor #${idx + 1}...`}
                      value={slot.text}
                      onChange={e =>
                        updateDailyFocus(todayIso, curPlan => ({
                          ...curPlan,
                          priorities: curPlan.priorities.map(p =>
                            p.id === slot.id ? { ...p, text: e.target.value } : p
                          ),
                        }))
                      }
                    />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Right: Solo Leveling Automated [SYSTEM] Daily Preparation & Rituals */}
        <div className="ae-card">
          <div className="ae-card-head" style={{ alignItems: 'flex-start' }}>
            <div>
              <div className="ae-mono" style={{ fontSize: '0.64rem', color: 'var(--ae-acc-ink)', fontWeight: 700, letterSpacing: '0.06em' }}>
                [ SYSTEM · DAILY HUNTER PREPARATION ]
              </div>
              <h2 className="ae-card-title" style={{ marginTop: 2 }}>
                Daily Directives ({hunterSystem.clearedCount}/5)
              </h2>
              <div className="ae-mono" style={{ fontSize: '0.68rem', color: 'var(--ae-ink-2)', marginTop: 2 }}>
                Reset in {hoursLeftInDay}h {minsLeftInDay}m ·{' '}
                {hunterSystem.bonusClaimed
                  ? 'Clear Bonus (+75 XP) Claimed!'
                  : `${Math.max(0, 4 - hunterSystem.clearedCount)} more for +75 XP Clear Bonus`}
              </div>
            </div>
            <button type="button" className="ae-btn ae-btn-sm" onClick={() => nav('/aether/quests')}>
              Quest Board
            </button>
          </div>

          <div className="ae-progress-track" style={{ height: 5, marginBottom: 10 }}>
            <div
              className="ae-progress-fill"
              style={{
                width: `${Math.min(100, Math.round((hunterSystem.clearedCount * 100) / 5))}%`,
                background: hunterSystem.bonusClaimed ? 'var(--ae-green)' : undefined,
              }}
            />
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {hunterSystem.directives.map(dir => {
              const executeDirective = () => {
                if (dir.key === 'exec') {
                  setQTitle('')
                  setQuickModal('task')
                } else if (dir.key === 'cond') {
                  if (habitsToday.length > 0) {
                    const pendingHabit = habitsToday.find(h => h.logs[todayIso] !== 'done')
                    if (pendingHabit) {
                      setHabitStatus(pendingHabit.id, todayIso, 'done')
                      setHeroPulse(p => p + 1)
                      return
                    }
                  }
                  setQAmount(String(db.character.weightKg))
                  setQTitle('')
                  setQuickModal('body')
                } else if (dir.key === 'fuel') {
                  setQTitle('')
                  setQAmount('520')
                  setQSubValue('42')
                  setQuickModal('meal')
                } else if (dir.key === 'wealth') {
                  setQTitle('')
                  setQAmount('')
                  setQuickModal('expense')
                } else {
                  setQTitle('')
                  setQSubValue('')
                  setQuickModal('journal')
                }
              }

              return (
                <div
                  key={dir.key}
                  className="ae-row"
                  style={{
                    padding: '7px 8px',
                    borderRadius: 8,
                    background: dir.done ? 'rgba(16, 185, 129, 0.06)' : 'var(--ae-card-2)',
                    border: `1px solid ${dir.done ? 'rgba(16, 185, 129, 0.24)' : 'var(--ae-border)'}`,
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 9, flex: 1, minWidth: 0 }}>
                    <span
                      className={`ae-check ${dir.done ? 'done' : ''}`}
                      style={{ width: 19, height: 19, flexShrink: 0, pointerEvents: 'none' }}
                    >
                      {dir.done ? '✓' : ''}
                    </span>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div
                        style={{
                          fontSize: '0.83rem',
                          fontWeight: 650,
                          textDecoration: dir.done ? 'line-through' : 'none',
                          opacity: dir.done ? 0.72 : 1,
                        }}
                      >
                        {dir.title}
                      </div>
                      <div className="ae-mono" style={{ fontSize: '0.66rem', color: 'var(--ae-ink-2)' }}>
                        +{dir.xpReward} {dir.attribute} XP · {dir.subtitle}
                      </div>
                    </div>
                  </div>
                  {dir.done ? (
                    <span className="ae-badge ae-badge-green">Cleared</span>
                  ) : (
                    <button type="button" className="ae-btn ae-btn-primary ae-btn-sm" onClick={executeDirective}>
                      Execute
                    </button>
                  )}
                </div>
              )
            })}

            {/* Direct 1-Tap Custom Habits Strip (if user added custom habits) */}
            {habitsToday.length > 0 && (
              <div style={{ marginTop: 6, paddingTop: 8, borderTop: '1px solid var(--ae-border)' }}>
                <div className="ae-mono" style={{ fontSize: '0.65rem', color: 'var(--ae-ink-2)', marginBottom: 6 }}>
                  CUSTOM DAILY RITUALS ({habitsDoneCount}/{habitsToday.length})
                </div>
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {habitsToday.slice(0, 5).map(h => {
                    const isDone = h.logs[todayIso] === 'done'
                    return (
                      <button
                        key={h.id}
                        type="button"
                        className={`ae-btn ae-btn-sm ${isDone ? 'ae-btn-primary' : ''}`}
                        onClick={() => {
                          setHabitStatus(h.id, todayIso, isDone ? null : 'done')
                          if (!isDone) setHeroPulse(p => p + 1)
                        }}
                      >
                        <span>{isDone ? '✓' : '○'}</span>
                        <span>{h.title}</span>
                      </button>
                    )
                  })}
                </div>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* SOLO LEVELING DUNGEON GATES (ACTIVE GOALS & RAIDS) + SHADOW ARMY EXTRACTION */}
      <div className="ae-grid-2" style={{ marginBottom: 16 }}>
        <div className="ae-card">
          <div className="ae-card-head">
            <div>
              <div className="ae-mono" style={{ fontSize: '0.64rem', color: 'var(--ae-acc-ink)', fontWeight: 700, letterSpacing: '0.06em' }}>
                [ ACTIVE DUNGEON GATES · BOSS RAIDS ]
              </div>
              <h2 className="ae-card-title" style={{ marginTop: 2 }}>
                Dungeon Gates ({hunterSystem.gates.filter(g => g.cleared).length}/{hunterSystem.gates.length} Cleared)
              </h2>
            </div>
            <button
              type="button"
              className="ae-btn ae-btn-sm"
              onClick={() => {
                setQTitle('')
                setQSubValue('')
                setQuickModal('gate')
              }}
            >
              + Open Gate
            </button>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {hunterSystem.gates.map(gate => (
              <button
                key={gate.id}
                type="button"
                className="ae-card-soft ae-card-interactive"
                onClick={() => nav(gate.route)}
                style={{ width: '100%', textAlign: 'left', padding: '10px 12px' }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 7, minWidth: 0 }}>
                    <span className={`ae-badge ${gate.cleared ? 'ae-badge-green' : 'ae-badge-acc'}`}>
                      {gate.gateRank}
                    </span>
                    <strong
                      style={{
                        fontSize: '0.85rem',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {gate.title}
                    </strong>
                  </div>
                  <span className="ae-mono" style={{ fontSize: '0.68rem', color: gate.cleared ? 'var(--ae-green)' : 'var(--ae-ink-2)', flexShrink: 0 }}>
                    {gate.cleared ? 'GATE CLEARED' : `Boss HP ${gate.bossHpRemainingPct}%`}
                  </span>
                </div>
                <div className="ae-progress-track" style={{ height: 5, marginTop: 7 }}>
                  <div
                    className="ae-progress-fill"
                    style={{
                      width: `${gate.clearedPct}%`,
                      background: gate.cleared ? 'var(--ae-green)' : undefined,
                    }}
                  />
                </div>
                <div
                  className="ae-mono"
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    fontSize: '0.65rem',
                    color: 'var(--ae-ink-2)',
                    marginTop: 5,
                  }}
                >
                  <span>{gate.domainLabel}</span>
                  <span style={{ color: 'var(--ae-acc-ink)' }}>{gate.rewardText}</span>
                </div>
              </button>
            ))}
          </div>
        </div>

        <div className="ae-card">
          <div className="ae-card-head">
            <div>
              <div className="ae-mono" style={{ fontSize: '0.64rem', color: 'var(--ae-acc-ink)', fontWeight: 700, letterSpacing: '0.06em' }}>
                [ SHADOW EXTRACTION · PASSIVE RETINUE ]
              </div>
              <h2 className="ae-card-title" style={{ marginTop: 2 }}>
                Shadow Army ({hunterSystem.extractedShadowCount}/6 Awakened)
              </h2>
            </div>
            <button type="button" className="ae-btn ae-btn-sm" onClick={() => nav('/aether/character')}>
              Armory
            </button>
          </div>

          <div className="ae-grid-2" style={{ gap: 8 }}>
            {hunterSystem.shadows.map(sh => (
              <div
                key={sh.id}
                className="ae-card-soft"
                style={{
                  padding: '9px 10px',
                  opacity: sh.extracted ? 1 : 0.72,
                  borderColor: sh.extracted ? 'var(--ae-acc-border)' : undefined,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                  <span className="ae-mono" style={{ fontSize: '0.64rem', color: sh.extracted ? 'var(--ae-acc-ink)' : 'var(--ae-ink-2)', fontWeight: 700 }}>
                    {sh.attribute} {sh.currentStat}/{sh.requiredStat}
                  </span>
                  <span className={`ae-badge ${sh.extracted ? 'ae-badge-green' : ''}`}>
                    {sh.extracted ? 'Awakened' : 'Locked'}
                  </span>
                </div>
                <div style={{ fontSize: '0.81rem', fontWeight: 650, marginTop: 3 }}>{sh.name}</div>
                <div style={{ fontSize: '0.69rem', color: 'var(--ae-ink-2)', marginTop: 2 }}>{sh.buffText}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* PERSONAL INTELLIGENCE BRIEFING (Strictly Data-Grounded) */}
      {(intelligence.bottlenecks.length > 0 || intelligence.wins.length > 0) && (
        <div className="ae-card" style={{ marginBottom: 16 }}>
          <div className="ae-card-head">
            <h2 className="ae-card-title">
              <AetherIcon name="sparkles" size={16} style={{ color: 'var(--ae-acc-ink)' }} />
              <span>Signals &amp; Observations</span>
            </h2>
            <button type="button" className="ae-btn ae-btn-sm" onClick={() => nav('/aether/insights')}>
              7-Day Review
            </button>
          </div>
          <div className="ae-grid-2" style={{ gap: 10 }}>
            {[...intelligence.bottlenecks.slice(0, 2), ...intelligence.wins.slice(0, 2)].slice(0, 4).map(ins => (
              <div
                key={ins.id}
                className="ae-card-soft ae-card-interactive"
                onClick={() => nav(ins.actionRoute)}
                style={{
                  borderLeft: `3px solid ${
                    ins.severity === 'critical'
                      ? 'var(--ae-red)'
                      : ins.severity === 'warning'
                        ? 'var(--ae-amber)'
                        : ins.severity === 'positive'
                          ? 'var(--ae-green)'
                          : 'var(--ae-acc)'
                  }`,
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 3 }}>
                  <span className="ae-mono" style={{ fontSize: '0.67rem', color: 'var(--ae-ink-2)' }}>
                    {ins.domain} / {ins.basis}
                  </span>
                  <span style={{ fontSize: '0.72rem', color: 'var(--ae-acc-ink)', fontWeight: 600 }}>
                    {ins.actionLabel}
                  </span>
                </div>
                <div style={{ fontSize: '0.85rem', fontWeight: 650 }}>{ins.title}</div>
                <div style={{ fontSize: '0.75rem', color: 'var(--ae-ink-2)', marginTop: 2 }}>{ins.detail}</div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* 3 DOMAIN TELEMETRY INSTRUMENTS: TRAINING | FUEL & PHYSIQUE | CAPITAL */}
      <div className="ae-grid-3">
        {/* 1. Protected AETHER Gym Telemetry */}
        <div className="ae-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="ae-eyebrow">AETHER GYM</span>
              <span className="ae-badge">
                {weekGymWorkouts.length}/{db.character.workoutFreqTarget} wk
              </span>
            </div>
            <h3 className="ae-num" style={{ margin: '6px 0 4px', fontSize: '1.08rem', fontWeight: 650 }}>
              {gymState?.active
                ? 'Session Live'
                : todayGymWorkouts.length > 0
                  ? `${todayGymWorkouts[0]?.name || 'Session'} Done`
                  : primaryScheduledRoutine
                    ? primaryScheduledRoutine
                    : 'Ready to Train'}
            </h3>
            <div style={{ fontSize: '0.75rem', color: 'var(--ae-ink-2)' }}>
              {latestGymWorkout
                ? `Last: ${latestGymWorkout.name || 'Workout'} (${latestGymWorkout.d})`
                : '5,632 offline exercises ready'}
            </div>

            {/* 7-Day Workout Cadence Dots */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4, marginTop: 12 }}>
              {last7DaysGymDots.map(d => (
                <div
                  key={d.iso}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 4,
                  }}
                >
                  <span
                    style={{
                      width: 10,
                      height: 10,
                      borderRadius: '50%',
                      background: d.trained ? 'var(--ae-acc)' : 'var(--ae-card-2)',
                      border: `1.5px solid ${d.isToday ? 'var(--ae-ink)' : d.trained ? 'var(--ae-acc)' : 'var(--ae-border-strong)'}`,
                    }}
                  />
                  <span className="ae-mono" style={{ fontSize: '0.61rem', color: 'var(--ae-ink-3)' }}>
                    {d.lbl}
                  </span>
                </div>
              ))}
            </div>
          </div>

          <button
            type="button"
            className="ae-btn ae-btn-primary"
            onClick={() => nav(gymState?.active ? '/workout' : '/home')}
          >
            <AetherIcon name="play" size={14} />
            <span>{gymState?.active ? 'Resume Workout' : 'Open Gym'}</span>
          </button>
        </div>

        {/* 2. Body & Fuel Dual-Rail Meter */}
        <div className="ae-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="ae-eyebrow">BODY &amp; FUEL</span>
              <span className="ae-badge">BMI {morph.bmi}</span>
            </div>
            <h3 className="ae-num" style={{ margin: '6px 0 10px', fontSize: '1.08rem', fontWeight: 650 }}>
              {db.character.weightKg} kg · {morph.estimatedBodyFatPct}% BF
            </h3>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              <div>
                <div className="ae-mono" style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: '0.69rem', color: 'var(--ae-ink-2)', marginBottom: 3 }}>
                  <span>Calories</span>
                  <span>
                    {todayKcal} / {db.nutritionTargets.calories} kcal
                  </span>
                </div>
                <div className="ae-progress-track" style={{ height: 6 }}>
                  <div className="ae-progress-fill" style={{ width: `${kcalPct}%` }} />
                </div>
              </div>

              <div>
                <div className="ae-mono" style={{ display: 'flex', justifyContent: 'space-between', gap: 10, fontSize: '0.69rem', color: 'var(--ae-ink-2)', marginBottom: 3 }}>
                  <span>Protein</span>
                  <span>
                    {todayProtein}g / {db.nutritionTargets.proteinG}g
                  </span>
                </div>
                <div className="ae-progress-track" style={{ height: 6 }}>
                  <div className="ae-progress-fill" style={{ width: `${protPct}%`, background: 'var(--ae-green)' }} />
                </div>
              </div>
            </div>
          </div>

          <div style={{ display: 'flex', gap: 8 }}>
            <button type="button" className="ae-btn ae-btn-sm" style={{ flex: 1 }} onClick={() => nav('/aether/nutrition')}>
              Nutrition
            </button>
            <button type="button" className="ae-btn ae-btn-sm" style={{ flex: 1 }} onClick={() => nav('/aether/body')}>
              Body Log
            </button>
          </div>
        </div>

        {/* 3. Capital & Active Goals */}
        <div className="ae-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 12 }}>
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span className="ae-eyebrow">CAPITAL &amp; GOALS</span>
              <span className="ae-badge">{cur}</span>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 8 }}>
              <span style={{ fontSize: '0.76rem', color: 'var(--ae-ink-2)' }}>Liquid</span>
              <strong className="ae-num" style={{ fontSize: '1.1rem' }}>
                {formatMinor(wealth.currentBalanceMinor, cur)}
              </strong>
            </div>

            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', marginTop: 4 }}>
              <span style={{ fontSize: '0.76rem', color: 'var(--ae-ink-2)' }}>Net Worth</span>
              <strong
                className="ae-num"
                style={{
                  fontSize: '1.02rem',
                  color: wealth.netWorthMinor >= 0 ? 'var(--ae-green)' : 'var(--ae-red)',
                }}
              >
                {formatMinor(wealth.netWorthMinor, cur)}
              </strong>
            </div>

            <div
              className="ae-mono"
              style={{
                fontSize: '0.69rem',
                color: 'var(--ae-ink-2)',
                marginTop: 10,
                paddingTop: 8,
                borderTop: '1px solid var(--ae-border)',
              }}
            >
              Month Net: {formatMinor(finSummary.netMinor, cur, { signed: true })} · {activeGoals.length} active{' '}
              {activeGoals.length === 1 ? 'goal' : 'goals'}
              {activeGoals[0] ? ` (${computeGoalProgress(activeGoals[0], db.tasks)}%)` : ''}
            </div>
          </div>

          <button type="button" className="ae-btn ae-btn-sm" onClick={() => nav('/aether/finance')}>
            Open Ledger &amp; Portfolio
          </button>
        </div>
      </div>

      {/* NOTIFICATIONS & DEADLINES MODAL */}
      <AetherModal open={alertsOpen} title="Deadlines & Alerts" onClose={() => setAlertsOpen(false)}>
        {intelligence.alerts.length === 0 ? (
          <div className="ae-empty">Clear board — no overdue tasks, unpaid bills, or pending follow-ups.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {intelligence.alerts.map(al => (
              <button
                key={al.id}
                type="button"
                className="ae-menu-row"
                onClick={() => {
                  setAlertsOpen(false)
                  nav(al.route)
                }}
              >
                <div>
                  <div style={{ fontSize: '0.86rem', fontWeight: 650 }}>{al.title}</div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--ae-ink-2)' }}>{al.subtitle}</div>
                </div>
                <span className={`ae-badge ${al.severity === 'critical' ? 'ae-badge-red' : 'ae-badge-amber'}`}>
                  Open
                </span>
              </button>
            ))}
          </div>
        )}
      </AetherModal>

      {/* UNIFIED MEAL & HYDRATION COMPOSER (SHARED WITH NUTRITION MODULE) */}
      <UnifiedMealComposerModal
        open={quickModal === 'meal'}
        onClose={() => setQuickModal(null)}
        defaultDateIso={todayIso}
        defaultMealType={clockNow.getHours() < 11 ? 'breakfast' : clockNow.getHours() < 16 ? 'lunch' : 'dinner'}
        onLogged={() => setHeroPulse(p => p + 1)}
      />

      {/* QUICK CAPTURE MODAL */}
      <AetherModal
        open={quickModal !== null && quickModal !== 'meal'}
        title={
          quickModal === 'task'
            ? 'New Task'
            : quickModal === 'expense'
              ? 'Log Expense'
              : quickModal === 'body'
                ? 'Log Body Weight'
                : quickModal === 'gate'
                  ? 'Open New Dungeon Gate (Goal)'
                  : 'Quick Reflection'
        }
        onClose={() => setQuickModal(null)}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          {quickModal === 'task' && (
            <>
              <label className="ae-field">
                <span>Task Name</span>
                <input className="ae-input" value={qTitle} onChange={e => setQTitle(e.target.value)} />
              </label>
              <label className="ae-field">
                <span>Priority</span>
                <select className="ae-select" value={qPriority} onChange={e => setQPriority(e.target.value as TaskPriority)}>
                  <option value="p1">P1 — Critical Today</option>
                  <option value="p2">P2 — Important</option>
                  <option value="p3">P3 — Backlog</option>
                </select>
              </label>
              <button
                type="button"
                className="ae-btn ae-btn-primary"
                onClick={() => {
                  if (!qTitle.trim()) return
                  saveTask({
                    title: qTitle,
                    notes: '',
                    category: 'Personal',
                    priority: qPriority,
                    dueDate: todayIso,
                    dueTime: null,
                    recurring: 'none',
                    subtasks: [],
                    linkedGoalId: null,
                  })
                  setQuickModal(null)
                }}
              >
                Save Task
              </button>
            </>
          )}

          {quickModal === 'expense' && (
            <>
              <label className="ae-field">
                <span>What did you spend on?</span>
                <input className="ae-input" value={qTitle} onChange={e => setQTitle(e.target.value)} />
              </label>
              <label className="ae-field">
                <span>Amount ({cur})</span>
                <input className="ae-input" inputMode="decimal" value={qAmount} onChange={e => setQAmount(e.target.value)} />
              </label>
              <button
                type="button"
                className="ae-btn ae-btn-primary"
                onClick={() => {
                  const minor = Math.abs(parseMajorToMinor(qAmount, cur))
                  if (!qTitle.trim() || minor <= 0) return
                  saveTransaction({
                    kind: 'expense',
                    amountMinor: minor,
                    category: EXPENSE_CATEGORIES[0],
                    title: qTitle,
                    note: '',
                    date: todayIso,
                    recurring: 'none',
                    accountId: primaryAccountId,
                  })
                  setHeroPulse(p => p + 1)
                  setQuickModal(null)
                }}
              >
                Record Expense
              </button>
            </>
          )}

          {quickModal === 'body' && (
            <>
              <label className="ae-field">
                <span>Body Weight (kg)</span>
                <input
                  className="ae-input"
                  type="number"
                  step="0.1"
                  min={25}
                  max={350}
                  value={qAmount}
                  onChange={e => setQAmount(e.target.value)}
                />
              </label>
              <label className="ae-field">
                <span>Note (optional)</span>
                <input className="ae-input" value={qTitle} onChange={e => setQTitle(e.target.value)} />
              </label>
              <button
                type="button"
                className="ae-btn ae-btn-primary"
                onClick={() => {
                  const w = Number(qAmount)
                  if (!Number.isFinite(w) || w < 25 || w > 350) return
                  saveBodyLog({
                    date: todayIso,
                    weightKg: w,
                    bodyFatPct: db.character.bodyFatPct,
                    waistCm: db.character.measurements.waistCm,
                    chestCm: db.character.measurements.chestCm,
                    armCm: db.character.measurements.armCm,
                    thighCm: db.character.measurements.thighCm,
                    shoulderCm: db.character.measurements.shoulderCm,
                    sleepHours: null,
                    frontPhotoId: null,
                    sidePhotoId: null,
                    backPhotoId: null,
                    notes: qTitle,
                  })
                  setHeroPulse(p => p + 1)
                  setQuickModal(null)
                }}
              >
                Save Weigh-in
              </button>
            </>
          )}

          {quickModal === 'journal' && (
            <>
              <label className="ae-field">
                <span>Title</span>
                <input className="ae-input" value={qTitle} onChange={e => setQTitle(e.target.value)} />
              </label>
              <label className="ae-field">
                <span>Notes</span>
                <textarea
                  className="ae-textarea"
                  rows={3}
                  value={qSubValue}
                  onChange={e => setQSubValue(e.target.value)}
                />
              </label>
              <button
                type="button"
                className="ae-btn ae-btn-primary"
                onClick={() => {
                  if (!qTitle.trim()) return
                  saveJournalEntry({
                    date: todayIso,
                    title: qTitle,
                    content: qSubValue,
                    mood: 4,
                    energy: 4,
                    tags: ['daily'],
                  })
                  setHeroPulse(p => p + 1)
                  setQuickModal(null)
                }}
              >
                Save Reflection
              </button>
            </>
          )}

          {quickModal === 'gate' && (
            <>
              <label className="ae-field">
                <span>Gate / Goal Objective</span>
                <input
                  className="ae-input"
                  placeholder="e.g. Drop 4kg body fat or Finish OS & DSA Prep"
                  value={qTitle}
                  onChange={e => setQTitle(e.target.value)}
                />
              </label>
              <label className="ae-field">
                <span>Domain</span>
                <select
                  className="ae-select"
                  value={qGoalCategory}
                  onChange={e => setQGoalCategory(e.target.value as GoalCategory)}
                >
                  <option value="fitness">Fitness Raid (STR)</option>
                  <option value="financial">Financial Raid (WLT)</option>
                  <option value="academic">Academic Raid (INT)</option>
                  <option value="career">Career Raid (FOC)</option>
                  <option value="personal">Personal Development (FOC)</option>
                </select>
              </label>
              <label className="ae-field">
                <span>First Boss Milestone (optional)</span>
                <input
                  className="ae-input"
                  placeholder="e.g. Complete Week 1 milestone"
                  value={qSubValue}
                  onChange={e => setQSubValue(e.target.value)}
                />
              </label>
              <button
                type="button"
                className="ae-btn ae-btn-primary"
                onClick={() => {
                  if (!qTitle.trim()) return
                  saveGoal({
                    title: qTitle,
                    description: 'Spawned from Home Dungeon Gate Command',
                    category: qGoalCategory,
                    horizon: 'short',
                    deadline: isoDateOffset(todayIso, 30),
                    status: 'active',
                    manualProgress: 0,
                    useTaskProgress: false,
                    milestones: qSubValue.trim()
                      ? [{ id: `ms_${Date.now()}`, title: qSubValue.trim(), done: false, targetDate: null }]
                      : [],
                    reminderDate: null,
                  })
                  setQuickModal(null)
                }}
              >
                Spawn Dungeon Gate
              </button>
            </>
          )}
        </div>
      </AetherModal>
    </div>
  )
}
