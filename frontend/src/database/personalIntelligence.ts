import type { AetherDatabaseState, TaskItem } from './types.ts'
import type { GymWorkoutSummary } from './lifeScoreEngine.ts'
import { computeGoalProgress, computeLifeScore, isHabitScheduledOn, isoDateOffset } from './lifeScoreEngine.ts'
import { analyzeFinancialIntelligence, type InsightSeverity } from './financialIntelligence.ts'
import { computeAllStreaks } from './streakEngine.ts'

export interface PersonalInsight {
  id: string
  domain: 'tasks' | 'habits' | 'fitness' | 'nutrition' | 'learning' | 'finance' | 'network' | 'goals'
  severity: InsightSeverity
  basis: 'fact' | 'estimate'
  title: string
  detail: string
  actionLabel: string
  actionRoute: string
}

export interface RecommendedFocusItem {
  id: string
  title: string
  reason: string
  priorityBadge: string
  done: boolean
  taskId: string | null
  route: string
}

export interface CommandAlertItem {
  id: string
  severity: InsightSeverity
  title: string
  subtitle: string
  route: string
}

export interface PersonalIntelligenceReport {
  lifeScoreToday: number
  lifeScoreDelta7d: number
  overdueTasks: TaskItem[]
  recommendedFocus: RecommendedFocusItem[]
  wins: PersonalInsight[]
  bottlenecks: PersonalInsight[]
  alerts: CommandAlertItem[]
}

/**
 * Centralized Personal Intelligence Engine.
 * Synthesizes verified user activity across Life, Finance, Protected OpenGym, Nutrition,
 * Learning, Network, Goals, and Streaks without fabricating conclusions.
 */
export function analyzePersonalIntelligence(
  db: AetherDatabaseState,
  gymWorkouts: GymWorkoutSummary[],
  todayIso: string,
  scheduledGymRoutineName: string | null = null
): PersonalIntelligenceReport {
  const scoreToday = computeLifeScore(db, gymWorkouts, todayIso).totalScore
  const score7dAgo = computeLifeScore(db, gymWorkouts, isoDateOffset(todayIso, -7)).totalScore
  const lifeScoreDelta7d = scoreToday - score7dAgo

  const streaks = computeAllStreaks(db, gymWorkouts, todayIso)
  const finReport = analyzeFinancialIntelligence(db, todayIso)

  const overdueTasks = db.tasks
    .filter(t => !t.completed && t.dueDate !== null && t.dueDate < todayIso)
    .sort((a, b) => a.priority.localeCompare(b.priority) || (a.dueDate ?? '').localeCompare(b.dueDate ?? ''))

  const todayTasks = db.tasks
    .filter(t => !t.completed && (t.dueDate === todayIso || t.priority === 'p1' || t.priority === 'p2'))
    .sort((a, b) => a.priority.localeCompare(b.priority))

  // Build realistic Top-3 Recommended Daily Focus from actual tasks, scheduled gym, habits & learning
  const recommendedFocus: RecommendedFocusItem[] = []
  const usedTaskIds = new Set<string>()

  for (const t of [...overdueTasks, ...todayTasks]) {
    if (recommendedFocus.length >= 3) break
    if (usedTaskIds.has(t.id)) continue
    usedTaskIds.add(t.id)
    const isOverdue = t.dueDate !== null && t.dueDate < todayIso
    recommendedFocus.push({
      id: `rec_tsk_${t.id}`,
      title: t.title,
      reason: isOverdue ? `Overdue since ${t.dueDate}` : `Due ${t.dueDate === todayIso ? 'today' : 'priority'}`,
      priorityBadge: isOverdue ? 'OVERDUE' : t.priority.toUpperCase(),
      done: t.completed,
      taskId: t.id,
      route: '/aether/tasks',
    })
  }

  const trainedToday = gymWorkouts.some(w => w.d === todayIso)
  if (recommendedFocus.length < 3 && (scheduledGymRoutineName || !trainedToday)) {
    recommendedFocus.push({
      id: 'rec_gym_today',
      title: scheduledGymRoutineName ? `Gym — ${scheduledGymRoutineName}` : 'Complete AETHER Gym Session',
      reason: trainedToday ? 'Completed today' : 'Scheduled physical training',
      priorityBadge: 'STR',
      done: trainedToday,
      taskId: null,
      route: '/home',
    })
  }

  const pendingHabit = db.habits.find(
    h => !h.archived && isHabitScheduledOn(h, todayIso) && h.logs[todayIso] !== 'done'
  )
  if (recommendedFocus.length < 3 && pendingHabit) {
    recommendedFocus.push({
      id: `rec_hab_${pendingHabit.id}`,
      title: pendingHabit.title,
      reason: 'Scheduled daily habit',
      priorityBadge: 'HABIT',
      done: false,
      taskId: null,
      route: '/aether/habits',
    })
  }

  if (recommendedFocus.length < 3 && db.subjects.length > 0) {
    const todayStudyMin = db.studySessions
      .filter(s => s.date === todayIso)
      .reduce((s, x) => s + x.durationMinutes, 0)
    const goalMin = db.studyDailyGoalMin || 60
    if (todayStudyMin < goalMin) {
      recommendedFocus.push({
        id: 'rec_study_today',
        title: `Study ${db.subjects[0]?.name ?? 'Active Course'} (${goalMin - todayStudyMin}m left)`,
        reason: 'Daily learning target',
        priorityBadge: 'INT',
        done: false,
        taskId: null,
        route: '/aether/learning',
      })
    }
  }

  const wins: PersonalInsight[] = []
  const bottlenecks: PersonalInsight[] = []
  const alerts: CommandAlertItem[] = []

  // Overdue Tasks Bottleneck
  if (overdueTasks.length > 0) {
    bottlenecks.push({
      id: 'pi_overdue_tasks',
      domain: 'tasks',
      severity: 'warning',
      basis: 'fact',
      title: `${overdueTasks.length} overdue task${overdueTasks.length === 1 ? '' : 's'} holding back Focus score`,
      detail: `Top item: "${overdueTasks[0]?.title}". Clear or reschedule to restore momentum.`,
      actionLabel: 'Resolve Tasks',
      actionRoute: '/aether/tasks',
    })
    alerts.push({
      id: 'al_overdue',
      severity: 'warning',
      title: `${overdueTasks.length} Overdue Task${overdueTasks.length === 1 ? '' : 's'}`,
      subtitle: overdueTasks[0]?.title ?? '',
      route: '/aether/tasks',
    })
  }

  // Streaks & Habit Consistency
  const weekStart = isoDateOffset(todayIso, -6)
  let hDone7 = 0
  let hSched7 = 0
  for (let i = 0; i < 7; i++) {
    const d = isoDateOffset(todayIso, -i)
    for (const h of db.habits.filter(x => !x.archived)) {
      if (h.logs[d] === 'done') {
        hDone7++
        hSched7++
      } else if (isHabitScheduledOn(h, d)) {
        hSched7++
      }
    }
  }
  if (hSched7 > 0) {
    const hRate = Math.round((hDone7 * 100) / hSched7)
    if (hRate >= 75) {
      wins.push({
        id: 'pi_habit_win',
        domain: 'habits',
        severity: 'positive',
        basis: 'fact',
        title: `${hRate}% habit execution over the last 7 days`,
        detail: `${hDone7} of ${hSched7} scheduled habit check-ins completed.`,
        actionLabel: 'View Habits',
        actionRoute: '/aether/habits',
      })
    } else if (hRate < 45) {
      bottlenecks.push({
        id: 'pi_habit_drop',
        domain: 'habits',
        severity: 'warning',
        basis: 'fact',
        title: `Habit consistency dipped to ${hRate}% this week`,
        detail: 'Focus on completing your easiest keystone habit first thing in the morning.',
        actionLabel: 'Open Habits',
        actionRoute: '/aether/habits',
      })
    }
  }

  // Protected OpenGym Training Consistency
  const gym7 = gymWorkouts.filter(w => w.d >= weekStart && w.d <= todayIso).length
  const gymTarget = Math.max(1, db.character.workoutFreqTarget || 4)
  if (gym7 >= gymTarget) {
    wins.push({
      id: 'pi_gym_win',
      domain: 'fitness',
      severity: 'positive',
      basis: 'fact',
      title: `Weekly training target achieved (${gym7}/${gymTarget} sessions)`,
      detail: `Active ${streaks.workout.current}d workout streak driving STR & VIT progression.`,
      actionLabel: 'Gym Stats',
      actionRoute: '/stats',
    })
  }

  // Nutrition & Protein Check on Training Days
  const mealsToday = db.mealLogs.filter(m => m.date === todayIso)
  const proteinToday = Math.round(mealsToday.reduce((s, m) => s + m.proteinG, 0))
  if (trainedToday && mealsToday.length > 0 && db.nutritionTargets.proteinG > 0 && proteinToday < db.nutritionTargets.proteinG * 0.6) {
    bottlenecks.push({
      id: 'pi_protein_gap',
      domain: 'nutrition',
      severity: 'info',
      basis: 'fact',
      title: `Post-workout protein at ${proteinToday}g / ${db.nutritionTargets.proteinG}g`,
      detail: `You trained today—add ${db.nutritionTargets.proteinG - proteinToday}g protein for optimal recovery.`,
      actionLabel: 'Log Fuel',
      actionRoute: '/aether/nutrition',
    })
  }

  // Learning Momentum
  const study7Min = db.studySessions
    .filter(s => s.date >= weekStart && s.date <= todayIso)
    .reduce((s, x) => s + x.durationMinutes, 0)
  if (study7Min >= 180) {
    wins.push({
      id: 'pi_study_win',
      domain: 'learning',
      severity: 'positive',
      basis: 'fact',
      title: `${(study7Min / 60).toFixed(1)} hours of deep study logged in 7 days`,
      detail: 'Compounding INT attribute and course mastery.',
      actionLabel: 'Learning',
      actionRoute: '/aether/learning',
    })
  } else if (db.courses.some(c => c.status === 'active') && study7Min === 0) {
    bottlenecks.push({
      id: 'pi_study_stall',
      domain: 'learning',
      severity: 'info',
      basis: 'fact',
      title: '0 study minutes logged across active courses this week',
      detail: 'Run a single 25-minute Pomodoro sprint to restart learning momentum.',
      actionLabel: 'Start Session',
      actionRoute: '/aether/learning',
    })
  }

  // Network Follow-Ups & Upcoming Deadlines
  const dueContacts = db.contacts.filter(c => c.followUpDate && c.followUpDate <= todayIso)
  if (dueContacts.length > 0) {
    alerts.push({
      id: 'al_network',
      severity: 'info',
      title: `${dueContacts.length} Network Follow-Up${dueContacts.length === 1 ? '' : 's'} Due`,
      subtitle: dueContacts.map(c => c.name).slice(0, 2).join(', '),
      route: '/aether/network',
    })
  }

  // Goal Deadlines within 7 days
  const horizon7 = isoDateOffset(todayIso, 7)
  for (const g of db.goals) {
    if (g.status === 'active' && g.deadline >= todayIso && g.deadline <= horizon7) {
      const pct = computeGoalProgress(g, db.tasks)
      alerts.push({
        id: `al_goal_${g.id}`,
        severity: pct < 70 ? 'warning' : 'info',
        title: `Goal Deadline ${g.deadline}: ${g.title}`,
        subtitle: `${pct}% complete`,
        route: '/aether/goals',
      })
    }
  }

  // Merge Financial Insights into Personal Intelligence & Command Alerts
  for (const fi of finReport.insights) {
    if (fi.severity === 'positive') {
      wins.push({
        id: fi.id,
        domain: 'finance',
        severity: 'positive',
        basis: fi.basis,
        title: fi.title,
        detail: fi.detail,
        actionLabel: 'Finance',
        actionRoute: fi.actionRoute,
      })
    } else if (fi.severity === 'critical' || fi.severity === 'warning') {
      bottlenecks.push({
        id: fi.id,
        domain: 'finance',
        severity: fi.severity,
        basis: fi.basis,
        title: fi.title,
        detail: fi.detail,
        actionLabel: 'Review Finance',
        actionRoute: fi.actionRoute,
      })
      alerts.push({
        id: `al_${fi.id}`,
        severity: fi.severity,
        title: fi.title,
        subtitle: fi.detail,
        route: fi.actionRoute,
      })
    }
  }

  return {
    lifeScoreToday: scoreToday,
    lifeScoreDelta7d,
    overdueTasks,
    recommendedFocus,
    wins,
    bottlenecks,
    alerts,
  }
}
