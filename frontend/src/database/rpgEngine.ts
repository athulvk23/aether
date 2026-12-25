import type {
  AchievementItem,
  AetherDatabaseState,
  QuestDifficulty,
  QuestItem,
  RewardItem,
  RpgAttributeKey,
  RpgRankTier,
  XpConfig,
  XpEvent,
  XpSourceType,
} from './types.ts'
import type { GymWorkoutSummary } from './lifeScoreEngine.ts'
import { computeGoalProgress, getTodayIso, isHabitScheduledOn, isoDateOffset } from './lifeScoreEngine.ts'
import { computeAllStreaks } from './streakEngine.ts'
import { EVOLUTION_RANKS, getRankForLevel100 } from './evolutionTree.ts'

export const RPG_ATTRIBUTES: ReadonlyArray<{
  key: RpgAttributeKey
  label: string
  shortDesc: string
  color: string
}> = [
  { key: 'STR', label: 'Strength', shortDesc: 'OpenGym workouts, training volume & progressive overload', color: '#fb7185' },
  { key: 'DEX', label: 'Agility & Consistency', shortDesc: 'Streaks, daily habits & routine precision', color: '#38bdf8' },
  { key: 'INT', label: 'Intelligence', shortDesc: 'Study sessions, courses, notes & deep learning', color: '#a78bfa' },
  { key: 'VIT', label: 'Vitality', shortDesc: 'Nutrition, hydration, sleep & body composition check-ins', color: '#34d399' },
  { key: 'WLT', label: 'Wealth', shortDesc: 'Savings goals, bill discipline, budgets & portfolio growth', color: '#fbbf24' },
  { key: 'FOC', label: 'Focus', shortDesc: 'Priority tasks, Pomodoro sessions & goal milestones', color: '#818cf8' },
] as const

export interface RankInfo {
  tier: RpgRankTier
  title: string
  minLevel: number
  color: string
}

export const RANK_LADDER: ReadonlyArray<RankInfo> = EVOLUTION_RANKS.map(r => ({
  tier: r.tier,
  title: r.title,
  minLevel: r.minLevel,
  color: r.color,
}))

export function defaultXpConfig(): XpConfig {
  return {
    habitBaseXp: 25,
    taskBaseXp: 30,
    workoutBaseXp: 85,
    studyPer30MinXp: 25,
    goalMilestoneXp: 60,
    savingsDepositXp: 35,
    healthCheckinXp: 20,
    dailyXpCap: 950,
    negativeXpEnabled: true,
    missedHabitPenaltyXp: -15,
    failedQuestPenaltyXp: -20,
    brokenStreakPenaltyXp: -30,
    junkFoodPenaltyXp: -25,
    missedGoalPenaltyXp: -40,
  }
}

export function defaultAchievements(): AchievementItem[] {
  return [
    {
      id: 'ach_first_workout',
      code: 'FIRST_WORKOUT',
      title: 'Iron Awakening',
      description: 'Complete and sync your first OpenGym training session.',
      attribute: 'STR',
      xpReward: 50,
      unlockedAt: null,
    },
    {
      id: 'ach_gym_10',
      code: 'GYM_10_SESSIONS',
      title: 'Forged in Steel',
      description: 'Log 10 verified OpenGym workouts.',
      attribute: 'STR',
      xpReward: 120,
      unlockedAt: null,
    },
    {
      id: 'ach_streak_7',
      code: 'STREAK_7_DAYS',
      title: 'Unbroken Momentum',
      description: 'Reach a 7-day overall discipline streak.',
      attribute: 'DEX',
      xpReward: 90,
      unlockedAt: null,
    },
    {
      id: 'ach_scholar_300',
      code: 'STUDY_300_MIN',
      title: 'Deep Scholar',
      description: 'Accumulate 5 hours (300 minutes) of focused study.',
      attribute: 'INT',
      xpReward: 100,
      unlockedAt: null,
    },
    {
      id: 'ach_wealth_builder',
      code: 'FIRST_SAVINGS_OR_INVEST',
      title: 'Capital Architect',
      description: 'Fund a savings goal or record an investment holding.',
      attribute: 'WLT',
      xpReward: 80,
      unlockedAt: null,
    },
    {
      id: 'ach_vital_guardian',
      code: 'BODY_CHECKIN_3',
      title: 'Vital Guardian',
      description: 'Record 3 body measurement or weight progress check-ins.',
      attribute: 'VIT',
      xpReward: 70,
      unlockedAt: null,
    },
    {
      id: 'ach_focus_centurion',
      code: 'TASKS_10_DONE',
      title: 'Execution Protocol',
      description: 'Complete 10 priority tasks in AETHER.',
      attribute: 'FOC',
      xpReward: 100,
      unlockedAt: null,
    },
  ]
}

export function defaultRewards(): RewardItem[] {
  return [
    {
      id: 'rw_5kg_cheat_meal',
      title: 'Planned Junk-Food / Cheat Meal',
      description: 'After losing 5 kg from your approved starting weight, unlock one planned guilt-free treat meal.',
      category: 'food',
      unlockType: 'weight_delta',
      xpCost: 0,
      targetWeightDeltaKg: -5,
      approvedStartingWeightKg: null,
      targetSavingsMinor: null,
      targetStreakDays: null,
      achievementCode: null,
      enabled: true,
      guardrailNote: 'Enjoy a single mindful treat meal within sustainable nutrition — never starve or over-restrict afterward.',
      redemptions: [],
      createdAt: 0,
    },
    {
      id: 'rw_gaming_session',
      title: '2-Hour Uninterrupted Gaming / Movie Night',
      description: 'Redeem earned Life XP for a guilt-free evening of gaming or cinema.',
      category: 'gaming',
      unlockType: 'xp',
      xpCost: 250,
      targetWeightDeltaKg: null,
      approvedStartingWeightKg: null,
      targetSavingsMinor: null,
      targetStreakDays: null,
      achievementCode: null,
      enabled: true,
      guardrailNote: 'Keep sleep schedule intact for recovery.',
      redemptions: [],
      createdAt: 0,
    },
    {
      id: 'rw_gear_upgrade',
      title: 'Gym Apparel / Tech Accessory Upgrade',
      description: 'Unlock after hitting a 14-day discipline streak.',
      category: 'shopping',
      unlockType: 'streak',
      xpCost: 400,
      targetWeightDeltaKg: null,
      approvedStartingWeightKg: null,
      targetSavingsMinor: null,
      targetStreakDays: 14,
      achievementCode: null,
      enabled: true,
      guardrailNote: 'Ensure purchase fits within monthly discretionary budget.',
      redemptions: [],
      createdAt: 0,
    },
  ]
}

/**
 * Progressive XP threshold curve:
 * Level 1 starts at 0 XP. Needed for L -> L+1 = 150 + (L - 1) * 65 XP.
 */
export function xpForLevelStart(level: number): number {
  let total = 0
  for (let l = 1; l < level; l++) {
    total += 150 + (l - 1) * 65
  }
  return total
}

export interface LevelSummary {
  totalNetXp: number
  spentRewardXp: number
  availableXp: number
  level: number
  currentLevelXp: number
  nextLevelSpanXp: number
  levelProgressPct: number
  rank: RankInfo
  nextRank: RankInfo | null
  powerScore: number
}

export interface AttributeDetail {
  key: RpgAttributeKey
  label: string
  shortDesc: string
  color: string
  rawXp: number
  statValue: number
  progressToNextStatPct: number
  recentEvents: XpEvent[]
}

export interface RpgComputedSummary {
  levelInfo: LevelSummary
  attributes: Record<RpgAttributeKey, AttributeDetail>
  radarPoints: Array<{ key: RpgAttributeKey; label: string; value: number; normalized: number }>
  todayNetXp: number
  todayPositiveXp: number
  todayNegativeXp: number
}

export function getRankForLevel(level: number): { rank: RankInfo; nextRank: RankInfo | null } {
  const { rank, nextRank } = getRankForLevel100(level)
  return {
    rank: { tier: rank.tier, title: rank.title, minLevel: rank.minLevel, color: rank.color },
    nextRank: nextRank
      ? { tier: nextRank.tier, title: nextRank.title, minLevel: nextRank.minLevel, color: nextRank.color }
      : null,
  }
}

export function computeRpgSummary(
  db: AetherDatabaseState,
  lifeScore = 0,
  disciplineStreak = 0
): RpgComputedSummary {
  const ledger = db.rpg.xpLedger
  const totalNetXp = Math.max(0, ledger.reduce((sum, ev) => sum + ev.deltaXp, 0))
  const spentRewardXp = db.rpg.rewards.reduce(
    (sum, r) => sum + r.redemptions.reduce((s2, red) => s2 + Math.max(0, red.xpSpent), 0),
    0
  )
  const availableXp = Math.max(0, totalNetXp - spentRewardXp)

  let level = 1
  while (level < 100 && totalNetXp >= xpForLevelStart(level + 1)) {
    level++
  }
  const startXp = xpForLevelStart(level)
  const nextStartXp = level >= 100 ? startXp + (150 + 99 * 65) : xpForLevelStart(level + 1)
  const span = Math.max(1, nextStartXp - startXp)
  const currentLevelXp = level >= 100 ? span : Math.max(0, totalNetXp - startXp)
  const levelProgressPct = level >= 100 ? 100 : Math.min(100, Math.round((currentLevelXp * 100) / span))
  const { rank, nextRank } = getRankForLevel(level)

  const byAttrXp: Record<RpgAttributeKey, number> = {
    STR: 0,
    DEX: 0,
    INT: 0,
    VIT: 0,
    WLT: 0,
    FOC: 0,
  }
  const byAttrEvents: Record<RpgAttributeKey, XpEvent[]> = {
    STR: [],
    DEX: [],
    INT: [],
    VIT: [],
    WLT: [],
    FOC: [],
  }

  for (const ev of ledger) {
    byAttrXp[ev.attribute] = Math.max(0, byAttrXp[ev.attribute] + ev.deltaXp)
    if (byAttrEvents[ev.attribute].length < 8) {
      byAttrEvents[ev.attribute].push(ev)
    }
  }

  const attributes = {} as Record<RpgAttributeKey, AttributeDetail>
  let statSum = 0
  for (const meta of RPG_ATTRIBUTES) {
    const rawXp = byAttrXp[meta.key]
    // Base stat 10 + 1 stat point per 45 attribute XP (smooth RPG scaling)
    const statValue = 10 + Math.floor(rawXp / 45)
    const progressToNextStatPct = Math.round(((rawXp % 45) * 100) / 45)
    statSum += statValue
    attributes[meta.key] = {
      key: meta.key,
      label: meta.label,
      shortDesc: meta.shortDesc,
      color: meta.color,
      rawXp,
      statValue,
      progressToNextStatPct,
      recentEvents: byAttrEvents[meta.key],
    }
  }

  const maxStat = Math.max(25, ...Object.values(attributes).map(a => a.statValue))
  const radarPoints = RPG_ATTRIBUTES.map(m => {
    const val = attributes[m.key].statValue
    return {
      key: m.key,
      label: m.key,
      value: val,
      normalized: Math.min(1, Math.max(0.18, val / maxStat)),
    }
  })

  // Power Score blends Level, Attribute sum, Life Score, and Streak momentum
  const powerScore = Math.round(level * 45 + statSum * 6 + lifeScore * 2.5 + Math.min(30, disciplineStreak) * 8)

  const today = new Date()
  const todayIso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`
  let todayPositiveXp = 0
  let todayNegativeXp = 0
  for (const ev of ledger) {
    if (ev.date === todayIso) {
      if (ev.deltaXp >= 0) todayPositiveXp += ev.deltaXp
      else todayNegativeXp += ev.deltaXp
    }
  }

  return {
    levelInfo: {
      totalNetXp,
      spentRewardXp,
      availableXp,
      level,
      currentLevelXp,
      nextLevelSpanXp: span,
      levelProgressPct,
      rank,
      nextRank,
      powerScore,
    },
    attributes,
    radarPoints,
    todayNetXp: todayPositiveXp + todayNegativeXp,
    todayPositiveXp,
    todayNegativeXp,
  }
}

export function gymWorkoutKey(w: GymWorkoutSummary): string {
  if (w.id !== undefined && w.id !== null && String(w.id).trim() !== '') {
    return String(w.id)
  }
  return `${w.d}_${w.start ?? 0}_${Math.round(w.vol ?? 0)}`
}

/**
 * Appends an XP event strictly once per `dedupeKey`, enforcing daily positive XP caps
 * and excusing negative penalties on rest/illness days.
 */
export function recordXpEventInDraft(
  draft: AetherDatabaseState,
  params: {
    dedupeKey: string
    date: string
    deltaXp: number
    attribute: RpgAttributeKey
    sourceType: XpSourceType
    category: string
    reason: string
    bypassDailyCap?: boolean
  }
): boolean {
  if (params.deltaXp === 0) return false
  if (draft.rpg.xpLedger.some(e => e.dedupeKey === params.dedupeKey)) {
    return false
  }

  let effectiveDelta = Math.round(params.deltaXp)
  if (effectiveDelta < 0) {
    if (!draft.rpg.xpConfig.negativeXpEnabled) return false
    // Do not penalize automated missed items on excused rest/illness days
    if (params.sourceType !== 'self_reported' && draft.rpg.streakConfig.excusedDates.includes(params.date)) {
      return false
    }
  } else if (!params.bypassDailyCap) {
    const cap = Math.max(100, draft.rpg.xpConfig.dailyXpCap || 950)
    const earnedOnDate = draft.rpg.xpLedger
      .filter(
        e =>
          e.date === params.date &&
          e.deltaXp > 0 &&
          e.category !== 'achievement' &&
          e.category !== 'system_bonus'
      )
      .reduce((s, e) => s + e.deltaXp, 0)
    const remaining = Math.max(0, cap - earnedOnDate)
    if (remaining <= 0) return false
    effectiveDelta = Math.min(effectiveDelta, remaining)
  }

  draft.rpg.xpLedger.unshift({
    id: `xp_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    dedupeKey: params.dedupeKey,
    timestamp: Date.now(),
    date: params.date,
    deltaXp: effectiveDelta,
    attribute: params.attribute,
    sourceType: params.sourceType,
    category: params.category,
    reason: params.reason,
  })
  return true
}

function difficultyMultiplier(diff: QuestDifficulty): number {
  if (diff === 'epic') return 2.0
  if (diff === 'hard') return 1.5
  if (diff === 'medium') return 1.2
  return 1.0
}

/**
 * Reconciles all verified AETHER + OpenGym records into idempotent XP, Attributes,
 * Dynamic Daily/Weekly Quests, Cosmetics, and Achievements.
 * Returns `true` if `draft` mutated so callers avoid redundant state saves.
 */
export function reconcileRpgWithRealActivity(
  draft: AetherDatabaseState,
  gymWorkouts?: GymWorkoutSummary[],
  todayIso = getTodayIso(),
  scheduledGymRoutineName?: string | null
): boolean {
  let changed = false
  const cfg = draft.rpg.xpConfig
  const gymList = gymWorkouts ?? []

  // 1. OpenGym Workouts -> STR & VIT (Strictly deduplicated by workout key)
  if (gymWorkouts !== undefined) {
    for (const w of gymList) {
      const wKey = gymWorkoutKey(w)
      const volBonus = Math.min(45, Math.round((w.vol ?? 0) / 800))
      const durBonus = Math.min(25, Math.round((w.dur ?? 0) / 180))
      const xp = cfg.workoutBaseXp + volBonus + durBonus
      if (
        recordXpEventInDraft(draft, {
          dedupeKey: `gym_workout_${wKey}`,
          date: w.d || todayIso,
          deltaXp: xp,
          attribute: 'STR',
          sourceType: 'verified',
          category: 'workout',
          reason: `OpenGym Workout: ${w.name || 'Training Session'}`,
        })
      ) {
        changed = true
      }
      if (!draft.rpg.lastSyncedGymIds.includes(wKey)) {
        draft.rpg.lastSyncedGymIds.push(wKey)
        changed = true
      }
    }
  }

  // 2. Habits -> DEX / VIT / INT / STR depending on category + Missed Habit Negative XP
  for (const h of draft.habits) {
    if (h.archived) continue
    const attr: RpgAttributeKey =
      h.category === 'gym'
        ? 'STR'
        : h.category === 'study'
          ? 'INT'
          : h.category === 'nutrition'
            ? 'VIT'
            : 'DEX'
    for (const [date, status] of Object.entries(h.logs)) {
      if (status === 'done') {
        if (
          recordXpEventInDraft(draft, {
            dedupeKey: `habit_done_${h.id}_${date}`,
            date,
            deltaXp: cfg.habitBaseXp,
            attribute: attr,
            sourceType: 'verified',
            category: 'habit',
            reason: `Completed habit: ${h.title}`,
          })
        ) {
          changed = true
        }
      } else if (status === 'missed') {
        if (
          recordXpEventInDraft(draft, {
            dedupeKey: `habit_missed_${h.id}_${date}`,
            date,
            deltaXp: cfg.missedHabitPenaltyXp,
            attribute: attr,
            sourceType: 'auto',
            category: 'penalty',
            reason: `Missed habit: ${h.title}`,
          })
        ) {
          changed = true
        }
      }
    }
  }

  // 3. Completed Tasks -> FOC (scaled by priority)
  for (const t of draft.tasks) {
    if (!t.completed) continue
    const mult = t.priority === 'p1' ? 1.5 : t.priority === 'p2' ? 1.25 : t.priority === 'p3' ? 1.0 : 0.8
    const dt = t.completedAt ? new Date(t.completedAt) : null
    const date = dt
      ? `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
      : (t.dueDate ?? todayIso)
    if (
      recordXpEventInDraft(draft, {
        dedupeKey: `task_done_${t.id}`,
        date,
        deltaXp: Math.round(cfg.taskBaseXp * mult),
        attribute: 'FOC',
        sourceType: 'verified',
        category: 'task',
        reason: `Task completed (${t.priority.toUpperCase()}): ${t.title}`,
      })
    ) {
      changed = true
    }
  }

  // 4. Study Sessions -> INT
  for (const s of draft.studySessions) {
    const blocks = Math.max(0.5, s.durationMinutes / 30)
    const xp = Math.min(180, Math.round(blocks * cfg.studyPer30MinXp))
    if (
      recordXpEventInDraft(draft, {
        dedupeKey: `study_session_${s.id}`,
        date: s.date,
        deltaXp: xp,
        attribute: 'INT',
        sourceType: 'verified',
        category: 'learning',
        reason: `Studied ${s.durationMinutes}m: ${s.topic || 'Focused Study'}`,
      })
    ) {
      changed = true
    }
  }

  // 5. Goal Milestones & Completed Goals -> FOC / WLT / STR
  for (const g of draft.goals) {
    const attr: RpgAttributeKey =
      g.category === 'fitness'
        ? 'STR'
        : g.category === 'financial'
          ? 'WLT'
          : g.category === 'academic'
            ? 'INT'
            : 'FOC'
    for (const ms of g.milestones) {
      if (!ms.done) continue
      if (
        recordXpEventInDraft(draft, {
          dedupeKey: `goal_ms_${g.id}_${ms.id}`,
          date: todayIso,
          deltaXp: cfg.goalMilestoneXp,
          attribute: attr,
          sourceType: 'verified',
          category: 'goal',
          reason: `Milestone achieved: ${ms.title} (${g.title})`,
        })
      ) {
        changed = true
      }
    }
  }

  // 6. Financial Discipline: Transactions, Paid Bills, Investments & Savings Deposits -> WLT
  const txDates = new Set<string>()
  for (const tx of draft.transactions) {
    if (tx.date) txDates.add(tx.date)
  }
  for (const txDate of txDates) {
    if (
      recordXpEventInDraft(draft, {
        dedupeKey: `finance_ledger_day_${txDate}`,
        date: txDate,
        deltaXp: 18,
        attribute: 'WLT',
        sourceType: 'verified',
        category: 'finance',
        reason: `Logged daily financial ledger (${txDate})`,
      })
    ) {
      changed = true
    }
  }

  for (const bill of draft.wealth.bills) {
    if (bill.paid && bill.lastPaidDate) {
      if (
        recordXpEventInDraft(draft, {
          dedupeKey: `bill_paid_${bill.id}_${bill.lastPaidDate}`,
          date: bill.lastPaidDate,
          deltaXp: 25,
          attribute: 'WLT',
          sourceType: 'verified',
          category: 'finance',
          reason: `Settled bill: ${bill.title}`,
        })
      ) {
        changed = true
      }
    }
  }

  for (const inv of draft.wealth.investments) {
    const invDate = new Date(inv.updatedAt || Date.now()).toISOString().slice(0, 10)
    if (
      recordXpEventInDraft(draft, {
        dedupeKey: `investment_logged_${inv.id}`,
        date: invDate,
        deltaXp: 30,
        attribute: 'WLT',
        sourceType: 'verified',
        category: 'finance',
        reason: `Tracked investment position: ${inv.name}`,
      })
    ) {
      changed = true
    }
  }

  for (const sg of draft.savings) {
    for (const entry of sg.history) {
      if (entry.deltaMinor <= 0) continue
      if (
        recordXpEventInDraft(draft, {
          dedupeKey: `savings_dep_${sg.id}_${entry.id}`,
          date: entry.date,
          deltaXp: cfg.savingsDepositXp,
          attribute: 'WLT',
          sourceType: 'verified',
          category: 'finance',
          reason: `Saved toward ${sg.name}`,
        })
      ) {
        changed = true
      }
    }
  }

  // 7. Body Measurement, Weight Logs, Hydration, Reflections, Focus Sprints, Notes & Network
  for (const b of draft.bodyLogs) {
    if (
      recordXpEventInDraft(draft, {
        dedupeKey: `body_checkin_${b.date}`,
        date: b.date,
        deltaXp: cfg.healthCheckinXp,
        attribute: 'VIT',
        sourceType: 'verified',
        category: 'health',
        reason: `Body progress logged (${b.weightKg} kg)`,
      })
    ) {
      changed = true
    }
  }
  for (const wLog of draft.weightLogs) {
    if (
      recordXpEventInDraft(draft, {
        dedupeKey: `body_checkin_${wLog.date}`,
        date: wLog.date,
        deltaXp: cfg.healthCheckinXp,
        attribute: 'VIT',
        sourceType: 'verified',
        category: 'health',
        reason: `Weigh-in recorded (${wLog.weightKg} kg)`,
      })
    ) {
      changed = true
    }
  }

  // Hydration Milestones (1.0L & 2.0L+) -> VIT
  for (const [wDate, ml] of Object.entries(draft.waterLogs ?? {})) {
    if (ml >= 1000) {
      if (
        recordXpEventInDraft(draft, {
          dedupeKey: `hydration_1l_${wDate}`,
          date: wDate,
          deltaXp: 12,
          attribute: 'VIT',
          sourceType: 'verified',
          category: 'hydration',
          reason: `Reached 1.0L hydration (${(ml / 1000).toFixed(2)}L)`,
        })
      ) {
        changed = true
      }
    }
    if (ml >= 2000) {
      if (
        recordXpEventInDraft(draft, {
          dedupeKey: `hydration_2l_${wDate}`,
          date: wDate,
          deltaXp: 20,
          attribute: 'VIT',
          sourceType: 'verified',
          category: 'hydration',
          reason: `Hit 2.0L optimal hydration (${(ml / 1000).toFixed(2)}L)`,
        })
      ) {
        changed = true
      }
    }
  }

  // Daily Reflections (Journal) & Memories -> FOC / VIT
  for (const j of draft.journalEntries ?? []) {
    if (
      recordXpEventInDraft(draft, {
        dedupeKey: `journal_entry_${j.id}`,
        date: j.date || todayIso,
        deltaXp: 20,
        attribute: 'FOC',
        sourceType: 'verified',
        category: 'reflection',
        reason: `Logged reflection: ${j.title || 'Daily Entry'}`,
      })
    ) {
      changed = true
    }
  }
  for (const mem of draft.memories ?? []) {
    if (
      recordXpEventInDraft(draft, {
        dedupeKey: `memory_logged_${mem.id}`,
        date: mem.date || todayIso,
        deltaXp: 15,
        attribute: 'VIT',
        sourceType: 'verified',
        category: 'memory',
        reason: `Captured memory: ${mem.title}`,
      })
    ) {
      changed = true
    }
  }

  // Focus Sprint Timer Blocks (every 15m logged) & Unlinked Top-3 Focus Anchors -> FOC
  for (const [fDate, plan] of Object.entries(draft.dailyFocus ?? {})) {
    const sprintBlocks = Math.floor((plan.focusMinutesLogged || 0) / 15)
    for (let bIdx = 1; bIdx <= Math.min(8, sprintBlocks); bIdx++) {
      if (
        recordXpEventInDraft(draft, {
          dedupeKey: `focus_sprint_${fDate}_${bIdx}`,
          date: fDate,
          deltaXp: 20,
          attribute: 'FOC',
          sourceType: 'verified',
          category: 'focus',
          reason: `Completed ${bIdx * 15}m deep focus sprint`,
        })
      ) {
        changed = true
      }
    }
    for (const slot of plan.priorities ?? []) {
      if (slot.done && slot.text.trim().length > 0 && !slot.linkedTaskId) {
        if (
          recordXpEventInDraft(draft, {
            dedupeKey: `focus_anchor_${fDate}_${slot.id}`,
            date: fDate,
            deltaXp: 18,
            attribute: 'FOC',
            sourceType: 'verified',
            category: 'focus',
            reason: `Cleared daily anchor: ${slot.text.trim()}`,
          })
        ) {
          changed = true
        }
      }
    }
  }

  // Study Notes, Completed Learning Resources & Network Check-ins -> INT / DEX
  for (const note of draft.studyNotes ?? []) {
    const nDate = new Date(note.updatedAt || Date.now()).toISOString().slice(0, 10)
    if (
      recordXpEventInDraft(draft, {
        dedupeKey: `study_note_${note.id}`,
        date: nDate,
        deltaXp: 15,
        attribute: 'INT',
        sourceType: 'verified',
        category: 'learning',
        reason: `Synthesized study note: ${note.title}`,
      })
    ) {
      changed = true
    }
  }
  for (const res of draft.learningResources ?? []) {
    if (res.completed) {
      if (
        recordXpEventInDraft(draft, {
          dedupeKey: `learning_res_done_${res.id}`,
          date: todayIso,
          deltaXp: 20,
          attribute: 'INT',
          sourceType: 'verified',
          category: 'learning',
          reason: `Completed learning resource: ${res.title}`,
        })
      ) {
        changed = true
      }
    }
  }
  for (const c of draft.contacts ?? []) {
    for (const inter of c.interactions ?? []) {
      if (
        recordXpEventInDraft(draft, {
          dedupeKey: `network_checkin_${c.id}_${inter.id}`,
          date: inter.date || todayIso,
          deltaXp: 15,
          attribute: 'DEX',
          sourceType: 'verified',
          category: 'network',
          reason: `Connected with ${c.name}`,
        })
      ) {
        changed = true
      }
    }
  }

  // Group meals by date to award daily nutrition logging & macro adherence XP once per day
  const mealsByDate = new Map<string, { count: number; protein: number; kcal: number }>()
  for (const m of draft.mealLogs) {
    const cur = mealsByDate.get(m.date) ?? { count: 0, protein: 0, kcal: 0 }
    cur.count += 1
    cur.protein += m.proteinG
    cur.kcal += m.calories
    mealsByDate.set(m.date, cur)
  }
  for (const [mDate, agg] of mealsByDate.entries()) {
    if (agg.count >= 1) {
      if (
        recordXpEventInDraft(draft, {
          dedupeKey: `nutrition_log_${mDate}`,
          date: mDate,
          deltaXp: 15,
          attribute: 'VIT',
          sourceType: 'verified',
          category: 'nutrition',
          reason: `Logged daily nutrition (${Math.round(agg.kcal)} kcal)`,
        })
      ) {
        changed = true
      }
    }
    if (agg.count >= 2) {
      if (
        recordXpEventInDraft(draft, {
          dedupeKey: `nutrition_multi_${mDate}`,
          date: mDate,
          deltaXp: 12,
          attribute: 'VIT',
          sourceType: 'verified',
          category: 'nutrition',
          reason: `Consistent meal tracking (${agg.count} meals logged)`,
        })
      ) {
        changed = true
      }
    }
    if (draft.nutritionTargets.proteinG > 0 && agg.protein >= draft.nutritionTargets.proteinG * 0.9) {
      if (
        recordXpEventInDraft(draft, {
          dedupeKey: `nutrition_protein_hit_${mDate}`,
          date: mDate,
          deltaXp: 25,
          attribute: 'VIT',
          sourceType: 'verified',
          category: 'nutrition',
          reason: `Hit daily protein target (${Math.round(agg.protein)}g)`,
        })
      ) {
        changed = true
      }
    }
  }

  // 8. Dynamic Daily & Weekly Quest Generation & Sync (STRICTLY from real user items)
  const ensureQuest = (spec: Omit<QuestItem, 'id' | 'status' | 'createdDate'>) => {
    let existing = draft.rpg.quests.find(q => q.dedupeKey === spec.dedupeKey)
    if (!existing) {
      existing = {
        ...spec,
        id: `qst_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
        status: spec.currentValue >= spec.targetValue ? 'completed' : 'active',
        createdDate: todayIso,
      }
      draft.rpg.quests.unshift(existing)
      changed = true
    } else {
      if (existing.currentValue !== spec.currentValue || existing.targetValue !== spec.targetValue) {
        existing.currentValue = spec.currentValue
        existing.targetValue = spec.targetValue
        changed = true
      }
      if (existing.status === 'active' && existing.currentValue >= existing.targetValue) {
        existing.status = 'completed'
        changed = true
      }
    }

    // Auto-award quest completion XP once completed
    if (existing.status === 'completed') {
      const awarded = recordXpEventInDraft(draft, {
        dedupeKey: `quest_reward_${existing.dedupeKey}`,
        date: todayIso,
        deltaXp: existing.xpReward,
        attribute: existing.attribute,
        sourceType: 'verified',
        category: 'quest',
        reason: `Quest cleared: ${existing.title}`,
      })
      existing.status = 'claimed'
      if (awarded) changed = true
    }
  }

  // Automated Solo Leveling 5-Directive Daily Hunter Preparation System (Always Active Every Day!)
  const focusTodayPlan = draft.dailyFocus?.[todayIso]
  const didExecutionToday =
    draft.tasks.some(t => {
      if (!t.completed) return false
      if (t.completedAt) {
        const dt = new Date(t.completedAt)
        const dIso = `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`
        if (dIso === todayIso) return true
      }
      return t.dueDate === todayIso
    }) ||
    (focusTodayPlan?.focusMinutesLogged ?? 0) >= 15 ||
    (focusTodayPlan?.priorities ?? []).some(p => p.done && p.text.trim().length > 0)

  const didConditioningToday =
    gymList.some(w => w.d === todayIso) ||
    draft.habits.some(h => !h.archived && h.logs[todayIso] === 'done') ||
    draft.bodyLogs.some(b => b.date === todayIso) ||
    draft.weightLogs.some(w => w.date === todayIso)

  const didFuelToday =
    draft.mealLogs.some(m => m.date === todayIso) || (draft.waterLogs?.[todayIso] ?? 0) >= 1000

  const didFinanceToday =
    draft.transactions.some(tx => tx.date === todayIso) ||
    draft.wealth.bills.some(b => b.paid && b.lastPaidDate === todayIso) ||
    draft.savings.some(sg => sg.history.some(h => h.date === todayIso && h.deltaMinor > 0))

  const didReflectionOrStudyToday =
    (draft.journalEntries ?? []).some(j => j.date === todayIso) ||
    draft.studySessions.some(s => s.date === todayIso) ||
    (draft.memories ?? []).some(m => m.date === todayIso)

  const systemDailyDirectives: Array<Omit<QuestItem, 'id' | 'status' | 'createdDate'>> = [
    {
      dedupeKey: `sys_dq_exec_${todayIso}`,
      scope: 'daily',
      domain: 'task',
      title: '[SYSTEM] Execute Priority Objective',
      description: 'Complete 1 task, clear a Top-3 anchor, or finish a 15m+ Focus Sprint.',
      sourceRefId: 'system_exec',
      difficulty: 'medium',
      xpReward: 25,
      attribute: 'FOC',
      targetValue: 1,
      currentValue: didExecutionToday ? 1 : 0,
      dueDate: todayIso,
      streakContribution: true,
    },
    {
      dedupeKey: `sys_dq_cond_${todayIso}`,
      scope: 'daily',
      domain: 'fitness',
      title: '[SYSTEM] Physical Conditioning',
      description: 'Complete an OpenGym session, check off a daily habit ritual, or log a body weigh-in.',
      sourceRefId: 'system_cond',
      difficulty: 'medium',
      xpReward: 25,
      attribute: 'STR',
      targetValue: 1,
      currentValue: didConditioningToday ? 1 : 0,
      dueDate: todayIso,
      streakContribution: true,
    },
    {
      dedupeKey: `sys_dq_fuel_${todayIso}`,
      scope: 'daily',
      domain: 'nutrition',
      title: '[SYSTEM] Vital Ration & Hydration',
      description: 'Log at least 1 meal or reach 1.0L+ of daily water intake.',
      sourceRefId: 'system_fuel',
      difficulty: 'easy',
      xpReward: 20,
      attribute: 'VIT',
      targetValue: 1,
      currentValue: didFuelToday ? 1 : 0,
      dueDate: todayIso,
      streakContribution: true,
    },
    {
      dedupeKey: `sys_dq_wealth_${todayIso}`,
      scope: 'daily',
      domain: 'finance',
      title: '[SYSTEM] Sovereign Capital Log',
      description: 'Record today’s spending/income, settle a bill, or fund a savings reserve.',
      sourceRefId: 'system_wealth',
      difficulty: 'easy',
      xpReward: 20,
      attribute: 'WLT',
      targetValue: 1,
      currentValue: didFinanceToday ? 1 : 0,
      dueDate: todayIso,
      streakContribution: true,
    },
    {
      dedupeKey: `sys_dq_mind_${todayIso}`,
      scope: 'daily',
      domain: 'learning',
      title: '[SYSTEM] Shadow Reflection & Study',
      description: 'Write a daily reflection, capture a memory, or log a study session.',
      sourceRefId: 'system_mind',
      difficulty: 'easy',
      xpReward: 20,
      attribute: 'INT',
      targetValue: 1,
      currentValue: didReflectionOrStudyToday ? 1 : 0,
      dueDate: todayIso,
      streakContribution: true,
    },
  ]

  for (const sysQ of systemDailyDirectives) {
    ensureQuest(sysQ)
  }

  // Automatic Solo Leveling Daily Preparation Clear Bonus Chest (4+ of 5 Directives Cleared!)
  const clearedSysCount = systemDailyDirectives.filter(d => d.currentValue >= d.targetValue).length
  if (clearedSysCount >= 4) {
    if (
      recordXpEventInDraft(draft, {
        dedupeKey: `sys_daily_clear_bonus_${todayIso}`,
        date: todayIso,
        deltaXp: 75,
        attribute: 'DEX',
        sourceType: 'verified',
        category: 'system_bonus',
        reason: `Daily Hunter Preparation Cleared (${clearedSysCount}/5 Directives) — Bonus Reward Granted!`,
        bypassDailyCap: true,
      })
    ) {
      changed = true
    }
  }

  // Daily Habit Quests (from scheduled habits today)
  const scheduledHabits = draft.habits.filter(h => !h.archived && isHabitScheduledOn(h, todayIso))
  for (const h of scheduledHabits.slice(0, 4)) {
    const done = h.logs[todayIso] === 'done' ? 1 : 0
    ensureQuest({
      dedupeKey: `dq_habit_${h.id}_${todayIso}`,
      scope: 'daily',
      domain: 'habit',
      title: h.title,
      description: h.description || `Complete scheduled ${h.category} habit today.`,
      sourceRefId: h.id,
      difficulty: 'easy',
      xpReward: Math.round(20 * difficultyMultiplier('easy')),
      attribute: h.category === 'gym' ? 'STR' : h.category === 'study' ? 'INT' : 'DEX',
      targetValue: 1,
      currentValue: done,
      dueDate: todayIso,
      streakContribution: true,
    })
  }

  // Daily Priority Task Quests (tasks due today or top uncompleted p1/p2 tasks)
  const priorityTasks = draft.tasks
    .filter(t => t.dueDate === todayIso || (!t.completed && (t.priority === 'p1' || t.priority === 'p2')))
    .slice(0, 3)
  for (const t of priorityTasks) {
    const diff: QuestDifficulty = t.priority === 'p1' ? 'hard' : t.priority === 'p2' ? 'medium' : 'easy'
    ensureQuest({
      dedupeKey: `dq_task_${t.id}_${todayIso}`,
      scope: 'daily',
      domain: 'task',
      title: t.title,
      description: `Execute ${t.priority.toUpperCase()} mission${t.category ? ` (${t.category})` : ''}.`,
      sourceRefId: t.id,
      difficulty: diff,
      xpReward: Math.round(25 * difficultyMultiplier(diff)),
      attribute: 'FOC',
      targetValue: 1,
      currentValue: t.completed ? 1 : 0,
      dueDate: todayIso,
      streakContribution: true,
    })
  }

  // Weekly Workout Quest (Mon-Sun week)
  const dObj = new Date(todayIso + 'T12:00:00')
  const offsetToMon = (dObj.getDay() + 6) % 7
  const monIso = isoDateOffset(todayIso, -offsetToMon)
  const sunIso = isoDateOffset(monIso, 6)

  if (gymWorkouts !== undefined) {
    const trainedToday = gymList.some(w => w.d === todayIso) ? 1 : 0
    if (scheduledGymRoutineName || trainedToday > 0) {
      ensureQuest({
        dedupeKey: `dq_gym_${todayIso}`,
        scope: 'daily',
        domain: 'fitness',
        title: scheduledGymRoutineName ? `Train: ${scheduledGymRoutineName}` : 'Complete OpenGym Session',
        description: 'Finish and log your scheduled strength/cardio workout in AETHER Gym.',
        sourceRefId: 'opengym',
        difficulty: 'hard',
        xpReward: 55,
        attribute: 'STR',
        targetValue: 1,
        currentValue: trainedToday,
        dueDate: todayIso,
        streakContribution: true,
      })
    }

    const wkTarget = Math.max(1, draft.character.workoutFreqTarget || 4)
    const wkDone = gymList.filter(w => w.d >= monIso && w.d <= sunIso).length
    ensureQuest({
      dedupeKey: `wq_gym_${monIso}`,
      scope: 'weekly',
      domain: 'fitness',
      title: `Weekly Training Split (${wkTarget} Sessions)`,
      description: `Complete ${wkTarget} OpenGym workouts between ${monIso} and ${sunIso}.`,
      sourceRefId: 'opengym_weekly',
      difficulty: 'epic',
      xpReward: 110,
      attribute: 'STR',
      targetValue: wkTarget,
      currentValue: Math.min(wkTarget, wkDone),
      dueDate: sunIso,
      streakContribution: true,
    })
  }

  // Learning Quest (when user has configured study subjects or logged study today)
  if (draft.subjects.length > 0 || draft.studySessions.some(s => s.date === todayIso)) {
    const targetMin = Math.max(15, draft.studyDailyGoalMin || 60)
    const studiedToday = draft.studySessions
      .filter(s => s.date === todayIso)
      .reduce((acc, s) => acc + s.durationMinutes, 0)
    ensureQuest({
      dedupeKey: `dq_study_${todayIso}`,
      scope: 'daily',
      domain: 'learning',
      title: `Deep Study (${targetMin} min)`,
      description: `Log ${targetMin} minutes of study across your active subjects.`,
      sourceRefId: 'learning_daily',
      difficulty: 'medium',
      xpReward: 35,
      attribute: 'INT',
      targetValue: targetMin,
      currentValue: Math.min(targetMin, studiedToday),
      dueDate: todayIso,
      streakContribution: true,
    })
  }

  // Active Savings Goal Weekly Quest (if user has an active unfulfilled savings goal)
  const activeSavings = draft.savings.find(s => s.currentMinor < s.targetMinor)
  if (activeSavings) {
    const contributedThisWeek = activeSavings.history.some(
      h => h.date >= monIso && h.date <= sunIso && h.deltaMinor > 0
    )
    ensureQuest({
      dedupeKey: `wq_savings_${activeSavings.id}_${monIso}`,
      scope: 'weekly',
      domain: 'finance',
      title: `Fund Savings: ${activeSavings.name}`,
      description: `Make a contribution toward ${activeSavings.name} this week.`,
      sourceRefId: activeSavings.id,
      difficulty: 'medium',
      xpReward: 45,
      attribute: 'WLT',
      targetValue: 1,
      currentValue: contributedThisWeek ? 1 : 0,
      dueDate: sunIso,
      streakContribution: true,
    })
  }

  // Active & recently completed Personal Goals -> MAIN QUEST
  for (const g of draft.goals) {
    const hasExistingQuest = draft.rpg.quests.some(q => q.dedupeKey === `mq_goal_${g.id}` && q.status === 'active')
    if (g.status === 'active' || hasExistingQuest) {
      const prog = computeGoalProgress(g, draft.tasks)
      ensureQuest({
        dedupeKey: `mq_goal_${g.id}`,
        scope: 'main',
        domain: 'goal',
        title: `Main Quest: ${g.title}`,
        description: g.description || 'Complete linked milestones and tasks toward this primary life objective.',
        sourceRefId: g.id,
        difficulty: 'epic',
        xpReward: 120,
        attribute: 'FOC',
        targetValue: 100,
        currentValue: prog,
        dueDate: g.deadline || sunIso,
        streakContribution: false,
      })
      if (g.status === 'active') break
    }
  }

  // Daily Nutrition Fuel Quest (when user logs nutrition or has meals today)
  if (draft.mealLogs.length > 0 && draft.nutritionTargets.proteinG > 0) {
    const todayProt = Math.round(
      draft.mealLogs.filter(m => m.date === todayIso).reduce((s, m) => s + m.proteinG, 0)
    )
    ensureQuest({
      dedupeKey: `dq_protein_${todayIso}`,
      scope: 'daily',
      domain: 'nutrition',
      title: `Hit Protein Target (${draft.nutritionTargets.proteinG}g)`,
      description: 'Fuel muscle recovery and vitality by meeting your daily protein target.',
      sourceRefId: 'nutrition_daily',
      difficulty: 'medium',
      xpReward: 30,
      attribute: 'VIT',
      targetValue: draft.nutritionTargets.proteinG,
      currentValue: Math.min(draft.nutritionTargets.proteinG, todayProt),
      dueDate: todayIso,
      streakContribution: true,
    })
  }

  // Learning Resource / Course -> SIDE QUEST (update any active side quest + spawn next pending resource)
  let spawnedPendingRes = false
  for (const res of draft.learningResources ?? []) {
    const hasActiveSideQuest = draft.rpg.quests.some(
      q => q.dedupeKey === `sq_res_${res.id}` && q.status === 'active'
    )
    if (hasActiveSideQuest || (!res.completed && !spawnedPendingRes)) {
      if (!res.completed) spawnedPendingRes = true
      ensureQuest({
        dedupeKey: `sq_res_${res.id}`,
        scope: 'side',
        domain: 'learning',
        title: `Study Resource: ${res.title}`,
        description: `Complete ${res.kind.replace('_', ' ')} in Learning.`,
        sourceRefId: res.id,
        difficulty: 'easy',
        xpReward: 25,
        attribute: 'INT',
        targetValue: 1,
        currentValue: res.completed ? 1 : 0,
        dueDate: sunIso,
        streakContribution: false,
      })
    }
  }

  // Savings -> MILESTONE QUEST (update any active savings milestone quest + active savings goal)
  for (const sg of draft.savings) {
    const hasActiveMilestone = draft.rpg.quests.some(
      q => q.dedupeKey === `msq_sav_${sg.id}` && q.status === 'active'
    )
    if (hasActiveMilestone || sg.id === activeSavings?.id) {
      const pctSaved =
        sg.targetMinor > 0
          ? Math.min(100, Math.round((sg.currentMinor * 100) / sg.targetMinor))
          : 0
      ensureQuest({
        dedupeKey: `msq_sav_${sg.id}`,
        scope: 'milestone',
        domain: 'finance',
        title: `Wealth Milestone: 100% ${sg.name}`,
        description: 'Reach full target capital for this savings reserve.',
        sourceRefId: sg.id,
        difficulty: 'epic',
        xpReward: 150,
        attribute: 'WLT',
        targetValue: 100,
        currentValue: pctSaved,
        dueDate: sg.deadline || sunIso,
        streakContribution: false,
      })
    }
  }

  // Expire past uncompleted daily quests -> 'missed' (and apply guarded penalty if not excused)
  for (const q of draft.rpg.quests) {
    if (q.status === 'active' && q.dueDate < todayIso) {
      q.status = 'missed'
      changed = true
      if (!draft.rpg.streakConfig.excusedDates.includes(q.dueDate)) {
        if (
          recordXpEventInDraft(draft, {
            dedupeKey: `quest_missed_${q.dedupeKey}`,
            date: q.dueDate,
            deltaXp: cfg.failedQuestPenaltyXp,
            attribute: q.attribute,
            sourceType: 'auto',
            category: 'penalty',
            reason: `Missed daily quest: ${q.title}`,
          })
        ) {
          changed = true
        }
      }
    }
  }

  // 9. Achievements & Cosmetic Unlocks
  const streaks = computeAllStreaks(draft, gymList, todayIso)
  const totalStudyMin = draft.studySessions.reduce((s, x) => s + x.durationMinutes, 0)
  const doneTasksCount = draft.tasks.filter(t => t.completed).length
  const hasWealthAction =
    draft.savings.some(s => s.currentMinor > 0) || draft.wealth.investments.length > 0
  const knownGymCount = Math.max(gymList.length, draft.rpg.lastSyncedGymIds.length)

  const unlockChecks: Record<string, boolean> = {
    FIRST_WORKOUT: knownGymCount >= 1,
    GYM_10_SESSIONS: knownGymCount >= 10,
    STREAK_7_DAYS: streaks.overallDiscipline.best >= 7 || streaks.overallDiscipline.current >= 7,
    STUDY_300_MIN: totalStudyMin >= 300,
    FIRST_SAVINGS_OR_INVEST: hasWealthAction,
    BODY_CHECKIN_3: draft.bodyLogs.length + draft.weightLogs.length >= 3,
    TASKS_10_DONE: doneTasksCount >= 10,
  }

  for (const ach of draft.rpg.achievements) {
    if (!ach.unlockedAt && unlockChecks[ach.code]) {
      ach.unlockedAt = todayIso
      changed = true
      recordXpEventInDraft(draft, {
        dedupeKey: `ach_${ach.code}`,
        date: todayIso,
        deltaXp: ach.xpReward,
        attribute: ach.attribute,
        sourceType: 'verified',
        category: 'achievement',
        reason: `Achievement Unlocked: ${ach.title}`,
        bypassDailyCap: true,
      })
    }
  }

  // Unlock cosmetics by level
  const summary = computeRpgSummary(draft, 0, streaks.overallDiscipline.current)
  const lvl = summary.levelInfo.level
  const cosmeticUnlocks: Array<[number, string]> = [
    [1, 'athletic'],
    [1, 'streetwear'],
    [3, 'wrist_wraps'],
    [5, 'headband'],
    [6, 'tactical'],
    [10, 'visor'],
    [15, 'cape'],
    [20, 'monarch_armor'],
  ]
  for (const [reqLvl, item] of cosmeticUnlocks) {
    if (lvl >= reqLvl && !draft.character.unlockedCosmetics.includes(item)) {
      draft.character.unlockedCosmetics.push(item)
      changed = true
    }
  }

  // Daily Attribute Snapshot (1 per day)
  const existingSnap = draft.rpg.attributeHistory.find(s => s.date === todayIso)
  const nextSnap = {
    date: todayIso,
    STR: summary.attributes.STR.statValue,
    DEX: summary.attributes.DEX.statValue,
    INT: summary.attributes.INT.statValue,
    VIT: summary.attributes.VIT.statValue,
    WLT: summary.attributes.WLT.statValue,
    FOC: summary.attributes.FOC.statValue,
    level: lvl,
    totalXp: summary.levelInfo.totalNetXp,
  }
  if (!existingSnap) {
    draft.rpg.attributeHistory.push(nextSnap)
    if (draft.rpg.attributeHistory.length > 90) {
      draft.rpg.attributeHistory = draft.rpg.attributeHistory.slice(-90)
    }
    changed = true
  } else if (existingSnap.totalXp !== nextSnap.totalXp) {
    Object.assign(existingSnap, nextSnap)
    changed = true
  }

  return changed
}

export interface RewardEvaluation {
  unlocked: boolean
  canRedeemNow: boolean
  progressPct: number
  statusLabel: string
  missingDetail: string
}

export function evaluateRewardUnlock(
  reward: RewardItem,
  db: AetherDatabaseState,
  availableXp: number,
  currentDisciplineStreak: number
): RewardEvaluation {
  if (!reward.enabled) {
    return {
      unlocked: false,
      canRedeemNow: false,
      progressPct: 0,
      statusLabel: 'Disabled',
      missingDetail: 'Enable this reward in settings/store to track it.',
    }
  }

  const latestWeight =
    db.bodyLogs.length > 0
      ? [...db.bodyLogs].sort((a, b) => b.date.localeCompare(a.date))[0]!.weightKg
      : db.weightLogs.length > 0
        ? db.weightLogs[db.weightLogs.length - 1]!.weightKg
        : db.character.weightKg

  if (reward.unlockType === 'weight_delta') {
    const startW = reward.approvedStartingWeightKg ?? db.character.startingWeightKg
    const deltaTarget = reward.targetWeightDeltaKg ?? -5
    if (!startW || startW <= 0) {
      return {
        unlocked: false,
        canRedeemNow: false,
        progressPct: 0,
        statusLabel: 'Needs Baseline Weight',
        missingDetail: 'Approve your starting weight in Character / Body Progress first.',
      }
    }
    const actualDelta = Math.round((latestWeight - startW) * 100) / 100
    const reached =
      deltaTarget < 0 ? actualDelta <= deltaTarget + 0.001 : actualDelta >= deltaTarget - 0.001
    const rawPct =
      deltaTarget < 0
        ? Math.max(0, Math.min(100, Math.round((Math.max(0, startW - latestWeight) / Math.abs(deltaTarget)) * 100)))
        : Math.max(0, Math.min(100, Math.round((Math.max(0, latestWeight - startW) / Math.abs(deltaTarget)) * 100)))
    const xpOk = availableXp >= reward.xpCost
    return {
      unlocked: reached,
      canRedeemNow: reached && xpOk,
      progressPct: rawPct,
      statusLabel: reached ? 'Milestone Unlocked' : `${rawPct}% (${actualDelta > 0 ? '+' : ''}${actualDelta} kg / ${deltaTarget} kg)`,
      missingDetail: reached
        ? xpOk
          ? 'Ready to redeem'
          : `Requires ${reward.xpCost} available XP`
        : `Current: ${latestWeight} kg from ${startW} kg baseline (Target: ${Math.round((startW + deltaTarget) * 10) / 10} kg)`,
    }
  }

  if (reward.unlockType === 'savings_milestone') {
    const totalSaved = db.savings.reduce((s, g) => s + g.currentMinor, 0)
    const target = Math.max(1, reward.targetSavingsMinor ?? 100000)
    const pct = Math.min(100, Math.round((totalSaved * 100) / target))
    const reached = totalSaved >= target
    const xpOk = availableXp >= reward.xpCost
    return {
      unlocked: reached,
      canRedeemNow: reached && xpOk,
      progressPct: pct,
      statusLabel: reached ? 'Savings Milestone Met' : `${pct}% saved`,
      missingDetail: reached ? 'Ready to redeem' : 'Continue funding your savings goals.',
    }
  }

  if (reward.unlockType === 'streak') {
    const targetDays = Math.max(1, reward.targetStreakDays ?? 7)
    const pct = Math.min(100, Math.round((currentDisciplineStreak * 100) / targetDays))
    const reached = currentDisciplineStreak >= targetDays
    const xpOk = availableXp >= reward.xpCost
    return {
      unlocked: reached,
      canRedeemNow: reached && xpOk,
      progressPct: pct,
      statusLabel: reached ? `${targetDays}d Streak Met` : `${currentDisciplineStreak}/${targetDays}d streak`,
      missingDetail: reached
        ? xpOk
          ? 'Ready to redeem'
          : `Need ${reward.xpCost - availableXp} more XP`
        : `Maintain discipline streak for ${targetDays - currentDisciplineStreak} more days.`,
    }
  }

  if (reward.unlockType === 'achievement') {
    const ach = db.rpg.achievements.find(a => a.code === reward.achievementCode)
    const reached = Boolean(ach?.unlockedAt)
    const xpOk = availableXp >= reward.xpCost
    return {
      unlocked: reached,
      canRedeemNow: reached && xpOk,
      progressPct: reached ? 100 : 0,
      statusLabel: reached ? 'Achievement Unlocked' : 'Locked Achievement',
      missingDetail: reached ? 'Ready to redeem' : `Unlock "${ach?.title ?? reward.achievementCode}" first.`,
    }
  }

  // Default: XP unlock
  const cost = Math.max(1, reward.xpCost || 100)
  const pct = Math.min(100, Math.round((availableXp * 100) / cost))
  const ok = availableXp >= cost
  return {
    unlocked: ok,
    canRedeemNow: ok,
    progressPct: pct,
    statusLabel: ok ? 'XP Ready' : `${availableXp}/${cost} XP`,
    missingDetail: ok ? 'Ready to redeem' : `Earn ${cost - availableXp} more XP.`,
  }
}

export function sanitizeSafeWeightDeltaKg(deltaKg: number, startingWeightKg: number): { safeDeltaKg: number; warning: string | null } {
  // Guardrail: prevent unsafe extreme weight-loss targets (>20% body weight in one single milestone or below 42 kg)
  const maxSafeLoss = -Math.max(2, Math.round(startingWeightKg * 0.2 * 10) / 10)
  const minFloorDelta = Math.min(0, 44 - startingWeightKg)
  let safe = deltaKg
  let warning: string | null = null
  if (deltaKg < maxSafeLoss) {
    safe = maxSafeLoss
    warning = 'Capped single milestone at 20% of baseline weight for sustainable, healthy progression.'
  }
  if (startingWeightKg + safe < 44 && deltaKg < 0) {
    safe = minFloorDelta
    warning = 'Adjusted target to prevent incentivizing unsafe underweight restriction.'
  }
  return { safeDeltaKg: safe, warning }
}

export interface CommanderSkillNode {
  id: string
  name: string
  attribute: RpgAttributeKey
  tier: number
  progressPct: number
  description: string
  unlocked: boolean
}

export interface CommanderPerkNode {
  id: string
  name: string
  requirement: string
  effect: string
  active: boolean
}

export function deriveCommanderSkillsAndPerks(
  summary: RpgComputedSummary,
  disciplineStreak: number
): { skills: CommanderSkillNode[]; perks: CommanderPerkNode[]; silverRankDivision: string } {
  const attrs = summary.attributes
  const skills: CommanderSkillNode[] = [
    {
      id: 'sk_iron',
      name: 'Kinetic Overload',
      attribute: 'STR',
      tier: Math.max(1, Math.floor((attrs.STR.statValue - 10) / 3) + 1),
      progressPct: attrs.STR.progressToNextStatPct,
      description: 'Physical force & progressive resistance mastery driven by OpenGym volume.',
      unlocked: attrs.STR.statValue >= 11,
    },
    {
      id: 'sk_cadence',
      name: 'Atomic Cadence',
      attribute: 'DEX',
      tier: Math.max(1, Math.floor((attrs.DEX.statValue - 10) / 3) + 1),
      progressPct: attrs.DEX.progressToNextStatPct,
      description: 'Daily habit execution precision and unbroken routine consistency.',
      unlocked: attrs.DEX.statValue >= 11,
    },
    {
      id: 'sk_synthesis',
      name: 'Cognitive Synthesis',
      attribute: 'INT',
      tier: Math.max(1, Math.floor((attrs.INT.statValue - 10) / 3) + 1),
      progressPct: attrs.INT.progressToNextStatPct,
      description: 'Deep study retention, technical mastery, and structured problem solving.',
      unlocked: attrs.INT.statValue >= 11,
    },
    {
      id: 'sk_homeostasis',
      name: 'Metabolic Recovery',
      attribute: 'VIT',
      tier: Math.max(1, Math.floor((attrs.VIT.statValue - 10) / 3) + 1),
      progressPct: attrs.VIT.progressToNextStatPct,
      description: 'Macro adherence, hydration balance, sleep quality, and cellular recovery.',
      unlocked: attrs.VIT.statValue >= 11,
    },
    {
      id: 'sk_treasury',
      name: 'Sovereign Capital',
      attribute: 'WLT',
      tier: Math.max(1, Math.floor((attrs.WLT.statValue - 10) / 3) + 1),
      progressPct: attrs.WLT.progressToNextStatPct,
      description: 'On-time bill settlement, savings velocity, and disciplined capital allocation.',
      unlocked: attrs.WLT.statValue >= 11,
    },
    {
      id: 'sk_deepwork',
      name: 'Monarch Focus',
      attribute: 'FOC',
      tier: Math.max(1, Math.floor((attrs.FOC.statValue - 10) / 3) + 1),
      progressPct: attrs.FOC.progressToNextStatPct,
      description: 'High-priority task completion and distraction-free execution sprints.',
      unlocked: attrs.FOC.statValue >= 11,
    },
  ]

  const lvl = summary.levelInfo.level
  const perks: CommanderPerkNode[] = [
    {
      id: 'pk_momentum',
      name: 'Silver Momentum Shield',
      requirement: '3+ Day Discipline Streak',
      effect: 'Protects routine flow with active streak-freeze eligibility.',
      active: disciplineStreak >= 3,
    },
    {
      id: 'pk_tactical',
      name: 'Vanguard Tactical Clearance',
      requirement: 'Reach Level 6',
      effect: 'Unlocks Vanguard Tactical Vest & advanced battle stance.',
      active: lvl >= 6,
    },
    {
      id: 'pk_visor',
      name: 'Orbital Telemetry Visor',
      requirement: 'Reach Level 10',
      effect: 'Unlocks Cybernetic HUD Visor cosmetic in 3D Studio.',
      active: lvl >= 10,
    },
    {
      id: 'pk_monarch',
      name: 'Celestial Monarch Regalia',
      requirement: 'Reach Level 20',
      effect: 'Unlocks Obsidian-Silver Monarch Armor & maximum aura density.',
      active: lvl >= 20,
    },
  ]

  return {
    skills,
    perks,
    silverRankDivision: `${summary.levelInfo.rank.tier}-Rank`,
  }
}

export interface ShadowSoldierBuff {
  id: string
  name: string
  role: string
  attribute: RpgAttributeKey
  requiredStat: number
  currentStat: number
  extracted: boolean
  buffText: string
}

export interface DungeonGateCard {
  id: string
  gateRank: 'S-RANK' | 'A-RANK' | 'B-RANK' | 'C-RANK' | 'E-RANK'
  title: string
  domainLabel: string
  bossHpRemainingPct: number
  clearedPct: number
  cleared: boolean
  rewardText: string
  route: string
}

export interface HunterSystemOverview {
  hunterTitle: string
  directives: Array<{
    key: 'exec' | 'cond' | 'fuel' | 'wealth' | 'mind'
    code: string
    title: string
    subtitle: string
    attribute: RpgAttributeKey
    xpReward: number
    done: boolean
  }>
  clearedCount: number
  bonusClaimed: boolean
  shadows: ShadowSoldierBuff[]
  extractedShadowCount: number
  gates: DungeonGateCard[]
}

/**
 * Solo Leveling "THE SYSTEM" Home Ground intelligence:
 * Derives active Hunter Title, 5 Automated Daily Directives, Shadow Army Extraction, and Dungeon Gates
 * 100% automatically from real stored user data.
 */
export function computeHunterSystemStatus(
  db: AetherDatabaseState,
  rpg: RpgComputedSummary,
  gymWorkouts: GymWorkoutSummary[],
  todayIso = getTodayIso()
): HunterSystemOverview {
  const lvl = rpg.levelInfo.level
  const unlockedAchCount = db.rpg.achievements.filter(a => Boolean(a.unlockedAt)).length
  const hunterTitle =
    lvl >= 40
      ? 'Monarch of Shadows'
      : lvl >= 25
        ? 'National-Level Sovereign'
        : lvl >= 15
          ? 'S-Rank Gate Breaker'
          : lvl >= 8
            ? 'Shadow Extractor'
            : unlockedAchCount >= 2
              ? 'Iron-Willed Challenger'
              : lvl >= 2
                ? 'Awakened Hunter'
                : 'E-Rank Awakened Player'

  const getSysDone = (prefix: string) =>
    db.rpg.quests.some(
      q => q.dedupeKey === `${prefix}_${todayIso}` && (q.currentValue >= q.targetValue || q.status === 'claimed' || q.status === 'completed')
    )

  const directives: HunterSystemOverview['directives'] = [
    {
      key: 'exec',
      code: 'DIR-01',
      title: 'Execute Priority Objective',
      subtitle: 'Complete 1 task, clear a Top-3 anchor, or log 15m+ Focus Sprint',
      attribute: 'FOC',
      xpReward: 25,
      done: getSysDone('sys_dq_exec'),
    },
    {
      key: 'cond',
      code: 'DIR-02',
      title: 'Physical Conditioning',
      subtitle: 'Finish 1 OpenGym workout, daily habit ritual, or body weigh-in',
      attribute: 'STR',
      xpReward: 25,
      done: getSysDone('sys_dq_cond'),
    },
    {
      key: 'fuel',
      code: 'DIR-03',
      title: 'Vital Ration & Hydration',
      subtitle: 'Log 1 meal or reach 1.0L+ daily hydration',
      attribute: 'VIT',
      xpReward: 20,
      done: getSysDone('sys_dq_fuel'),
    },
    {
      key: 'wealth',
      code: 'DIR-04',
      title: 'Sovereign Capital Log',
      subtitle: 'Log spending/income, pay a bill, or add to savings',
      attribute: 'WLT',
      xpReward: 20,
      done: getSysDone('sys_dq_wealth'),
    },
    {
      key: 'mind',
      code: 'DIR-05',
      title: 'Shadow Reflection & Study',
      subtitle: 'Write a daily reflection, capture a memory, or log a study session',
      attribute: 'INT',
      xpReward: 20,
      done: getSysDone('sys_dq_mind'),
    },
  ]

  const clearedCount = directives.filter(d => d.done).length
  const bonusClaimed = db.rpg.xpLedger.some(e => e.dedupeKey === `sys_daily_clear_bonus_${todayIso}`)

  const attrs = rpg.attributes
  const shadows: ShadowSoldierBuff[] = [
    {
      id: 'sh_igris',
      name: 'Igris · Blood-Red Commander',
      role: 'Vanguard Blade',
      attribute: 'STR',
      requiredStat: 11,
      currentStat: attrs.STR.statValue,
      extracted: attrs.STR.statValue >= 11,
      buffText: 'Awakens from OpenGym workouts & strength habits',
    },
    {
      id: 'sh_kaisel',
      name: 'Kaisel · Sky Wyvern',
      role: 'Momentum Rider',
      attribute: 'DEX',
      requiredStat: 11,
      currentStat: attrs.DEX.statValue,
      extracted: attrs.DEX.statValue >= 11,
      buffText: 'Awakens from daily habit rituals & streak bonuses',
    },
    {
      id: 'sh_tusk',
      name: 'Tusk · High Orc Archmage',
      role: 'Arcane Tactician',
      attribute: 'INT',
      requiredStat: 11,
      currentStat: attrs.INT.statValue,
      extracted: attrs.INT.statValue >= 11,
      buffText: 'Awakens from study sessions, courses & reflections',
    },
    {
      id: 'sh_iron',
      name: 'Iron · Heavy Shield Knight',
      role: 'Fortress Bastion',
      attribute: 'VIT',
      requiredStat: 11,
      currentStat: attrs.VIT.statValue,
      extracted: attrs.VIT.statValue >= 11,
      buffText: 'Awakens from meals, protein hits, water & weigh-ins',
    },
    {
      id: 'sh_jima',
      name: 'Jima · Treasury Naga',
      role: 'Vault Warden',
      attribute: 'WLT',
      requiredStat: 11,
      currentStat: attrs.WLT.statValue,
      extracted: attrs.WLT.statValue >= 11,
      buffText: 'Awakens from expense logs, paid bills & savings',
    },
    {
      id: 'sh_beru',
      name: 'Beru · Marshal of Execution',
      role: 'Supreme Focus',
      attribute: 'FOC',
      requiredStat: 11,
      currentStat: attrs.FOC.statValue,
      extracted: attrs.FOC.statValue >= 11,
      buffText: 'Awakens from completed tasks, sprints & milestones',
    },
  ]

  const gates: DungeonGateCard[] = []

  // 1. Active Personal Goals -> Ranked Boss Dungeon Gates
  for (const g of db.goals.slice(0, 3)) {
    if (g.status === 'paused') continue
    const prog = computeGoalProgress(g, db.tasks)
    const gateRank: DungeonGateCard['gateRank'] =
      g.horizon === 'long' ? 'S-RANK' : g.category === 'financial' || g.category === 'career' ? 'A-RANK' : 'B-RANK'
    gates.push({
      id: `gate_goal_${g.id}`,
      gateRank,
      title: g.title,
      domainLabel: `${g.category.toUpperCase()} RAID`,
      bossHpRemainingPct: Math.max(0, 100 - prog),
      clearedPct: prog,
      cleared: prog >= 100 || g.status === 'completed',
      rewardText: '+120 FOC XP ·Helm/Milestone Unlock',
      route: '/aether/life',
    })
  }

  // 2. Weekly OpenGym Training Raid Gate (Always available!)
  const dObj = new Date(todayIso + 'T12:00:00')
  const offsetToMon = (dObj.getDay() + 6) % 7
  const monIso = isoDateOffset(todayIso, -offsetToMon)
  const sunIso = isoDateOffset(monIso, 6)
  const wkTarget = Math.max(1, db.character.workoutFreqTarget || 4)
  const wkDone = gymWorkouts.filter(w => w.d >= monIso && w.d <= sunIso).length
  const gymPct = Math.min(100, Math.round((wkDone * 100) / wkTarget))
  gates.push({
    id: `gate_gym_${monIso}`,
    gateRank: 'A-RANK',
    title: `Weekly Iron Raid (${wkDone}/${wkTarget} Workouts)`,
    domainLabel: 'AETHER GYM GATE',
    bossHpRemainingPct: Math.max(0, 100 - gymPct),
    clearedPct: gymPct,
    cleared: wkDone >= wkTarget,
    rewardText: '+110 STR XP · 3D Armor Tier Progress',
    route: '/home',
  })

  // 3. Active Savings Capital Gate (if any)
  const sav = db.savings[0]
  if (sav && sav.targetMinor > 0) {
    const savPct = Math.min(100, Math.round((sav.currentMinor * 100) / sav.targetMinor))
    gates.push({
      id: `gate_sav_${sav.id}`,
      gateRank: 'S-RANK',
      title: `Capital Bastion: ${sav.name}`,
      domainLabel: 'WEALTH GATE',
      bossHpRemainingPct: Math.max(0, 100 - savPct),
      clearedPct: savPct,
      cleared: savPct >= 100,
      rewardText: '+150 WLT XP · Sanctuary Sigil Upgrade',
      route: '/aether/finance',
    })
  }

  return {
    hunterTitle,
    directives,
    clearedCount,
    bonusClaimed,
    shadows,
    extractedShadowCount: shadows.filter(s => s.extracted).length,
    gates: gates.slice(0, 4),
  }
}
