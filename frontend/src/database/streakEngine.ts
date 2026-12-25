import type { AetherDatabaseState, StreakFreezePolicy } from './types.ts'
import type { GymWorkoutSummary } from './lifeScoreEngine.ts'
import { isoDateOffset } from './lifeScoreEngine.ts'

export interface DomainStreakSummary {
  current: number
  best: number
  freezesApplied: number
  activeToday: boolean
}

export interface AllStreaksSummary {
  policy: StreakFreezePolicy
  dailyHabit: DomainStreakSummary
  workout: DomainStreakSummary
  weeklyWorkoutWeeks: number
  quest: DomainStreakSummary
  learning: DomainStreakSummary
  savings: DomainStreakSummary
  overallDiscipline: DomainStreakSummary
}

function allowedGapQuota(policy: StreakFreezePolicy, configuredFreezes: number): number {
  if (policy === 'none') return 0
  if (policy === 'gentle') return 1
  return Math.max(2, configuredFreezes)
}

export function computeDateSetStreak(
  activeDates: Set<string>,
  excusedDates: Set<string>,
  todayIso: string,
  policy: StreakFreezePolicy,
  configuredFreezes: number
): DomainStreakSummary {
  const maxFreezes = allowedGapQuota(policy, configuredFreezes)
  let current = 0
  let freezesApplied = 0
  let pendingFreezes = 0
  let consecutiveGaps = 0

  for (let i = 0; i < 365; i++) {
    const iso = isoDateOffset(todayIso, -i)
    if (activeDates.has(iso)) {
      current++
      freezesApplied += pendingFreezes
      pendingFreezes = 0
      consecutiveGaps = 0
    } else if (excusedDates.has(iso)) {
      // Rest / illness days neither increment nor break a streak
      continue
    } else if (i === 0) {
      // Today is still open until midnight local time
      continue
    } else {
      consecutiveGaps++
      const maxConsecutive = policy === 'generous' ? 2 : 1
      if (freezesApplied + pendingFreezes < maxFreezes && consecutiveGaps <= maxConsecutive) {
        pendingFreezes++
      } else {
        break
      }
    }
  }

  // Best streak over sorted active history
  const sorted = [...activeDates].sort()
  let best = current
  if (sorted.length > 0) {
    const first = sorted[0] ?? todayIso
    let cursor = first
    let run = 0
    let usedInRun = 0
    let guard = 0
    while (cursor <= todayIso && guard < 1500) {
      guard++
      if (activeDates.has(cursor)) {
        run++
        if (run > best) best = run
      } else if (excusedDates.has(cursor)) {
        // Preserved across excused date
      } else if (cursor !== todayIso) {
        if (usedInRun < maxFreezes) {
          usedInRun++
        } else {
          run = 0
          usedInRun = 0
        }
      }
      cursor = isoDateOffset(cursor, 1)
    }
  }

  return {
    current,
    best,
    freezesApplied,
    activeToday: activeDates.has(todayIso),
  }
}

export function computeAllStreaks(
  db: AetherDatabaseState,
  gymWorkouts: GymWorkoutSummary[],
  todayIso: string
): AllStreaksSummary {
  const { policy, freezesAvailable, excusedDates: excusedList } = db.rpg.streakConfig
  const excused = new Set(excusedList)

  const habitDates = new Set<string>()
  for (const h of db.habits) {
    if (h.archived) continue
    for (const [d, st] of Object.entries(h.logs)) {
      if (st === 'done') habitDates.add(d)
    }
  }

  const workoutDates = new Set<string>(gymWorkouts.map(w => w.d))

  // Weekly workout streak (consecutive Mon-Sun weeks meeting >= 1 or target workouts)
  const targetPerWeek = Math.max(1, Math.min(3, db.character.workoutFreqTarget || 3))
  const dObj = new Date(todayIso + 'T12:00:00')
  const offsetToMon = (dObj.getDay() + 6) % 7
  const currentMon = isoDateOffset(todayIso, -offsetToMon)
  let weeklyWorkoutWeeks = 0
  for (let w = 0; w < 52; w++) {
    const mon = isoDateOffset(currentMon, -w * 7)
    const sun = isoDateOffset(mon, 6)
    const count = gymWorkouts.filter(wk => wk.d >= mon && wk.d <= sun).length
    if (count >= targetPerWeek || (w === 0 && count > 0)) {
      weeklyWorkoutWeeks++
    } else if (w === 0) {
      continue
    } else {
      break
    }
  }

  const questDates = new Set<string>()
  for (const q of db.rpg.quests) {
    if ((q.status === 'completed' || q.status === 'claimed') && q.streakContribution) {
      questDates.add(q.dueDate)
    }
  }
  for (const ev of db.rpg.xpLedger) {
    if (ev.category === 'quest' && ev.deltaXp > 0) questDates.add(ev.date)
  }

  const learningDates = new Set<string>(
    db.studySessions.filter(s => s.durationMinutes > 0).map(s => s.date)
  )

  const savingsDates = new Set<string>()
  for (const sg of db.savings) {
    for (const entry of sg.history) {
      if (entry.deltaMinor > 0) savingsDates.add(entry.date)
    }
  }
  for (const tx of db.transactions) {
    if (tx.kind === 'income' || tx.category === 'Investments') savingsDates.add(tx.date)
  }

  const taskDates = new Set<string>()
  for (const t of db.tasks) {
    if (t.completed && t.completedAt) {
      const dt = new Date(t.completedAt)
      const iso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
      taskDates.add(iso)
    }
  }

  const disciplineDates = new Set<string>([
    ...habitDates,
    ...workoutDates,
    ...questDates,
    ...learningDates,
    ...taskDates,
  ])

  // Workouts naturally have rest days; give workout daily streak at least gentle 1-day rest buffer unless policy==='none'
  const workoutFreezes = policy === 'none' ? 0 : Math.max(2, freezesAvailable)

  return {
    policy,
    dailyHabit: computeDateSetStreak(habitDates, excused, todayIso, policy, freezesAvailable),
    workout: computeDateSetStreak(workoutDates, excused, todayIso, policy, workoutFreezes),
    weeklyWorkoutWeeks,
    quest: computeDateSetStreak(questDates, excused, todayIso, policy, freezesAvailable),
    learning: computeDateSetStreak(learningDates, excused, todayIso, policy, freezesAvailable),
    savings: computeDateSetStreak(savingsDates, excused, todayIso, policy, Math.max(2, freezesAvailable)),
    overallDiscipline: computeDateSetStreak(disciplineDates, excused, todayIso, policy, freezesAvailable),
  }
}
