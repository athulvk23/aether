import { create } from 'zustand'
import type {
  AetherDatabaseState,
  AetherProfile,
  BattleMatchRecord,
  BillItem,
  BodyMeasurementLog,
  CalendarReminder,
  CharacterProfile,
  ContactItem,
  CourseItem,
  DailyFocusPlan,
  FinanceTransaction,
  FoodItem,
  GoalItem,
  GroceryItem,
  Habit,
  HabitLogStatus,
  InvestmentHolding,
  JournalEntry,
  LearningResource,
  LiabilityItem,
  LiquidAccount,
  MealEntry,
  MemoryItem,
  MonthlyBudgetConfig,
  NetworkGroup,
  NutritionTargets,
  RecurrenceRule,
  RewardItem,
  SavedMealTemplate,
  SavingsGoal,
  StreakConfig,
  StudyNote,
  StudySession,
  SubjectItem,
  TaskItem,
  XpConfig,
} from './types.ts'
import {
  buildCsv,
  createInitialAetherState,
  deleteMemoryPhoto,
  exportAllPhotos,
  exportTextFile,
  hydrateStateWithDefaults,
  loadIdbState,
  loadLocalSync,
  loadNativeAetherFile,
  saveIdbState,
  saveLocalSync,
  saveMemoryPhoto,
  saveNativeAetherFile,
} from './storage.ts'
import type { GymWorkoutSummary } from './lifeScoreEngine.ts'
import { getTodayIso, isoDateOffset } from './lifeScoreEngine.ts'
import {
  clampHeightCm,
  clampOptionalBodyFatPct,
  clampOptionalMeasureCm,
  clampWeightKg,
} from './physiqueEngine.ts'
import { computeWealthSummary, minorToMajorString } from './financeEngine.ts'
import {
  computeRpgSummary,
  evaluateRewardUnlock,
  reconcileRpgWithRealActivity,
  recordXpEventInDraft,
  sanitizeSafeWeightDeltaKg,
} from './rpgEngine.ts'
import { computeAllStreaks } from './streakEngine.ts'
import { BUILTIN_MEAL_PRESETS } from './foodCatalog.ts'
import { getUnlockedEvolutionForms } from './evolutionTree.ts'
import { resolveEffectiveRpgClass } from './rpgLoadoutEngine.ts'

export function genId(prefix = 'ae'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`
}

function advanceRecurringDate(dateIso: string, rule: RecurrenceRule): string {
  if (rule === 'daily') return isoDateOffset(dateIso, 1)
  if (rule === 'weekly') return isoDateOffset(dateIso, 7)
  if (rule === 'monthly') {
    const d = new Date(dateIso + 'T12:00:00')
    d.setMonth(d.getMonth() + 1)
    return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
  }
  return dateIso
}

function applyTransactionToAccounts(
  draft: AetherDatabaseState,
  tx: Pick<FinanceTransaction, 'kind' | 'amountMinor' | 'accountId' | 'toAccountId'>,
  direction: 1 | -1
): void {
  const amt = Math.max(0, Math.trunc(tx.amountMinor)) * direction
  if (amt === 0) return
  if (tx.accountId) {
    const src = draft.wealth.accounts.find(a => a.id === tx.accountId)
    if (src) {
      if (tx.kind === 'income') src.balanceMinor += amt
      else src.balanceMinor -= amt
      src.updatedAt = Date.now()
    }
  }
  if (tx.kind === 'transfer' && tx.toAccountId) {
    const dst = draft.wealth.accounts.find(a => a.id === tx.toAccountId)
    if (dst) {
      dst.balanceMinor += amt
      dst.updatedAt = Date.now()
    }
  }
}

function snapshotNetWorthInDraft(draft: AetherDatabaseState, todayIso: string): void {
  const w = computeWealthSummary(draft, todayIso)
  const snap = {
    date: todayIso,
    liquidMinor: w.currentBalanceMinor,
    savingsGoalsMinor: w.savingsGoalsMinor,
    investmentsMinor: w.investmentsCurrentMinor,
    totalAssetsMinor: w.totalAssetsMinor,
    totalLiabilitiesMinor: w.totalLiabilitiesMinor,
    netWorthMinor: w.netWorthMinor,
  }
  const existing = draft.wealth.netWorthHistory.find(h => h.date === todayIso)
  if (existing) {
    Object.assign(existing, snap)
  } else {
    draft.wealth.netWorthHistory.push(snap)
    draft.wealth.netWorthHistory.sort((a, b) => a.date.localeCompare(b.date))
    if (draft.wealth.netWorthHistory.length > 180) {
      draft.wealth.netWorthHistory = draft.wealth.netWorthHistory.slice(-180)
    }
  }
}

export interface AetherMasterBackup {
  schema: 'aether.master.backup.v1'
  exportedAt: string
  aetherLife: AetherDatabaseState
  photos: Record<string, string>
  openGym?: unknown
}

export interface AetherStore {
  db: AetherDatabaseState
  hydrated: boolean
  locked: boolean
  bootAether: () => Promise<void>
  unlockApp: () => void
  lockAppNow: () => void
  mutateDb: (fn: (draft: AetherDatabaseState) => void) => void

  // Profile & Settings
  updateProfile: (patch: Partial<AetherProfile>) => void

  // 3D Character & Body Progress
  updateCharacter: (patch: Partial<CharacterProfile>) => void
  approveStartingWeight: (weightKg: number) => void
  saveBodyLog: (log: Omit<BodyMeasurementLog, 'id' | 'createdAt'> & { id?: string }) => string
  deleteBodyLog: (logId: string) => Promise<void>

  // RPG Engine, Quests, Streaks & Rewards
  syncRpgWithGym: (gymWorkouts: GymWorkoutSummary[], scheduledGymRoutineName?: string | null) => void
  updateXpConfig: (patch: Partial<XpConfig>) => void
  updateStreakConfig: (patch: Partial<StreakConfig>) => void
  toggleExcusedDate: (dateIso: string) => void
  logSelfReportedPenalty: (
    kind: 'junk_food' | 'missed_goal' | 'custom',
    note: string,
    customDeltaXp?: number
  ) => void
  saveReward: (
    reward: Omit<RewardItem, 'id' | 'createdAt' | 'redemptions'> & {
      id?: string
      redemptions?: RewardItem['redemptions']
    }
  ) => string
  redeemReward: (rewardId: string, note?: string) => boolean
  deleteReward: (rewardId: string) => void

  // Habits
  saveHabit: (habit: Omit<Habit, 'id' | 'createdAt' | 'logs' | 'archived'> & { id?: string }) => string
  setHabitStatus: (habitId: string, dateIso: string, status: HabitLogStatus | null) => void
  deleteHabit: (habitId: string) => void

  // Tasks
  saveTask: (
    task: Omit<TaskItem, 'id' | 'createdAt' | 'completed' | 'completedAt'> & {
      id?: string
      completed?: boolean
      completedAt?: number | null
    }
  ) => string
  toggleTaskComplete: (taskId: string) => void
  toggleSubtask: (taskId: string, subtaskId: string) => void
  deleteTask: (taskId: string) => void

  // Goals
  saveGoal: (goal: Omit<GoalItem, 'id' | 'createdAt' | 'history'> & { id?: string; history?: GoalItem['history'] }) => string
  logGoalProgress: (goalId: string, progress: number, note: string) => void
  toggleGoalMilestone: (goalId: string, milestoneId: string) => void
  deleteGoal: (goalId: string) => void

  // Finance & Wealth
  saveTransaction: (tx: Omit<FinanceTransaction, 'id' | 'createdAt'> & { id?: string }) => string
  deleteTransaction: (txId: string) => void
  saveMonthlyBudget: (cfg: MonthlyBudgetConfig) => void
  saveSavingsGoal: (goal: Omit<SavingsGoal, 'id' | 'createdAt' | 'history'> & { id?: string; history?: SavingsGoal['history'] }) => string
  adjustSavingsGoal: (goalId: string, deltaMinor: number, note: string, dateIso?: string) => void
  deleteSavingsGoal: (goalId: string) => void
  saveLiquidAccount: (acc: Omit<LiquidAccount, 'id' | 'updatedAt'> & { id?: string }) => string
  deleteLiquidAccount: (accId: string) => void
  saveLiability: (liab: Omit<LiabilityItem, 'id' | 'updatedAt'> & { id?: string }) => string
  deleteLiability: (liabId: string) => void
  saveInvestment: (inv: Omit<InvestmentHolding, 'id' | 'updatedAt'> & { id?: string }) => string
  deleteInvestment: (invId: string) => void
  saveBill: (bill: Omit<BillItem, 'id'> & { id?: string }) => string
  markBillPaid: (billId: string, dateIso?: string) => void
  deleteBill: (billId: string) => void

  // Nutrition & Grocery
  updateNutritionTargets: (patch: Partial<NutritionTargets>) => void
  addMealEntry: (entry: Omit<MealEntry, 'id' | 'createdAt'>) => string
  updateMealEntry: (entryId: string, patch: Partial<Omit<MealEntry, 'id' | 'createdAt'>>) => void
  deleteMealEntry: (entryId: string) => void
  saveCustomFood: (food: Omit<FoodItem, 'id' | 'isCustom'> & { id?: string }) => string
  deleteCustomFood: (foodId: string) => void
  saveMealTemplate: (tpl: Omit<SavedMealTemplate, 'id'> & { id?: string }) => string
  logSavedMealTemplate: (templateId: string, dateIso: string, mealTypeOverride?: MealEntry['mealType']) => void
  deleteMealTemplate: (templateId: string) => void
  recordBattleMatch: (match: Omit<BattleMatchRecord, 'id'>) => string
  setWaterMl: (dateIso: string, ml: number) => void
  logWeightKg: (dateIso: string, weightKg: number, note?: string) => void
  saveGroceryItem: (item: Omit<GroceryItem, 'id' | 'createdAt'> & { id?: string }) => string
  toggleGroceryItem: (itemId: string) => void
  deleteGroceryItem: (itemId: string) => void
  clearCheckedGroceries: () => void

  // Learning & Resources
  saveSubject: (sub: Omit<SubjectItem, 'id' | 'createdAt'> & { id?: string }) => string
  deleteSubject: (subjectId: string) => void
  saveCourse: (course: Omit<CourseItem, 'id'> & { id?: string }) => string
  deleteCourse: (courseId: string) => void
  addStudySession: (sess: Omit<StudySession, 'id' | 'createdAt'>) => string
  deleteStudySession: (sessionId: string) => void
  saveStudyNote: (note: Omit<StudyNote, 'id' | 'updatedAt'> & { id?: string }) => string
  deleteStudyNote: (noteId: string) => void
  saveLearningResource: (res: Omit<LearningResource, 'id' | 'createdAt'> & { id?: string }) => string
  toggleLearningResource: (resId: string) => void
  deleteLearningResource: (resId: string) => void
  setStudyDailyGoalMin: (minutes: number) => void

  // Journal
  saveJournalEntry: (entry: Omit<JournalEntry, 'id' | 'createdAt' | 'updatedAt'> & { id?: string }) => string
  deleteJournalEntry: (entryId: string) => void

  // Memories & Journey
  saveMemory: (mem: Omit<MemoryItem, 'id' | 'createdAt'> & { id?: string }) => string
  deleteMemory: (memoryId: string) => Promise<void>

  // Network & Groups
  saveContact: (contact: Omit<ContactItem, 'id' | 'createdAt'> & { id?: string }) => string
  markContactedToday: (contactId: string, nextFollowUpIso?: string | null, summary?: string) => void
  deleteContact: (contactId: string) => void
  saveNetworkGroup: (grp: Omit<NetworkGroup, 'id' | 'createdAt'> & { id?: string }) => string
  deleteNetworkGroup: (groupId: string) => void

  // Calendar Reminders & Today's Focus
  saveReminder: (rem: Omit<CalendarReminder, 'id'> & { id?: string }) => string
  toggleReminder: (remId: string) => void
  deleteReminder: (remId: string) => void
  updateDailyFocus: (dateIso: string, updater: (cur: DailyFocusPlan) => DailyFocusPlan) => void

  // Backup, Export & Restore
  buildMasterBackup: (openGymState?: unknown) => Promise<AetherMasterBackup>
  restoreMasterBackup: (payload: AetherMasterBackup) => Promise<void>
  exportCsvReport: (kind: 'finance' | 'habits' | 'tasks' | 'nutrition' | 'body' | 'wealth') => Promise<void>
  resetAetherData: () => Promise<void>
}

let nativeSaveTimer: ReturnType<typeof setTimeout> | null = null

function persistEverywhere(next: AetherDatabaseState): void {
  saveLocalSync(next)
  void saveIdbState(next)
  if (nativeSaveTimer) clearTimeout(nativeSaveTimer)
  nativeSaveTimer = setTimeout(() => {
    nativeSaveTimer = null
    void saveNativeAetherFile(next)
  }, 350)
}

export function emptyDailyFocus(dateIso: string): DailyFocusPlan {
  return {
    date: dateIso,
    priorities: [
      { id: 'p1', text: '', linkedTaskId: null, done: false },
      { id: 'p2', text: '', linkedTaskId: null, done: false },
      { id: 'p3', text: '', linkedTaskId: null, done: false },
    ],
    dailyGoalText: '',
    dailyGoalDone: false,
    focusMinutesLogged: 0,
  }
}

export const useAetherStore = create<AetherStore>((set, get) => {
  const initial = loadLocalSync()
  return {
    db: initial,
    hydrated: false,
    locked: Boolean(initial.profile.lockEnabled && initial.profile.pinHash),

    async bootAether() {
      const local = get().db
      const [idbCopy, nativeCopy] = await Promise.all([loadIdbState(), loadNativeAetherFile()])
      let best = local
      for (const candidate of [idbCopy, nativeCopy]) {
        if (candidate && (candidate.updatedAt || 0) > (best.updatedAt || 0)) {
          best = candidate
        }
      }
      if (best !== local) {
        saveLocalSync(best)
        void saveIdbState(best)
      }
      set({
        db: best,
        hydrated: true,
        locked: Boolean(best.profile.lockEnabled && best.profile.pinHash),
      })
    },

    unlockApp() {
      set({ locked: false })
    },

    lockAppNow() {
      if (get().db.profile.pinHash) {
        set({ locked: true })
      }
    },

    mutateDb(fn) {
      const next = JSON.parse(JSON.stringify(get().db)) as AetherDatabaseState
      fn(next)
      reconcileRpgWithRealActivity(next, undefined, getTodayIso())
      next.updatedAt = Date.now()
      set({ db: next })
      persistEverywhere(next)
    },

    updateProfile(patch) {
      get().mutateDb(d => {
        d.profile = {
          ...d.profile,
          ...patch,
          lifeScoreWeights: {
            ...d.profile.lifeScoreWeights,
            ...(patch.lifeScoreWeights ?? {}),
          },
        }
        if (patch.name && (!d.character.displayName || d.character.displayName === 'Commander')) {
          d.character.displayName = patch.name
        }
      })
    },

    /* ---------------- Character & Body Progress ---------------- */
    updateCharacter(patch) {
      get().mutateDb(d => {
        const curLevel = computeRpgSummary(d).levelInfo.level
        const requestedForm = patch.formId ?? patch.appearance?.rpgClass
        const effectiveForm =
          requestedForm !== undefined
            ? resolveEffectiveRpgClass(requestedForm, curLevel)
            : resolveEffectiveRpgClass(d.character.formId ?? d.character.appearance.rpgClass, curLevel)
        const unlockedList = getUnlockedEvolutionForms(curLevel).map(f => f.id)
        const mergedMeasures = {
          ...d.character.measurements,
          ...(patch.measurements ?? {}),
        }
        d.character = {
          ...d.character,
          ...patch,
          formId: effectiveForm,
          unlockedForms: unlockedList,
          heightCm:
            patch.heightCm !== undefined ? clampHeightCm(patch.heightCm, d.character.heightCm) : d.character.heightCm,
          weightKg:
            patch.weightKg !== undefined ? clampWeightKg(patch.weightKg, d.character.weightKg) : d.character.weightKg,
          startingWeightKg:
            patch.startingWeightKg !== undefined
              ? patch.startingWeightKg === null
                ? null
                : clampWeightKg(patch.startingWeightKg, d.character.weightKg)
              : d.character.startingWeightKg,
          targetWeightKg:
            patch.targetWeightKg !== undefined
              ? patch.targetWeightKg === null
                ? null
                : clampWeightKg(patch.targetWeightKg, d.character.weightKg)
              : d.character.targetWeightKg,
          bodyFatPct:
            patch.bodyFatPct !== undefined ? clampOptionalBodyFatPct(patch.bodyFatPct) : d.character.bodyFatPct,
          strengthStats: {
            ...d.character.strengthStats,
            ...(patch.strengthStats ?? {}),
          },
          measurements: {
            waistCm: clampOptionalMeasureCm(mergedMeasures.waistCm),
            chestCm: clampOptionalMeasureCm(mergedMeasures.chestCm),
            armCm: clampOptionalMeasureCm(mergedMeasures.armCm),
            thighCm: clampOptionalMeasureCm(mergedMeasures.thighCm),
            shoulderCm: clampOptionalMeasureCm(mergedMeasures.shoulderCm),
          },
          appearance: {
            ...d.character.appearance,
            ...(patch.appearance ?? {}),
            rpgClass: effectiveForm,
          },
          photoCalibration: {
            ...d.character.photoCalibration,
            ...(patch.photoCalibration ?? {}),
          },
        }
        if (patch.displayName) {
          d.profile.name = patch.displayName
        }
      })
    },

    approveStartingWeight(weightKg) {
      if (!Number.isFinite(weightKg) || weightKg <= 0) return
      const clean = clampWeightKg(weightKg)
      get().mutateDb(d => {
        d.character.startingWeightKg = clean
        for (const r of d.rpg.rewards) {
          if (r.unlockType === 'weight_delta' && r.approvedStartingWeightKg === null) {
            r.approvedStartingWeightKg = clean
          }
        }
      })
    },

    saveBodyLog(input) {
      let id = input.id ?? ''
      const cleanWeight = clampWeightKg(input.weightKg)
      const cleanBf = clampOptionalBodyFatPct(input.bodyFatPct)
      const cleanWaist = clampOptionalMeasureCm(input.waistCm)
      const cleanChest = clampOptionalMeasureCm(input.chestCm)
      const cleanArm = clampOptionalMeasureCm(input.armCm)
      const cleanThigh = clampOptionalMeasureCm(input.thighCm)
      const cleanShoulder = clampOptionalMeasureCm(input.shoulderCm)
      get().mutateDb(d => {
        const existing = id ? d.bodyLogs.find(b => b.id === id) : d.bodyLogs.find(b => b.date === input.date)
        if (existing) {
          id = existing.id
          existing.date = input.date
          existing.weightKg = cleanWeight
          existing.bodyFatPct = cleanBf
          existing.waistCm = cleanWaist
          existing.chestCm = cleanChest
          existing.armCm = cleanArm
          existing.thighCm = cleanThigh
          existing.shoulderCm = cleanShoulder
          existing.sleepHours = input.sleepHours
          existing.frontPhotoId = input.frontPhotoId
          existing.sidePhotoId = input.sidePhotoId
          existing.backPhotoId = input.backPhotoId
          existing.notes = input.notes
        } else {
          id = genId('bdy')
          d.bodyLogs.push({
            id,
            date: input.date,
            weightKg: cleanWeight,
            bodyFatPct: cleanBf,
            waistCm: cleanWaist,
            chestCm: cleanChest,
            armCm: cleanArm,
            thighCm: cleanThigh,
            shoulderCm: cleanShoulder,
            sleepHours: input.sleepHours,
            frontPhotoId: input.frontPhotoId,
            sidePhotoId: input.sidePhotoId,
            backPhotoId: input.backPhotoId,
            notes: input.notes,
            createdAt: Date.now(),
          })
        }
        d.bodyLogs.sort((a, b) => a.date.localeCompare(b.date))

        // Keep v1 weightLogs & character latest measurements synced
        const wExisting = d.weightLogs.find(w => w.date === input.date)
        if (wExisting) {
          wExisting.weightKg = cleanWeight
          if (input.notes) wExisting.note = input.notes
        } else {
          d.weightLogs.push({ date: input.date, weightKg: cleanWeight, note: input.notes })
          d.weightLogs.sort((a, b) => a.date.localeCompare(b.date))
        }

        const latest = d.bodyLogs[d.bodyLogs.length - 1]
        if (latest && latest.date === input.date) {
          d.character.weightKg = cleanWeight
          if (cleanBf !== null) d.character.bodyFatPct = cleanBf
          if (cleanWaist !== null) d.character.measurements.waistCm = cleanWaist
          if (cleanChest !== null) d.character.measurements.chestCm = cleanChest
          if (cleanArm !== null) d.character.measurements.armCm = cleanArm
          if (cleanThigh !== null) d.character.measurements.thighCm = cleanThigh
          if (cleanShoulder !== null) d.character.measurements.shoulderCm = cleanShoulder
        }
      })
      return id
    },

    async deleteBodyLog(logId) {
      const target = get().db.bodyLogs.find(b => b.id === logId)
      if (target) {
        const cal = get().db.character.photoCalibration
        for (const pid of [target.frontPhotoId, target.sidePhotoId, target.backPhotoId]) {
          if (pid && pid !== cal.frontPhotoId && pid !== cal.sidePhotoId && pid !== cal.backPhotoId) {
            await deleteMemoryPhoto(pid)
          }
        }
      }
      get().mutateDb(d => {
        d.bodyLogs = d.bodyLogs.filter(b => b.id !== logId)
      })
    },

    /* ---------------- RPG, Quests, Streaks & Rewards ---------------- */
    syncRpgWithGym(gymWorkouts, scheduledGymRoutineName = null) {
      const next = JSON.parse(JSON.stringify(get().db)) as AetherDatabaseState
      const changed = reconcileRpgWithRealActivity(next, gymWorkouts, getTodayIso(), scheduledGymRoutineName)
      if (changed) {
        next.updatedAt = Date.now()
        set({ db: next })
        persistEverywhere(next)
      }
    },

    updateXpConfig(patch) {
      get().mutateDb(d => {
        d.rpg.xpConfig = { ...d.rpg.xpConfig, ...patch }
      })
    },

    updateStreakConfig(patch) {
      get().mutateDb(d => {
        d.rpg.streakConfig = { ...d.rpg.streakConfig, ...patch }
      })
    },

    toggleExcusedDate(dateIso) {
      get().mutateDb(d => {
        const list = d.rpg.streakConfig.excusedDates
        const idx = list.indexOf(dateIso)
        if (idx >= 0) {
          list.splice(idx, 1)
        } else {
          list.push(dateIso)
          list.sort()
        }
      })
    },

    logSelfReportedPenalty(kind, note, customDeltaXp) {
      const todayIso = getTodayIso()
      get().mutateDb(d => {
        const cfg = d.rpg.xpConfig
        const delta =
          typeof customDeltaXp === 'number'
            ? -Math.abs(Math.round(customDeltaXp))
            : kind === 'junk_food'
              ? cfg.junkFoodPenaltyXp
              : cfg.missedGoalPenaltyXp
        const attr = kind === 'junk_food' ? 'VIT' : 'FOC'
        const label =
          kind === 'junk_food'
            ? `Unplanned junk/sugar intake${note ? `: ${note}` : ''}`
            : kind === 'missed_goal'
              ? `Missed personal target${note ? `: ${note}` : ''}`
              : note || 'Self-reported discipline slip'
        recordXpEventInDraft(d, {
          dedupeKey: `self_pen_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
          date: todayIso,
          deltaXp: delta,
          attribute: attr,
          sourceType: 'self_reported',
          category: 'penalty',
          reason: label,
        })
      })
    },

    saveReward(input) {
      let id = input.id ?? ''
      get().mutateDb(d => {
        const startW = input.approvedStartingWeightKg ?? d.character.startingWeightKg ?? d.character.weightKg
        let cleanDelta = input.targetWeightDeltaKg
        let guardrail = input.guardrailNote
        if (input.unlockType === 'weight_delta' && cleanDelta !== null) {
          const check = sanitizeSafeWeightDeltaKg(cleanDelta, startW)
          cleanDelta = check.safeDeltaKg
          if (check.warning && !guardrail) guardrail = check.warning
        }

        const existing = id ? d.rpg.rewards.find(r => r.id === id) : undefined
        if (existing) {
          existing.title = input.title.trim()
          existing.description = input.description
          existing.category = input.category
          existing.unlockType = input.unlockType
          existing.xpCost = Math.max(0, Math.round(input.xpCost))
          existing.targetWeightDeltaKg = cleanDelta
          existing.approvedStartingWeightKg = input.approvedStartingWeightKg
          existing.targetSavingsMinor = input.targetSavingsMinor
          existing.targetStreakDays = input.targetStreakDays
          existing.achievementCode = input.achievementCode
          existing.enabled = input.enabled
          existing.guardrailNote = guardrail
        } else {
          id = genId('rwd')
          d.rpg.rewards.unshift({
            id,
            title: input.title.trim(),
            description: input.description,
            category: input.category,
            unlockType: input.unlockType,
            xpCost: Math.max(0, Math.round(input.xpCost)),
            targetWeightDeltaKg: cleanDelta,
            approvedStartingWeightKg: input.approvedStartingWeightKg,
            targetSavingsMinor: input.targetSavingsMinor,
            targetStreakDays: input.targetStreakDays,
            achievementCode: input.achievementCode,
            enabled: input.enabled,
            guardrailNote: guardrail,
            redemptions: input.redemptions ?? [],
            createdAt: Date.now(),
          })
        }
      })
      return id
    },

    redeemReward(rewardId, note = '') {
      let redeemed = false
      const todayIso = getTodayIso()
      get().mutateDb(d => {
        const reward = d.rpg.rewards.find(r => r.id === rewardId)
        if (!reward || !reward.enabled) return
        const streaks = computeAllStreaks(d, [], todayIso)
        const rpg = computeRpgSummary(d, 0, streaks.overallDiscipline.current)
        const evalStatus = evaluateRewardUnlock(
          reward,
          d,
          rpg.levelInfo.availableXp,
          streaks.overallDiscipline.current
        )
        if (!evalStatus.canRedeemNow) return

        reward.redemptions.unshift({
          id: genId('rdm'),
          date: todayIso,
          note: note.trim() || `Redeemed: ${reward.title}`,
          xpSpent: Math.max(0, reward.xpCost),
        })

        // If weight_delta milestone redeemed, advance baseline to current logged weight for next milestone cycle if desired
        if (reward.unlockType === 'weight_delta') {
          const latestW =
            d.bodyLogs.length > 0
              ? d.bodyLogs[d.bodyLogs.length - 1]!.weightKg
              : d.character.weightKg
          reward.approvedStartingWeightKg = latestW
        }
        redeemed = true
      })
      return redeemed
    },

    deleteReward(rewardId) {
      get().mutateDb(d => {
        d.rpg.rewards = d.rpg.rewards.filter(r => r.id !== rewardId)
      })
    },

    /* ---------------- Habits ---------------- */
    saveHabit(input) {
      let id = input.id ?? ''
      get().mutateDb(d => {
        const existing = id ? d.habits.find(h => h.id === id) : undefined
        if (existing) {
          existing.title = input.title.trim()
          existing.description = input.description
          existing.category = input.category
          existing.frequency = input.frequency
          existing.targetDaysPerWeek = input.targetDaysPerWeek
          existing.customDays = input.customDays
          existing.reminderTime = input.reminderTime
          existing.color = input.color
        } else {
          id = genId('hab')
          d.habits.unshift({
            id,
            title: input.title.trim(),
            description: input.description,
            category: input.category,
            frequency: input.frequency,
            targetDaysPerWeek: input.targetDaysPerWeek,
            customDays: input.customDays,
            reminderTime: input.reminderTime,
            color: input.color,
            createdAt: Date.now(),
            archived: false,
            logs: {},
          })
        }
      })
      return id
    },

    setHabitStatus(habitId, dateIso, status) {
      get().mutateDb(d => {
        const h = d.habits.find(x => x.id === habitId)
        if (!h) return
        if (status === null) {
          delete h.logs[dateIso]
        } else {
          h.logs[dateIso] = status
        }
      })
    },

    deleteHabit(habitId) {
      get().mutateDb(d => {
        d.habits = d.habits.filter(h => h.id !== habitId)
      })
    },

    /* ---------------- Tasks ---------------- */
    saveTask(input) {
      let id = input.id ?? ''
      get().mutateDb(d => {
        const existing = id ? d.tasks.find(t => t.id === id) : undefined
        if (existing) {
          existing.title = input.title.trim()
          existing.notes = input.notes
          existing.category = input.category
          existing.priority = input.priority
          existing.dueDate = input.dueDate
          existing.dueTime = input.dueTime
          existing.recurring = input.recurring
          existing.subtasks = input.subtasks
          existing.linkedGoalId = input.linkedGoalId
          if (typeof input.completed === 'boolean') {
            existing.completed = input.completed
            existing.completedAt = input.completed ? (existing.completedAt ?? Date.now()) : null
          }
        } else {
          id = genId('tsk')
          d.tasks.unshift({
            id,
            title: input.title.trim(),
            notes: input.notes,
            category: input.category,
            priority: input.priority,
            dueDate: input.dueDate,
            dueTime: input.dueTime,
            recurring: input.recurring,
            subtasks: input.subtasks,
            completed: Boolean(input.completed),
            completedAt: input.completed ? Date.now() : null,
            linkedGoalId: input.linkedGoalId,
            createdAt: Date.now(),
          })
        }
      })
      return id
    },

    toggleTaskComplete(taskId) {
      get().mutateDb(d => {
        const t = d.tasks.find(x => x.id === taskId)
        if (!t) return
        const nextDone = !t.completed
        t.completed = nextDone
        t.completedAt = nextDone ? Date.now() : null

        if (nextDone && t.recurring !== 'none') {
          const baseDate = t.dueDate ?? getTodayIso()
          const nextDue = advanceRecurringDate(baseDate, t.recurring)
          const duplicateExists = d.tasks.some(
            other => !other.completed && other.title === t.title && other.dueDate === nextDue
          )
          if (!duplicateExists) {
            d.tasks.unshift({
              id: genId('tsk'),
              title: t.title,
              notes: t.notes,
              category: t.category,
              priority: t.priority,
              dueDate: nextDue,
              dueTime: t.dueTime,
              recurring: t.recurring,
              subtasks: t.subtasks.map(st => ({ ...st, id: genId('sub'), done: false })),
              completed: false,
              completedAt: null,
              linkedGoalId: t.linkedGoalId,
              createdAt: Date.now(),
            })
          }
        }
      })
    },

    toggleSubtask(taskId, subtaskId) {
      get().mutateDb(d => {
        const t = d.tasks.find(x => x.id === taskId)
        const st = t?.subtasks.find(s => s.id === subtaskId)
        if (st) st.done = !st.done
      })
    },

    deleteTask(taskId) {
      get().mutateDb(d => {
        d.tasks = d.tasks.filter(t => t.id !== taskId)
        for (const focus of Object.values(d.dailyFocus)) {
          for (const p of focus.priorities) {
            if (p.linkedTaskId === taskId) p.linkedTaskId = null
          }
        }
      })
    },

    /* ---------------- Goals ---------------- */
    saveGoal(input) {
      let id = input.id ?? ''
      get().mutateDb(d => {
        const existing = id ? d.goals.find(g => g.id === id) : undefined
        if (existing) {
          const prevProg = existing.manualProgress
          existing.title = input.title.trim()
          existing.description = input.description
          existing.category = input.category
          existing.horizon = input.horizon
          existing.deadline = input.deadline
          existing.status = input.status
          existing.manualProgress = input.manualProgress
          existing.useTaskProgress = input.useTaskProgress
          existing.milestones = input.milestones
          existing.reminderDate = input.reminderDate
          if (prevProg !== input.manualProgress) {
            existing.history.unshift({
              id: genId('gh'),
              date: getTodayIso(),
              progress: input.manualProgress,
              note: 'Updated goal progress',
            })
          }
        } else {
          id = genId('gol')
          d.goals.unshift({
            id,
            title: input.title.trim(),
            description: input.description,
            category: input.category,
            horizon: input.horizon,
            deadline: input.deadline,
            status: input.status,
            manualProgress: input.manualProgress,
            useTaskProgress: input.useTaskProgress,
            milestones: input.milestones,
            history: [
              {
                id: genId('gh'),
                date: getTodayIso(),
                progress: input.manualProgress,
                note: 'Goal initialized',
              },
            ],
            reminderDate: input.reminderDate,
            createdAt: Date.now(),
          })
        }
      })
      return id
    },

    logGoalProgress(goalId, progress, note) {
      get().mutateDb(d => {
        const g = d.goals.find(x => x.id === goalId)
        if (!g) return
        const clamped = Math.max(0, Math.min(100, Math.round(progress)))
        g.manualProgress = clamped
        if (clamped === 100) g.status = 'completed'
        g.history.unshift({
          id: genId('gh'),
          date: getTodayIso(),
          progress: clamped,
          note: note.trim() || `Progress set to ${clamped}%`,
        })
      })
    },

    toggleGoalMilestone(goalId, milestoneId) {
      get().mutateDb(d => {
        const g = d.goals.find(x => x.id === goalId)
        if (!g) return
        const m = g.milestones.find(x => x.id === milestoneId)
        if (!m) return
        m.done = !m.done
        const doneCount = g.milestones.filter(x => x.done).length
        const pct = Math.round((doneCount * 100) / g.milestones.length)
        if (!g.useTaskProgress) g.manualProgress = pct
        if (pct === 100 && g.milestones.length > 0) g.status = 'completed'
        g.history.unshift({
          id: genId('gh'),
          date: getTodayIso(),
          progress: pct,
          note: `${m.done ? 'Completed' : 'Reopened'} milestone: ${m.title}`,
        })
      })
    },

    deleteGoal(goalId) {
      get().mutateDb(d => {
        d.goals = d.goals.filter(g => g.id !== goalId)
        for (const t of d.tasks) {
          if (t.linkedGoalId === goalId) t.linkedGoalId = null
        }
      })
    },

    /* ---------------- Finance & Wealth ---------------- */
    saveTransaction(input) {
      let id = input.id ?? ''
      get().mutateDb(d => {
        const cleanMinor = Math.max(0, Math.trunc(input.amountMinor))
        const existing = id ? d.transactions.find(x => x.id === id) : undefined
        if (existing) {
          applyTransactionToAccounts(d, existing, -1)
          existing.kind = input.kind
          existing.amountMinor = cleanMinor
          existing.category = input.category
          existing.title = input.title.trim()
          existing.note = input.note
          existing.date = input.date
          existing.recurring = input.recurring
          existing.accountId = input.accountId ?? null
          existing.toAccountId = input.kind === 'transfer' ? (input.toAccountId ?? null) : null
          applyTransactionToAccounts(d, existing, 1)
        } else {
          id = genId('tx')
          const created: FinanceTransaction = {
            id,
            kind: input.kind,
            amountMinor: cleanMinor,
            category: input.category,
            title: input.title.trim(),
            note: input.note,
            date: input.date,
            recurring: input.recurring,
            accountId: input.accountId ?? null,
            toAccountId: input.kind === 'transfer' ? (input.toAccountId ?? null) : null,
            createdAt: Date.now(),
          }
          d.transactions.unshift(created)
          applyTransactionToAccounts(d, created, 1)
        }
        if (input.accountId || input.toAccountId) {
          snapshotNetWorthInDraft(d, getTodayIso())
        }
      })
      return id
    },

    deleteTransaction(txId) {
      get().mutateDb(d => {
        const existing = d.transactions.find(t => t.id === txId)
        if (existing) {
          applyTransactionToAccounts(d, existing, -1)
        }
        d.transactions = d.transactions.filter(t => t.id !== txId)
        if (existing?.accountId || existing?.toAccountId) {
          snapshotNetWorthInDraft(d, getTodayIso())
        }
      })
    },

    saveMonthlyBudget(cfg) {
      get().mutateDb(d => {
        d.budgets[cfg.monthKey] = {
          monthKey: cfg.monthKey,
          masterLimitMinor: Math.max(0, Math.trunc(cfg.masterLimitMinor)),
          categoryLimitsMinor: { ...cfg.categoryLimitsMinor },
          rolloverEnabled: cfg.rolloverEnabled,
        }
      })
    },

    saveSavingsGoal(input) {
      let id = input.id ?? ''
      get().mutateDb(d => {
        const existing = id ? d.savings.find(s => s.id === id) : undefined
        if (existing) {
          existing.name = input.name.trim()
          existing.isEmergencyFund = input.isEmergencyFund
          existing.targetMinor = Math.max(0, Math.trunc(input.targetMinor))
          existing.currentMinor = Math.max(0, Math.trunc(input.currentMinor))
          existing.deadline = input.deadline
        } else {
          id = genId('sav')
          const cur = Math.max(0, Math.trunc(input.currentMinor))
          d.savings.unshift({
            id,
            name: input.name.trim(),
            isEmergencyFund: input.isEmergencyFund,
            targetMinor: Math.max(0, Math.trunc(input.targetMinor)),
            currentMinor: cur,
            deadline: input.deadline,
            history:
              cur > 0
                ? [{ id: genId('sl'), date: getTodayIso(), deltaMinor: cur, note: 'Initial balance' }]
                : [],
            createdAt: Date.now(),
          })
        }
        snapshotNetWorthInDraft(d, getTodayIso())
      })
      return id
    },

    adjustSavingsGoal(goalId, deltaMinor, note, dateIso = getTodayIso()) {
      get().mutateDb(d => {
        const s = d.savings.find(x => x.id === goalId)
        if (!s) return
        const delta = Math.trunc(deltaMinor)
        if (delta === 0) return
        s.currentMinor = Math.max(0, s.currentMinor + delta)
        s.history.unshift({
          id: genId('sl'),
          date: dateIso,
          deltaMinor: delta,
          note: note.trim() || (delta > 0 ? 'Deposit' : 'Withdrawal'),
        })
        snapshotNetWorthInDraft(d, getTodayIso())
      })
    },

    deleteSavingsGoal(goalId) {
      get().mutateDb(d => {
        d.savings = d.savings.filter(s => s.id !== goalId)
        snapshotNetWorthInDraft(d, getTodayIso())
      })
    },

    saveLiquidAccount(input) {
      let id = input.id ?? ''
      get().mutateDb(d => {
        const cleanBal = Math.trunc(input.balanceMinor)
        const existing = id ? d.wealth.accounts.find(a => a.id === id) : undefined
        if (existing) {
          existing.name = input.name.trim()
          existing.accountType = input.accountType
          existing.institution = input.institution.trim()
          existing.balanceMinor = cleanBal
          existing.updatedAt = Date.now()
        } else {
          id = genId('acc')
          d.wealth.accounts.push({
            id,
            name: input.name.trim(),
            accountType: input.accountType,
            institution: input.institution.trim(),
            balanceMinor: cleanBal,
            updatedAt: Date.now(),
          })
        }
        snapshotNetWorthInDraft(d, getTodayIso())
      })
      return id
    },

    deleteLiquidAccount(accId) {
      get().mutateDb(d => {
        d.wealth.accounts = d.wealth.accounts.filter(a => a.id !== accId)
        snapshotNetWorthInDraft(d, getTodayIso())
      })
    },

    saveLiability(input) {
      let id = input.id ?? ''
      get().mutateDb(d => {
        const existing = id ? d.wealth.liabilities.find(l => l.id === id) : undefined
        if (existing) {
          existing.name = input.name.trim()
          existing.category = input.category
          existing.principalMinor = Math.max(0, Math.trunc(input.principalMinor))
          existing.remainingMinor = Math.max(0, Math.trunc(input.remainingMinor))
          existing.interestRatePct = Math.max(0, input.interestRatePct)
          existing.dueDay = input.dueDay
          existing.updatedAt = Date.now()
        } else {
          id = genId('lia')
          d.wealth.liabilities.push({
            id,
            name: input.name.trim(),
            category: input.category,
            principalMinor: Math.max(0, Math.trunc(input.principalMinor)),
            remainingMinor: Math.max(0, Math.trunc(input.remainingMinor)),
            interestRatePct: Math.max(0, input.interestRatePct),
            dueDay: input.dueDay,
            updatedAt: Date.now(),
          })
        }
        snapshotNetWorthInDraft(d, getTodayIso())
      })
      return id
    },

    deleteLiability(liabId) {
      get().mutateDb(d => {
        d.wealth.liabilities = d.wealth.liabilities.filter(l => l.id !== liabId)
        snapshotNetWorthInDraft(d, getTodayIso())
      })
    },

    saveInvestment(input) {
      let id = input.id ?? ''
      get().mutateDb(d => {
        const qty = Math.max(0, input.quantity)
        const buyMinor = Math.max(0, Math.trunc(input.buyPriceMinor))
        const invMinor =
          input.investedMinor > 0 ? Math.trunc(input.investedMinor) : Math.round(qty * buyMinor)
        const curMinor = Math.max(0, Math.trunc(input.currentValueMinor))
        const existing = id ? d.wealth.investments.find(i => i.id === id) : undefined
        if (existing) {
          existing.name = input.name.trim()
          existing.symbol = input.symbol.trim().toUpperCase()
          existing.assetClass = input.assetClass
          existing.quantity = qty
          existing.buyPriceMinor = buyMinor
          existing.investedMinor = invMinor
          existing.currentValueMinor = curMinor
          existing.notes = input.notes
          existing.updatedAt = Date.now()
        } else {
          id = genId('inv')
          d.wealth.investments.unshift({
            id,
            name: input.name.trim(),
            symbol: input.symbol.trim().toUpperCase(),
            assetClass: input.assetClass,
            quantity: qty,
            buyPriceMinor: buyMinor,
            investedMinor: invMinor,
            currentValueMinor: curMinor,
            notes: input.notes,
            updatedAt: Date.now(),
          })
        }
        snapshotNetWorthInDraft(d, getTodayIso())
      })
      return id
    },

    deleteInvestment(invId) {
      get().mutateDb(d => {
        d.wealth.investments = d.wealth.investments.filter(i => i.id !== invId)
        snapshotNetWorthInDraft(d, getTodayIso())
      })
    },

    saveBill(input) {
      let id = input.id ?? ''
      get().mutateDb(d => {
        const existing = id ? d.wealth.bills.find(b => b.id === id) : undefined
        if (existing) {
          existing.title = input.title.trim()
          existing.category = input.category
          existing.amountMinor = Math.max(0, Math.trunc(input.amountMinor))
          existing.dueDate = input.dueDate
          existing.recurrence = input.recurrence
          existing.paid = input.paid
          existing.lastPaidDate = input.lastPaidDate
          existing.autoLogExpense = input.autoLogExpense
        } else {
          id = genId('bil')
          d.wealth.bills.push({
            id,
            title: input.title.trim(),
            category: input.category,
            amountMinor: Math.max(0, Math.trunc(input.amountMinor)),
            dueDate: input.dueDate,
            recurrence: input.recurrence,
            paid: input.paid,
            lastPaidDate: input.lastPaidDate,
            autoLogExpense: input.autoLogExpense,
          })
        }
      })
      return id
    },

    markBillPaid(billId, dateIso = getTodayIso()) {
      get().mutateDb(d => {
        const b = d.wealth.bills.find(x => x.id === billId)
        if (!b) return
        b.lastPaidDate = dateIso
        if (b.autoLogExpense && b.amountMinor > 0) {
          d.transactions.unshift({
            id: genId('tx'),
            kind: 'expense',
            amountMinor: b.amountMinor,
            category: b.category === 'Rent' ? 'Housing & Rent' : b.category === 'Food' ? 'Food & Dining' : b.category === 'Fuel' ? 'Transport & Fuel' : 'Utilities & Bills',
            title: b.title,
            note: `Paid scheduled ${b.category} bill`,
            date: dateIso,
            recurring: b.recurrence,
            createdAt: Date.now(),
          })
        }
        if (b.recurrence !== 'none') {
          b.dueDate = advanceRecurringDate(b.dueDate, b.recurrence)
          b.paid = false
        } else {
          b.paid = true
        }
        recordXpEventInDraft(d, {
          dedupeKey: `bill_paid_${b.id}_${dateIso}`,
          date: dateIso,
          deltaXp: 20,
          attribute: 'WLT',
          sourceType: 'verified',
          category: 'finance',
          reason: `Bill settled on time: ${b.title}`,
        })
      })
    },

    deleteBill(billId) {
      get().mutateDb(d => {
        d.wealth.bills = d.wealth.bills.filter(b => b.id !== billId)
      })
    },

    /* ---------------- Nutrition ---------------- */
    updateNutritionTargets(patch) {
      get().mutateDb(d => {
        d.nutritionTargets = { ...d.nutritionTargets, ...patch }
      })
    },

    addMealEntry(entry) {
      const id = genId('meal')
      get().mutateDb(d => {
        d.mealLogs.unshift({
          ...entry,
          id,
          createdAt: Date.now(),
        })
        recordXpEventInDraft(d, {
          dedupeKey: `meal_slot_${entry.date}_${entry.mealType}`,
          date: entry.date,
          deltaXp: 12,
          attribute: 'VIT',
          sourceType: 'verified',
          category: 'nutrition',
          reason: `Logged ${entry.mealType}: ${entry.name}`,
        })
      })
      return id
    },

    updateMealEntry(entryId, patch) {
      get().mutateDb(d => {
        const m = d.mealLogs.find(x => x.id === entryId)
        if (!m) return
        Object.assign(m, patch)
      })
    },

    deleteMealEntry(entryId) {
      get().mutateDb(d => {
        d.mealLogs = d.mealLogs.filter(m => m.id !== entryId)
      })
    },

    saveCustomFood(food) {
      let id = food.id ?? ''
      get().mutateDb(d => {
        const cleanBarcode = food.barcode?.trim() || undefined
        const existing =
          (id ? d.customFoods.find(f => f.id === id) : undefined) ??
          (cleanBarcode ? d.customFoods.find(f => f.barcode === cleanBarcode) : undefined)
        if (existing) {
          id = existing.id
          existing.name = food.name.trim()
          existing.servingLabel = food.servingLabel || existing.servingLabel
          existing.calories = food.calories
          existing.proteinG = food.proteinG
          existing.carbsG = food.carbsG
          existing.fatG = food.fatG
          if (food.baseGrams !== undefined) existing.baseGrams = food.baseGrams
          if (food.fiberG !== undefined) existing.fiberG = food.fiberG
          if (cleanBarcode) existing.barcode = cleanBarcode
          if (food.category) existing.category = food.category
        } else {
          id = genId('food')
          d.customFoods.unshift({
            id,
            name: food.name.trim(),
            servingLabel: food.servingLabel || '1 serving',
            calories: food.calories,
            proteinG: food.proteinG,
            carbsG: food.carbsG,
            fatG: food.fatG,
            baseGrams: food.baseGrams,
            fiberG: food.fiberG,
            barcode: cleanBarcode,
            category: food.category,
            isCustom: true,
          })
        }
      })
      return id
    },

    deleteCustomFood(foodId) {
      get().mutateDb(d => {
        d.customFoods = d.customFoods.filter(f => f.id !== foodId)
      })
    },

    saveMealTemplate(tpl) {
      let id = tpl.id ?? ''
      get().mutateDb(d => {
        const existing = id ? d.savedMeals.find(x => x.id === id) : undefined
        if (existing) {
          existing.name = tpl.name.trim()
          existing.mealType = tpl.mealType
          existing.description = tpl.description
          existing.items = tpl.items
        } else {
          id = genId('mtpl')
          d.savedMeals.unshift({
            id,
            name: tpl.name.trim(),
            mealType: tpl.mealType,
            description: tpl.description,
            items: tpl.items,
          })
        }
      })
      return id
    },

    logSavedMealTemplate(templateId, dateIso, mealTypeOverride) {
      get().mutateDb(d => {
        const tpl =
          d.savedMeals.find(t => t.id === templateId) ??
          BUILTIN_MEAL_PRESETS.find(t => t.id === templateId)
        if (!tpl) return
        const targetMealType = mealTypeOverride ?? tpl.mealType
        for (const item of tpl.items) {
          d.mealLogs.unshift({
            id: genId('meal'),
            date: dateIso,
            mealType: targetMealType,
            name: item.name,
            servings: 1,
            grams: item.grams,
            calories: item.calories,
            proteinG: item.proteinG,
            carbsG: item.carbsG,
            fatG: item.fatG,
            fiberG: item.fiberG,
            createdAt: Date.now(),
          })
        }
        recordXpEventInDraft(d, {
          dedupeKey: `meal_slot_${dateIso}_${targetMealType}`,
          date: dateIso,
          deltaXp: 12,
          attribute: 'VIT',
          sourceType: 'verified',
          category: 'nutrition',
          reason: `Logged ${targetMealType} preset: ${tpl.name}`,
        })
      })
    },

    recordBattleMatch(match) {
      const id = genId('btl')
      get().mutateDb(d => {
        const list = Array.isArray(d.rpg.battleHistory) ? d.rpg.battleHistory : []
        list.unshift({ ...match, id })
        d.rpg.battleHistory = list.slice(0, 50)
      })
      return id
    },

    deleteMealTemplate(templateId) {
      get().mutateDb(d => {
        d.savedMeals = d.savedMeals.filter(t => t.id !== templateId)
      })
    },

    setWaterMl(dateIso, ml) {
      get().mutateDb(d => {
        const safe = Math.max(0, Math.round(ml))
        if (safe === 0) delete d.waterLogs[dateIso]
        else d.waterLogs[dateIso] = safe
      })
    },

    logWeightKg(dateIso, weightKg, note = '') {
      if (!Number.isFinite(weightKg) || weightKg <= 0) return
      const rounded = clampWeightKg(weightKg)
      get().mutateDb(d => {
        const existing = d.weightLogs.find(w => w.date === dateIso)
        if (existing) {
          existing.weightKg = rounded
          existing.note = note
        } else {
          d.weightLogs.push({ date: dateIso, weightKg: rounded, note })
          d.weightLogs.sort((a, b) => a.date.localeCompare(b.date))
        }
        d.character.weightKg = rounded
      })
    },

    saveGroceryItem(input) {
      let id = input.id ?? ''
      get().mutateDb(d => {
        const existing = id ? d.groceryList.find(g => g.id === id) : undefined
        if (existing) {
          existing.name = input.name.trim()
          existing.quantity = input.quantity.trim()
          existing.category = input.category
          existing.checked = input.checked
        } else {
          id = genId('grc')
          d.groceryList.unshift({
            id,
            name: input.name.trim(),
            quantity: input.quantity.trim(),
            category: input.category || 'Staples',
            checked: input.checked,
            createdAt: Date.now(),
          })
        }
      })
      return id
    },

    toggleGroceryItem(itemId) {
      get().mutateDb(d => {
        const item = d.groceryList.find(g => g.id === itemId)
        if (item) item.checked = !item.checked
      })
    },

    deleteGroceryItem(itemId) {
      get().mutateDb(d => {
        d.groceryList = d.groceryList.filter(g => g.id !== itemId)
      })
    },

    clearCheckedGroceries() {
      get().mutateDb(d => {
        d.groceryList = d.groceryList.filter(g => !g.checked)
      })
    },

    /* ---------------- Learning ---------------- */
    saveSubject(sub) {
      let id = sub.id ?? ''
      get().mutateDb(d => {
        const existing = id ? d.subjects.find(s => s.id === id) : undefined
        if (existing) {
          existing.name = sub.name.trim()
          existing.category = sub.category
          existing.color = sub.color
          existing.targetHoursPerWeek = sub.targetHoursPerWeek
        } else {
          id = genId('sub')
          d.subjects.push({
            id,
            name: sub.name.trim(),
            category: sub.category,
            color: sub.color,
            targetHoursPerWeek: sub.targetHoursPerWeek,
            createdAt: Date.now(),
          })
        }
      })
      return id
    },

    deleteSubject(subjectId) {
      get().mutateDb(d => {
        d.subjects = d.subjects.filter(s => s.id !== subjectId)
        d.courses = d.courses.filter(c => c.subjectId !== subjectId)
        d.studySessions = d.studySessions.filter(s => s.subjectId !== subjectId)
        d.studyNotes = d.studyNotes.filter(n => n.subjectId !== subjectId)
      })
    },

    saveCourse(course) {
      let id = course.id ?? ''
      get().mutateDb(d => {
        const existing = id ? d.courses.find(c => c.id === id) : undefined
        if (existing) {
          existing.subjectId = course.subjectId
          existing.title = course.title.trim()
          existing.provider = course.provider
          existing.totalModules = Math.max(1, course.totalModules)
          existing.completedModules = Math.min(Math.max(0, course.completedModules), Math.max(1, course.totalModules))
          existing.status = existing.completedModules >= existing.totalModules ? 'completed' : course.status
        } else {
          id = genId('crs')
          d.courses.unshift({
            id,
            subjectId: course.subjectId,
            title: course.title.trim(),
            provider: course.provider,
            totalModules: Math.max(1, course.totalModules),
            completedModules: Math.max(0, course.completedModules),
            status: course.status,
          })
        }
      })
      return id
    },

    deleteCourse(courseId) {
      get().mutateDb(d => {
        d.courses = d.courses.filter(c => c.id !== courseId)
      })
    },

    addStudySession(sess) {
      const id = genId('sts')
      get().mutateDb(d => {
        d.studySessions.unshift({
          ...sess,
          id,
          durationMinutes: Math.max(1, Math.round(sess.durationMinutes)),
          createdAt: Date.now(),
        })
      })
      return id
    },

    deleteStudySession(sessionId) {
      get().mutateDb(d => {
        d.studySessions = d.studySessions.filter(s => s.id !== sessionId)
      })
    },

    saveStudyNote(note) {
      let id = note.id ?? ''
      get().mutateDb(d => {
        const existing = id ? d.studyNotes.find(n => n.id === id) : undefined
        if (existing) {
          existing.subjectId = note.subjectId
          existing.title = note.title.trim()
          existing.content = note.content
          existing.tags = note.tags
          existing.updatedAt = Date.now()
        } else {
          id = genId('snt')
          d.studyNotes.unshift({
            id,
            subjectId: note.subjectId,
            title: note.title.trim(),
            content: note.content,
            tags: note.tags,
            updatedAt: Date.now(),
          })
        }
      })
      return id
    },

    deleteStudyNote(noteId) {
      get().mutateDb(d => {
        d.studyNotes = d.studyNotes.filter(n => n.id !== noteId)
      })
    },

    saveLearningResource(input) {
      let id = input.id ?? ''
      get().mutateDb(d => {
        const existing = id ? d.learningResources.find(r => r.id === id) : undefined
        if (existing) {
          existing.subjectId = input.subjectId
          existing.courseId = input.courseId
          existing.title = input.title.trim()
          existing.kind = input.kind
          existing.reference = input.reference.trim()
          existing.completed = input.completed
        } else {
          id = genId('lrs')
          d.learningResources.unshift({
            id,
            subjectId: input.subjectId,
            courseId: input.courseId,
            title: input.title.trim(),
            kind: input.kind,
            reference: input.reference.trim(),
            completed: input.completed,
            createdAt: Date.now(),
          })
        }
      })
      return id
    },

    toggleLearningResource(resId) {
      get().mutateDb(d => {
        const r = d.learningResources.find(x => x.id === resId)
        if (r) r.completed = !r.completed
      })
    },

    deleteLearningResource(resId) {
      get().mutateDb(d => {
        d.learningResources = d.learningResources.filter(x => x.id !== resId)
      })
    },

    setStudyDailyGoalMin(minutes) {
      get().mutateDb(d => {
        d.studyDailyGoalMin = Math.max(10, Math.min(720, Math.round(minutes)))
      })
    },

    /* ---------------- Journal ---------------- */
    saveJournalEntry(entry) {
      let id = entry.id ?? ''
      get().mutateDb(d => {
        const existing = id ? d.journalEntries.find(j => j.id === id) : undefined
        if (existing) {
          existing.date = entry.date
          existing.title = entry.title.trim()
          existing.content = entry.content
          existing.mood = entry.mood
          existing.energy = entry.energy
          existing.tags = entry.tags
          existing.updatedAt = Date.now()
        } else {
          id = genId('jrn')
          const now = Date.now()
          d.journalEntries.unshift({
            id,
            date: entry.date,
            title: entry.title.trim(),
            content: entry.content,
            mood: entry.mood,
            energy: entry.energy,
            tags: entry.tags,
            createdAt: now,
            updatedAt: now,
          })
        }
      })
      return id
    },

    deleteJournalEntry(entryId) {
      get().mutateDb(d => {
        d.journalEntries = d.journalEntries.filter(j => j.id !== entryId)
      })
    },

    /* ---------------- Memories & Journey ---------------- */
    saveMemory(mem) {
      let id = mem.id ?? ''
      get().mutateDb(d => {
        const existing = id ? d.memories.find(m => m.id === id) : undefined
        if (existing) {
          existing.date = mem.date
          existing.title = mem.title.trim()
          existing.description = mem.description
          existing.kind = mem.kind
          existing.tags = mem.tags
          existing.photoIds = mem.photoIds
          existing.locationName = mem.locationName
          existing.lat = mem.lat
          existing.lng = mem.lng
          existing.rideStats = mem.rideStats
        } else {
          id = genId('mem')
          d.memories.unshift({
            id,
            date: mem.date,
            title: mem.title.trim(),
            description: mem.description,
            kind: mem.kind,
            tags: mem.tags,
            photoIds: mem.photoIds,
            locationName: mem.locationName,
            lat: mem.lat,
            lng: mem.lng,
            rideStats: mem.rideStats,
            createdAt: Date.now(),
          })
        }
      })
      return id
    },

    async deleteMemory(memoryId) {
      const mem = get().db.memories.find(m => m.id === memoryId)
      if (mem) {
        for (const pid of mem.photoIds) {
          await deleteMemoryPhoto(pid)
        }
      }
      get().mutateDb(d => {
        d.memories = d.memories.filter(m => m.id !== memoryId)
      })
    },

    /* ---------------- Network ---------------- */
    saveContact(contact) {
      let id = contact.id ?? ''
      get().mutateDb(d => {
        const existing = id ? d.contacts.find(c => c.id === id) : undefined
        if (existing) {
          existing.name = contact.name.trim()
          existing.category = contact.category
          existing.groupId = contact.groupId ?? existing.groupId ?? null
          existing.starred = contact.starred
          existing.phone = contact.phone
          existing.email = contact.email
          existing.handle = contact.handle
          existing.birthday = contact.birthday
          existing.notes = contact.notes
          existing.lastContactedDate = contact.lastContactedDate
          existing.followUpDate = contact.followUpDate
          if (contact.interactions) existing.interactions = contact.interactions
        } else {
          id = genId('cnt')
          d.contacts.unshift({
            id,
            name: contact.name.trim(),
            category: contact.category,
            groupId: contact.groupId ?? null,
            starred: contact.starred,
            phone: contact.phone,
            email: contact.email,
            handle: contact.handle,
            birthday: contact.birthday,
            notes: contact.notes,
            lastContactedDate: contact.lastContactedDate,
            followUpDate: contact.followUpDate,
            interactions: contact.interactions ?? [],
            createdAt: Date.now(),
          })
        }
      })
      return id
    },

    markContactedToday(contactId, nextFollowUpIso = null, summary = 'Checked in') {
      get().mutateDb(d => {
        const c = d.contacts.find(x => x.id === contactId)
        if (!c) return
        const today = getTodayIso()
        c.lastContactedDate = today
        c.followUpDate = nextFollowUpIso
        if (!Array.isArray(c.interactions)) c.interactions = []
        c.interactions.unshift({
          id: genId('int'),
          date: today,
          summary: summary.trim() || 'Checked in',
        })
      })
    },

    deleteContact(contactId) {
      get().mutateDb(d => {
        d.contacts = d.contacts.filter(c => c.id !== contactId)
      })
    },

    saveNetworkGroup(input) {
      let id = input.id ?? ''
      get().mutateDb(d => {
        const existing = id ? d.networkGroups.find(g => g.id === id) : undefined
        if (existing) {
          existing.name = input.name.trim()
          existing.category = input.category
          existing.subtitle = input.subtitle.trim()
          existing.color = input.color
        } else {
          id = genId('grp')
          d.networkGroups.push({
            id,
            name: input.name.trim(),
            category: input.category,
            subtitle: input.subtitle.trim(),
            color: input.color,
            createdAt: Date.now(),
          })
        }
      })
      return id
    },

    deleteNetworkGroup(groupId) {
      get().mutateDb(d => {
        d.networkGroups = d.networkGroups.filter(g => g.id !== groupId)
        for (const c of d.contacts) {
          if (c.groupId === groupId) c.groupId = null
        }
      })
    },

    /* ---------------- Calendar Reminders & Daily Focus ---------------- */
    saveReminder(rem) {
      let id = rem.id ?? ''
      get().mutateDb(d => {
        const existing = id ? d.reminders.find(r => r.id === id) : undefined
        if (existing) {
          existing.date = rem.date
          existing.time = rem.time
          existing.title = rem.title.trim()
          existing.category = rem.category
          existing.done = rem.done
        } else {
          id = genId('rem')
          d.reminders.push({
            id,
            date: rem.date,
            time: rem.time,
            title: rem.title.trim(),
            category: rem.category,
            done: rem.done,
          })
        }
      })
      return id
    },

    toggleReminder(remId) {
      get().mutateDb(d => {
        const r = d.reminders.find(x => x.id === remId)
        if (r) r.done = !r.done
      })
    },

    deleteReminder(remId) {
      get().mutateDb(d => {
        d.reminders = d.reminders.filter(r => r.id !== remId)
      })
    },

    updateDailyFocus(dateIso, updater) {
      get().mutateDb(d => {
        const cur = d.dailyFocus[dateIso] ?? emptyDailyFocus(dateIso)
        d.dailyFocus[dateIso] = updater(cur)
      })
    },

    /* ---------------- Backup, Export & Restore ---------------- */
    async buildMasterBackup(openGymState) {
      const db = get().db
      const bodyPhotoIds = db.bodyLogs.flatMap(b => [b.frontPhotoId, b.sidePhotoId, b.backPhotoId]).filter(
        (p): p is string => Boolean(p)
      )
      const calPhotoIds = [
        db.character.photoCalibration.frontPhotoId,
        db.character.photoCalibration.sidePhotoId,
        db.character.photoCalibration.backPhotoId,
      ].filter((p): p is string => Boolean(p))
      const allPhotoIds = [...db.memories.flatMap(m => m.photoIds), ...bodyPhotoIds, ...calPhotoIds]
      const photos = await exportAllPhotos(allPhotoIds)
      return {
        schema: 'aether.master.backup.v1',
        exportedAt: new Date().toISOString(),
        aetherLife: db,
        photos,
        openGym: openGymState,
      }
    },

    async restoreMasterBackup(payload) {
      if (!payload || typeof payload !== 'object' || !payload.aetherLife) {
        throw new Error('Invalid AETHER backup file format')
      }
      if (payload.photos && typeof payload.photos === 'object') {
        for (const [pid, dataUrl] of Object.entries(payload.photos)) {
          if (typeof dataUrl === 'string') {
            await saveMemoryPhoto(pid, dataUrl)
          }
        }
      }
      const next = hydrateStateWithDefaults(payload.aetherLife)
      next.updatedAt = Date.now()
      set({
        db: next,
        locked: false,
      })
      saveLocalSync(next)
      await saveIdbState(next)
      await saveNativeAetherFile(next)
    },

    async exportCsvReport(kind) {
      const db = get().db
      const cur = db.profile.currency
      const stamp = getTodayIso()
      if (kind === 'finance') {
        const csv = buildCsv(
          ['Date', 'Type', 'Category', 'Title', `Amount (${cur})`, 'MinorUnits', 'Recurring', 'Note'],
          db.transactions.map(t => [
            t.date,
            t.kind,
            t.category,
            t.title,
            minorToMajorString(t.amountMinor, cur),
            t.amountMinor,
            t.recurring,
            t.note,
          ])
        )
        await exportTextFile(`aether-finance-${stamp}.csv`, csv, 'text/csv;charset=utf-8')
      } else if (kind === 'habits') {
        const rows: Array<Array<unknown>> = []
        for (const h of db.habits) {
          for (const [date, status] of Object.entries(h.logs)) {
            rows.push([date, h.title, h.category, h.frequency, status])
          }
        }
        rows.sort((a, b) => String(b[0]).localeCompare(String(a[0])))
        const csv = buildCsv(['Date', 'Habit', 'Category', 'Frequency', 'Status'], rows)
        await exportTextFile(`aether-habits-${stamp}.csv`, csv, 'text/csv;charset=utf-8')
      } else if (kind === 'tasks') {
        const csv = buildCsv(
          ['Title', 'Category', 'Priority', 'DueDate', 'DueTime', 'Completed', 'Recurring', 'Notes'],
          db.tasks.map(t => [
            t.title,
            t.category,
            t.priority.toUpperCase(),
            t.dueDate ?? '',
            t.dueTime ?? '',
            t.completed ? 'Yes' : 'No',
            t.recurring,
            t.notes,
          ])
        )
        await exportTextFile(`aether-tasks-${stamp}.csv`, csv, 'text/csv;charset=utf-8')
      } else if (kind === 'nutrition') {
        const csv = buildCsv(
          ['Date', 'Meal', 'Food', 'Servings', 'Calories', 'Protein_g', 'Carbs_g', 'Fat_g'],
          db.mealLogs.map(m => [
            m.date,
            m.mealType,
            m.name,
            m.servings,
            m.calories,
            m.proteinG,
            m.carbsG,
            m.fatG,
          ])
        )
        await exportTextFile(`aether-nutrition-${stamp}.csv`, csv, 'text/csv;charset=utf-8')
      } else if (kind === 'body') {
        const csv = buildCsv(
          ['Date', 'Weight_kg', 'BodyFat_%', 'Waist_cm', 'Chest_cm', 'Arm_cm', 'Thigh_cm', 'Sleep_h', 'Notes'],
          db.bodyLogs.map(b => [
            b.date,
            b.weightKg,
            b.bodyFatPct ?? '',
            b.waistCm ?? '',
            b.chestCm ?? '',
            b.armCm ?? '',
            b.thighCm ?? '',
            b.sleepHours ?? '',
            b.notes,
          ])
        )
        await exportTextFile(`aether-body-progress-${stamp}.csv`, csv, 'text/csv;charset=utf-8')
      } else if (kind === 'wealth') {
        const rows: Array<Array<unknown>> = [
          ...db.wealth.accounts.map(a => ['Account', a.name, a.accountType, minorToMajorString(a.balanceMinor, cur)]),
          ...db.wealth.investments.map(i => ['Investment', i.name, i.assetClass, minorToMajorString(i.currentValueMinor, cur)]),
          ...db.wealth.liabilities.map(l => ['Liability', l.name, l.category, `-${minorToMajorString(l.remainingMinor, cur)}`]),
        ]
        const csv = buildCsv(['Section', 'Name', 'Category', `Value (${cur})`], rows)
        await exportTextFile(`aether-wealth-${stamp}.csv`, csv, 'text/csv;charset=utf-8')
      }
    },

    async resetAetherData() {
      const fresh = createInitialAetherState()
      fresh.updatedAt = Date.now()
      set({ db: fresh, locked: false })
      saveLocalSync(fresh)
      await saveIdbState(fresh)
      await saveNativeAetherFile(fresh)
    },
  }
})
