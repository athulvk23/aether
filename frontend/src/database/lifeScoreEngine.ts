import type {
  AetherDatabaseState,
  GoalItem,
  Habit,
  LifeScoreWeights,
  StudySession,
  TaskItem,
} from './types.ts'
import { computeMonthFinanceSummary } from './financeEngine.ts'

export interface GymWorkoutSummary {
  id?: string | number
  d: string
  name?: string
  vol?: number
  dur?: number
  start?: number
  end?: number
}

export function isoDateOffset(baseIso: string, deltaDays: number): string {
  const d = new Date(baseIso + 'T12:00:00')
  d.setDate(d.getDate() + deltaDays)
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

export function getTodayIso(): string {
  const d = new Date()
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
}

export function isHabitScheduledOn(habit: Habit, dateIso: string): boolean {
  if (habit.archived) return false
  if (habit.frequency === 'daily') return true
  const d = new Date(dateIso + 'T12:00:00')
  const dow = d.getDay()
  if (habit.frequency === 'custom') {
    return habit.customDays.length > 0 ? habit.customDays.includes(dow) : true
  }
  // weekly frequency: count completions in Mon-Sun week of dateIso
  const offsetToMon = (dow + 6) % 7
  let doneInWeek = 0
  for (let i = 0; i < 7; i++) {
    const dayIso = isoDateOffset(dateIso, i - offsetToMon)
    if (habit.logs[dayIso] === 'done') doneInWeek++
  }
  if (habit.logs[dateIso] === 'done') return true
  return doneInWeek < Math.max(1, habit.targetDaysPerWeek)
}

export function computeHabitStreak(habit: Habit, todayIso: string): { current: number; best: number; completionRate30d: number } {
  let current = 0
  for (let i = 0; i < 365; i++) {
    const iso = isoDateOffset(todayIso, -i)
    const status = habit.logs[iso]
    if (status === 'done') {
      current++
    } else if (status === 'missed') {
      break
    } else {
      if (i === 0) continue // Today still in progress
      if (habit.frequency === 'daily' || (habit.frequency === 'custom' && habit.customDays.includes(new Date(iso + 'T12:00:00').getDay()))) {
        break
      }
    }
  }

  // Best streak over logged history + last 365 days
  const allDates = Object.keys(habit.logs).sort()
  let best = current
  if (allDates.length > 0) {
    const startIso = allDates[0] ?? todayIso
    let run = 0
    let cursor = startIso
    let guard = 0
    while (cursor <= todayIso && guard < 2000) {
      guard++
      const st = habit.logs[cursor]
      if (st === 'done') {
        run++
        if (run > best) best = run
      } else if (st === 'missed') {
        run = 0
      } else if (habit.frequency === 'daily' || (habit.frequency === 'custom' && habit.customDays.includes(new Date(cursor + 'T12:00:00').getDay()))) {
        if (cursor !== todayIso) run = 0
      }
      cursor = isoDateOffset(cursor, 1)
    }
  }

  let scheduled30 = 0
  let done30 = 0
  for (let i = 0; i < 30; i++) {
    const iso = isoDateOffset(todayIso, -i)
    if (habit.logs[iso] === 'done') {
      done30++
      scheduled30++
    } else if (isHabitScheduledOn(habit, iso)) {
      scheduled30++
    }
  }
  const completionRate30d = scheduled30 > 0 ? Math.round((done30 * 100) / scheduled30) : 0
  return { current, best, completionRate30d }
}

export interface HeatmapCell {
  date: string
  doneCount: number
  scheduledCount: number
  ratio: number
  /** 0 = none, 1..4 = quartiles of intensity */
  level: 0 | 1 | 2 | 3 | 4
}

export function buildHabitHeatmap(habits: Habit[], todayIso: string, weeks = 20): HeatmapCell[] {
  const active = habits.filter(h => !h.archived)
  const end = new Date(todayIso + 'T12:00:00')
  const endDow = (end.getDay() + 6) % 7 // Mon=0..Sun=6
  const totalDays = (weeks - 1) * 7 + (endDow + 1)
  const cells: HeatmapCell[] = []

  for (let i = totalDays - 1; i >= 0; i--) {
    const iso = isoDateOffset(todayIso, -i)
    let doneCount = 0
    let scheduledCount = 0
    for (const h of active) {
      const done = h.logs[iso] === 'done'
      const sched = done || isHabitScheduledOn(h, iso)
      if (sched) scheduledCount++
      if (done) doneCount++
    }
    const ratio = scheduledCount > 0 ? doneCount / scheduledCount : 0
    let level: 0 | 1 | 2 | 3 | 4 = 0
    if (doneCount > 0) {
      if (ratio >= 0.95) level = 4
      else if (ratio >= 0.66) level = 3
      else if (ratio >= 0.34) level = 2
      else level = 1
    }
    cells.push({ date: iso, doneCount, scheduledCount, ratio, level })
  }
  return cells
}

export function computeGoalProgress(goal: GoalItem, tasks: TaskItem[]): number {
  if (goal.status === 'completed') return 100
  const linkedTasks = tasks.filter(t => t.linkedGoalId === goal.id)
  const milestones = goal.milestones

  if (goal.useTaskProgress && (linkedTasks.length > 0 || milestones.length > 0)) {
    const totalUnits = linkedTasks.length + milestones.length
    const doneUnits =
      linkedTasks.filter(t => t.completed).length + milestones.filter(m => m.done).length
    return Math.min(100, Math.max(0, Math.round((doneUnits * 100) / totalUnits)))
  }

  if (milestones.length > 0 && goal.manualProgress === 0) {
    const doneM = milestones.filter(m => m.done).length
    return Math.round((doneM * 100) / milestones.length)
  }

  return Math.min(100, Math.max(0, Math.round(goal.manualProgress)))
}

export function computeStudyStreak(sessions: StudySession[], todayIso: string): number {
  const byDay = new Set(sessions.filter(s => s.durationMinutes > 0).map(s => s.date))
  let streak = 0
  for (let i = 0; i < 365; i++) {
    const iso = isoDateOffset(todayIso, -i)
    if (byDay.has(iso)) {
      streak++
    } else if (i === 0) {
      continue
    } else {
      break
    }
  }
  return streak
}

export function computeOverallAuraStreak(
  db: AetherDatabaseState,
  gymWorkouts: GymWorkoutSummary[],
  todayIso: string
): number {
  const gymDays = new Set(gymWorkouts.map(w => w.d))
  const studyDays = new Set(db.studySessions.filter(s => s.durationMinutes > 0).map(s => s.date))
  const journalDays = new Set(db.journalEntries.map(j => j.date))
  const taskDays = new Set(
    db.tasks
      .filter(t => t.completed && t.completedAt)
      .map(t => {
        const d = new Date(t.completedAt!)
        return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      })
  )

  let streak = 0
  for (let i = 0; i < 365; i++) {
    const iso = isoDateOffset(todayIso, -i)
    const anyHabitDone = db.habits.some(h => h.logs[iso] === 'done')
    const active =
      anyHabitDone || gymDays.has(iso) || studyDays.has(iso) || journalDays.has(iso) || taskDays.has(iso)
    if (active) {
      streak++
    } else if (i === 0) {
      continue
    } else {
      break
    }
  }
  return streak
}

export interface CategoryScoreDetail {
  key: keyof LifeScoreWeights
  label: string
  weight: number
  rawPct: number
  earnedPoints: number
  summary: string
}

export interface LifeScoreBreakdown {
  date: string
  totalScore: number
  grade: 'S' | 'A' | 'B' | 'C' | 'D'
  categories: CategoryScoreDetail[]
}

export function normalizeWeights(w: LifeScoreWeights): LifeScoreWeights {
  const sum =
    Math.max(0, w.habits) +
    Math.max(0, w.tasks) +
    Math.max(0, w.fitness) +
    Math.max(0, w.learning) +
    Math.max(0, w.finance) +
    Math.max(0, w.goals)
  if (sum <= 0) {
    return { habits: 20, tasks: 20, fitness: 20, learning: 15, finance: 15, goals: 10 }
  }
  return {
    habits: (Math.max(0, w.habits) * 100) / sum,
    tasks: (Math.max(0, w.tasks) * 100) / sum,
    fitness: (Math.max(0, w.fitness) * 100) / sum,
    learning: (Math.max(0, w.learning) * 100) / sum,
    finance: (Math.max(0, w.finance) * 100) / sum,
    goals: (Math.max(0, w.goals) * 100) / sum,
  }
}

/**
 * Computes the AETHER Life Score (0..100) strictly from real persisted data.
 * Rules:
 * 1. Habits: Scheduled habits completed on `dateIso` (or rolling 7d rate if 0 due today).
 * 2. Tasks: Due/completed tasks ratio on `dateIso` minus 10% penalty per overdue task.
 * 3. Fitness: OpenGym workout today (100%) or rolling 7d frequency (target 4/wk) blended with protein/calorie adherence.
 * 4. Learning: Study duration on `dateIso` (70%) + rolling 7d study consistency (30%) vs daily study goal.
 * 5. Finance: Monthly budget discipline + positive net savings / cashflow for `dateIso`'s month.
 * 6. Goals: Mean completion percentage across active & completed personal goals.
 */
export function computeLifeScore(
  db: AetherDatabaseState,
  gymWorkouts: GymWorkoutSummary[],
  dateIso: string
): LifeScoreBreakdown {
  const weights = normalizeWeights(db.profile.lifeScoreWeights)

  // 1. HABITS
  const activeHabits = db.habits.filter(h => !h.archived)
  let habitRaw = 0
  let habitSummary = 'No habits created yet'
  if (activeHabits.length > 0) {
    const dueToday = activeHabits.filter(h => h.logs[dateIso] === 'done' || isHabitScheduledOn(h, dateIso))
    const doneToday = activeHabits.filter(h => h.logs[dateIso] === 'done').length
    if (dueToday.length > 0) {
      habitRaw = Math.min(1, doneToday / dueToday.length)
      habitSummary = `${doneToday}/${dueToday.length} completed`
    } else {
      let d7 = 0
      let s7 = 0
      for (let i = 0; i < 7; i++) {
        const d = isoDateOffset(dateIso, -i)
        for (const h of activeHabits) {
          if (h.logs[d] === 'done') {
            d7++
            s7++
          } else if (isHabitScheduledOn(h, d)) {
            s7++
          }
        }
      }
      habitRaw = s7 > 0 ? d7 / s7 : 0
      habitSummary = `Rest day (${Math.round(habitRaw * 100)}% 7d rate)`
    }
  }

  // 2. TASKS
  let taskRaw = 0
  let taskSummary = 'No tasks logged yet'
  if (db.tasks.length > 0) {
    const completedOnDate = db.tasks.filter(t => {
      if (!t.completed) return false
      if (t.dueDate === dateIso) return true
      if (!t.completedAt) return false
      const d = new Date(t.completedAt)
      const cIso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
      return cIso === dateIso
    })
    const dueOnDate = db.tasks.filter(t => t.dueDate === dateIso)
    const overdue = db.tasks.filter(t => !t.completed && t.dueDate !== null && t.dueDate < dateIso)
    const totalPool = new Set([...dueOnDate.map(t => t.id), ...completedOnDate.map(t => t.id)]).size

    if (totalPool > 0) {
      const base = completedOnDate.length / totalPool
      taskRaw = Math.max(0, Math.min(1, base - overdue.length * 0.08))
      taskSummary = `${completedOnDate.length}/${totalPool} done${overdue.length > 0 ? ` · ${overdue.length} overdue` : ''}`
    } else {
      const weekStart = isoDateOffset(dateIso, -6)
      const done7d = db.tasks.filter(t => {
        if (!t.completed || !t.completedAt) return false
        const d = new Date(t.completedAt)
        const cIso = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
        return cIso >= weekStart && cIso <= dateIso
      }).length
      taskRaw = Math.max(0, Math.min(1, done7d / 5 - overdue.length * 0.08))
      taskSummary = `${done7d} done in 7d${overdue.length > 0 ? ` · ${overdue.length} overdue` : ''}`
    }
  }

  // 3. FITNESS (OpenGym + Nutrition)
  const trainedToday = gymWorkouts.some(w => w.d === dateIso)
  const weekStartIso = isoDateOffset(dateIso, -6)
  const workouts7d = gymWorkouts.filter(w => w.d >= weekStartIso && w.d <= dateIso).length
  const gymComponent = trainedToday ? 1 : Math.min(1, workouts7d / 4)

  const mealsToday = db.mealLogs.filter(m => m.date === dateIso)
  const proteinToday = mealsToday.reduce((s, m) => s + m.proteinG, 0)
  const kcalToday = mealsToday.reduce((s, m) => s + m.calories, 0)
  let fitnessRaw = 0
  let fitnessSummary = 'No workouts or meals logged'

  if (gymWorkouts.length > 0 || mealsToday.length > 0) {
    if (mealsToday.length > 0 && db.nutritionTargets.proteinG > 0) {
      const protScore = Math.min(1, proteinToday / db.nutritionTargets.proteinG)
      const kcalDiffRatio =
        db.nutritionTargets.calories > 0
          ? Math.abs(kcalToday - db.nutritionTargets.calories) / db.nutritionTargets.calories
          : 0
      const kcalScore = Math.max(0, 1 - kcalDiffRatio)
      const nutComponent = protScore * 0.65 + kcalScore * 0.35
      fitnessRaw = gymWorkouts.length > 0 ? gymComponent * 0.65 + nutComponent * 0.35 : nutComponent
      fitnessSummary = `${trainedToday ? 'Trained today' : `${workouts7d}x/7d gym`} · ${Math.round(proteinToday)}g protein`
    } else {
      fitnessRaw = gymComponent
      fitnessSummary = trainedToday ? 'Workout logged today' : `${workouts7d} gym sessions in 7d`
    }
  }

  // 4. LEARNING
  const goalMin = Math.max(15, db.studyDailyGoalMin || 60)
  const todayMin = db.studySessions
    .filter(s => s.date === dateIso)
    .reduce((acc, s) => acc + s.durationMinutes, 0)
  const weekMin = db.studySessions
    .filter(s => s.date >= weekStartIso && s.date <= dateIso)
    .reduce((acc, s) => acc + s.durationMinutes, 0)
  let learningRaw = 0
  let learningSummary = 'No study sessions logged'
  if (db.studySessions.length > 0) {
    learningRaw = Math.min(1, (todayMin / goalMin) * 0.7 + (weekMin / (goalMin * 5)) * 0.3)
    learningSummary = `${todayMin}m today · ${(weekMin / 60).toFixed(1)}h in 7d`
  }

  // 5. FINANCE
  const monthKey = dateIso.slice(0, 7)
  const fin = computeMonthFinanceSummary(db.transactions, db.budgets, monthKey)
  let financeRaw = 0
  let financeSummary = 'No financial activity logged'
  if (fin.incomeMinor > 0 || fin.expenseMinor > 0 || fin.effectiveBudgetMinor > 0 || db.savings.length > 0) {
    let budgetScore = 0.75
    if (fin.effectiveBudgetMinor > 0) {
      if (fin.budgetUtilizationPct <= 85) budgetScore = 1
      else if (fin.budgetUtilizationPct >= 120) budgetScore = 0
      else budgetScore = (120 - fin.budgetUtilizationPct) / 35
    } else if (fin.incomeMinor > 0) {
      budgetScore = fin.expenseMinor <= fin.incomeMinor ? 1 : Math.max(0, fin.incomeMinor / fin.expenseMinor)
    }

    const totalSaved = db.savings.reduce((acc, g) => acc + g.currentMinor, 0)
    const totalTarget = db.savings.reduce((acc, g) => acc + g.targetMinor, 0)
    const savingsRatio = totalTarget > 0 ? Math.min(1, totalSaved / totalTarget) : fin.netMinor >= 0 ? 0.8 : 0.3
    financeRaw = Math.min(1, Math.max(0, budgetScore * 0.65 + savingsRatio * 0.35))
    financeSummary =
      fin.effectiveBudgetMinor > 0
        ? `${fin.budgetUtilizationPct}% of monthly budget used`
        : fin.netMinor >= 0
          ? 'Positive monthly cashflow'
          : 'Expenses exceed monthly income'
  }

  // 6. PERSONAL GOALS
  const trackedGoals = db.goals.filter(g => g.status !== 'paused')
  let goalsRaw = 0
  let goalsSummary = 'No active goals set'
  if (trackedGoals.length > 0) {
    const sumPct = trackedGoals.reduce((acc, g) => acc + computeGoalProgress(g, db.tasks), 0)
    goalsRaw = sumPct / (trackedGoals.length * 100)
    goalsSummary = `${Math.round(goalsRaw * 100)}% avg across ${trackedGoals.length} goal${trackedGoals.length === 1 ? '' : 's'}`
  }

  const rawEntries: Array<{ key: keyof LifeScoreWeights; label: string; raw: number; summary: string }> = [
    { key: 'habits', label: 'Habits', raw: habitRaw, summary: habitSummary },
    { key: 'tasks', label: 'Tasks', raw: taskRaw, summary: taskSummary },
    { key: 'fitness', label: 'Fitness', raw: fitnessRaw, summary: fitnessSummary },
    { key: 'learning', label: 'Learning', raw: learningRaw, summary: learningSummary },
    { key: 'finance', label: 'Finance', raw: financeRaw, summary: financeSummary },
    { key: 'goals', label: 'Goals', raw: goalsRaw, summary: goalsSummary },
  ]

  const categories: CategoryScoreDetail[] = rawEntries.map(e => {
    const w = weights[e.key]
    const earned = Math.round(e.raw * w * 10) / 10
    return {
      key: e.key,
      label: e.label,
      weight: Math.round(w * 10) / 10,
      rawPct: Math.round(e.raw * 100),
      earnedPoints: earned,
      summary: e.summary,
    }
  })

  const totalScore = Math.min(
    100,
    Math.max(0, Math.round(categories.reduce((acc, c) => acc + c.earnedPoints, 0)))
  )
  const grade: 'S' | 'A' | 'B' | 'C' | 'D' =
    totalScore >= 90 ? 'S' : totalScore >= 75 ? 'A' : totalScore >= 60 ? 'B' : totalScore >= 40 ? 'C' : 'D'

  return {
    date: dateIso,
    totalScore,
    grade,
    categories,
  }
}
