export type HabitCategory = 'morning' | 'gym' | 'study' | 'nutrition' | 'personal' | 'custom'
export type HabitFrequency = 'daily' | 'weekly' | 'custom'
export type HabitLogStatus = 'done' | 'missed'

export interface Habit {
  id: string
  title: string
  description: string
  category: HabitCategory
  frequency: HabitFrequency
  targetDaysPerWeek: number
  /** 0 = Sunday .. 6 = Saturday when frequency === 'custom' */
  customDays: number[]
  reminderTime: string | null
  color: string
  createdAt: number
  archived: boolean
  /** ISO date YYYY-MM-DD -> status */
  logs: Record<string, HabitLogStatus>
}

export type TaskPriority = 'p1' | 'p2' | 'p3' | 'p4'
export type RecurrenceRule = 'none' | 'daily' | 'weekly' | 'monthly'

export interface Subtask {
  id: string
  title: string
  done: boolean
}

export interface TaskItem {
  id: string
  title: string
  notes: string
  category: string
  priority: TaskPriority
  dueDate: string | null
  dueTime: string | null
  recurring: RecurrenceRule
  subtasks: Subtask[]
  completed: boolean
  completedAt: number | null
  linkedGoalId: string | null
  createdAt: number
}

export type GoalCategory = 'fitness' | 'financial' | 'academic' | 'career' | 'personal' | 'lifestyle'
export type GoalHorizon = 'short' | 'long'
export type GoalStatus = 'active' | 'completed' | 'paused'

export interface GoalMilestone {
  id: string
  title: string
  done: boolean
  targetDate: string | null
}

export interface GoalProgressEntry {
  id: string
  date: string
  progress: number
  note: string
}

export interface GoalItem {
  id: string
  title: string
  description: string
  category: GoalCategory
  horizon: GoalHorizon
  deadline: string
  status: GoalStatus
  manualProgress: number
  useTaskProgress: boolean
  milestones: GoalMilestone[]
  history: GoalProgressEntry[]
  reminderDate: string | null
  createdAt: number
}

export type CurrencyCode = 'INR' | 'USD' | 'EUR' | 'GBP' | 'JPY' | 'AED'

export interface FinanceTransaction {
  id: string
  kind: 'income' | 'expense' | 'transfer'
  /** Exact integer minor currency units (e.g. paise for INR, cents for USD; 1 unit for JPY) */
  amountMinor: number
  category: string
  title: string
  note: string
  date: string
  recurring: RecurrenceRule
  /** Optional linked liquid account whose balance updates automatically */
  accountId?: string | null
  /** Destination liquid account when kind === 'transfer' */
  toAccountId?: string | null
  createdAt: number
}

export interface MonthlyBudgetConfig {
  /** YYYY-MM */
  monthKey: string
  masterLimitMinor: number
  categoryLimitsMinor: Record<string, number>
  rolloverEnabled: boolean
}

export interface SavingsLedgerEntry {
  id: string
  date: string
  deltaMinor: number
  note: string
}

export interface SavingsGoal {
  id: string
  name: string
  isEmergencyFund: boolean
  targetMinor: number
  currentMinor: number
  deadline: string | null
  history: SavingsLedgerEntry[]
  createdAt: number
}

/* ---------------- Wealth & Portfolio Extensions (v2) ---------------- */

export type LiquidAccountType = 'bank' | 'cash' | 'wallet' | 'savings_acct'

export interface LiquidAccount {
  id: string
  name: string
  accountType: LiquidAccountType
  institution: string
  balanceMinor: number
  updatedAt: number
}

export type LiabilityCategory = 'loan' | 'credit_card' | 'mortgage' | 'personal' | 'other'

export interface LiabilityItem {
  id: string
  name: string
  category: LiabilityCategory
  principalMinor: number
  remainingMinor: number
  interestRatePct: number
  dueDay: number | null
  updatedAt: number
}

export type InvestmentAssetClass = 'stock' | 'mutual_fund' | 'etf' | 'fd' | 'other'

export interface InvestmentHolding {
  id: string
  name: string
  symbol: string
  assetClass: InvestmentAssetClass
  quantity: number
  buyPriceMinor: number
  investedMinor: number
  currentValueMinor: number
  updatedAt: number
  notes: string
}

export type BillCategory =
  | 'Rent'
  | 'Electricity'
  | 'Water'
  | 'Food'
  | 'Fuel'
  | 'Wi-Fi'
  | 'Bills'
  | 'Subscriptions'
  | 'Other'

export interface BillItem {
  id: string
  title: string
  category: BillCategory
  amountMinor: number
  dueDate: string
  recurrence: RecurrenceRule
  paid: boolean
  lastPaidDate: string | null
  autoLogExpense: boolean
}

export interface NetWorthSnapshot {
  date: string
  liquidMinor: number
  savingsGoalsMinor: number
  investmentsMinor: number
  totalAssetsMinor: number
  totalLiabilitiesMinor: number
  netWorthMinor: number
}

export interface WealthState {
  accounts: LiquidAccount[]
  liabilities: LiabilityItem[]
  investments: InvestmentHolding[]
  bills: BillItem[]
  netWorthHistory: NetWorthSnapshot[]
}

/* ---------------- Nutrition & Health ---------------- */

export type MealCategory = 'breakfast' | 'lunch' | 'dinner' | 'snacks'
export type FoodGroupCategory =
  | 'protein'
  | 'indian_main'
  | 'south_indian'
  | 'breakfast'
  | 'grains'
  | 'dairy'
  | 'fruits_nuts'
  | 'snacks'
  | 'drinks'

export interface FoodItem {
  id: string
  name: string
  servingLabel: string
  calories: number
  proteinG: number
  carbsG: number
  fatG: number
  isCustom: boolean
  category?: FoodGroupCategory
  baseGrams?: number
  fiberG?: number
  barcode?: string
  region?: 'indian' | 'global'
}

export interface MealEntry {
  id: string
  date: string
  mealType: MealCategory
  name: string
  servings: number
  calories: number
  proteinG: number
  carbsG: number
  fatG: number
  createdAt: number
  grams?: number
  fiberG?: number
  barcode?: string
}

export interface SavedMealTemplate {
  id: string
  name: string
  mealType: MealCategory
  description?: string
  isPreset?: boolean
  items: Array<{
    name: string
    calories: number
    proteinG: number
    carbsG: number
    fatG: number
    grams?: number
    fiberG?: number
  }>
}

export type TdeeSex = 'male' | 'female'
export type TdeeActivityLevel = 'sedentary' | 'light' | 'moderate' | 'active' | 'athlete'
export type TdeeGoalMode = 'cut' | 'recomp' | 'maintain' | 'lean_bulk'

export interface TdeeProfileConfig {
  age: number
  sex: TdeeSex
  activityLevel: TdeeActivityLevel
  goalMode: TdeeGoalMode
}

export interface NutritionTargets {
  calories: number
  proteinG: number
  carbsG: number
  fatG: number
  waterMl: number
  fiberG?: number
  tdeeConfig?: TdeeProfileConfig
}

export interface WeightEntry {
  date: string
  weightKg: number
  note: string
}

export interface GroceryItem {
  id: string
  name: string
  quantity: string
  category: string
  checked: boolean
  createdAt: number
}

/* ---------------- 3D Character & Body Progress (v2) ---------------- */

export type ExperienceLevel = 'beginner' | 'intermediate' | 'advanced' | 'elite'
export type PhysiqueCategory =
  | 'underweight_lean'
  | 'lean'
  | 'athletic'
  | 'muscular'
  | 'higher_bf'
  | 'muscular_higher_bf'
  | 'balanced'

export type HairStylePreset = 'short' | 'fade' | 'medium' | 'long' | 'bun' | 'bald'
export type FaceStylePreset = 'sharp' | 'balanced' | 'relaxed'
export type OutfitPreset = 'athletic' | 'streetwear' | 'tactical' | 'monarch_armor'
export type AccessoryPreset = 'none' | 'visor' | 'headband' | 'cape' | 'wrist_wraps'
export type AvatarAestheticMode = 'realistic' | 'stylized'
export type EvolutionFormId =
  | 'initiate'
  | 'initiate_hunter'
  | 'vanguard'
  | 'arcane_knight'
  | 'crusader'
  | 'paladin'
  | 'shadow_rogue'
  | 'dark_sovereign'
  | 'abyss_knight'
  | 'death_warden'
  | 'void_reaper'
  | 'eternal_monarch'
  | 'celestial_warrior'
  | 'godslayer'
  | 'divine_emperor'
  | 'transcendent'
  | 'aether_ascendant'
export type RpgCharacterClass = EvolutionFormId

export interface StrengthStats {
  benchKg: number
  squatKg: number
  deadliftKg: number
  ohpKg: number
}

export interface BodyMeasurements {
  waistCm: number | null
  chestCm: number | null
  armCm: number | null
  thighCm: number | null
  shoulderCm: number | null
}

export interface SilhouetteMetrics {
  shoulderToWaistRatio: number
  torsoFillRatio: number
  aspectRatio: number
  analyzedAt: number
}

export interface CharacterAppearance {
  skinTone: string
  hairStyle: HairStylePreset
  hairColor: string
  faceStyle: FaceStylePreset
  outfit: OutfitPreset
  accessory: AccessoryPreset
  auraColor: string
  aestheticMode: AvatarAestheticMode
  rpgClass?: RpgCharacterClass
  showHelmet?: boolean
  showWeapon?: boolean
  showShield?: boolean
  showCloak?: boolean
}

export interface PhotoCalibrationState {
  frontPhotoId: string | null
  sidePhotoId: string | null
  backPhotoId: string | null
  silhouetteMetrics: SilhouetteMetrics | null
  estimatedCategory: PhysiqueCategory | null
  manualOverrideCategory: PhysiqueCategory | null
  approved: boolean
  externalAnalysisConsent: boolean
}

export interface CharacterProfile {
  displayName: string
  heightCm: number
  weightKg: number
  startingWeightKg: number | null
  targetWeightKg: number | null
  bodyFatPct: number | null
  experienceLevel: ExperienceLevel
  workoutFreqTarget: number
  strengthStats: StrengthStats
  measurements: BodyMeasurements
  appearance: CharacterAppearance
  photoCalibration: PhotoCalibrationState
  unlockedCosmetics: string[]
  onboardingCompleted: boolean
  formId?: EvolutionFormId
  unlockedForms?: EvolutionFormId[]
  equipped?: {
    armorId: string
    weaponId: string
    outfitId: string
  }
}

export interface BodyMeasurementLog {
  id: string
  date: string
  weightKg: number
  bodyFatPct: number | null
  waistCm: number | null
  chestCm: number | null
  armCm: number | null
  thighCm: number | null
  shoulderCm: number | null
  sleepHours: number | null
  frontPhotoId: string | null
  sidePhotoId: string | null
  backPhotoId: string | null
  notes: string
  createdAt: number
}

/* ---------------- RPG Engine, Quests, Streaks & Rewards (v2) ---------------- */

export type RpgAttributeKey = 'STR' | 'DEX' | 'INT' | 'VIT' | 'WLT' | 'FOC'
export type XpSourceType = 'verified' | 'auto' | 'self_reported'
export type RpgRankTier = 'E' | 'D' | 'C' | 'B' | 'A' | 'S' | 'SS' | 'SSS' | 'EX' | 'MONARCH'

export interface XpEvent {
  id: string
  dedupeKey: string
  timestamp: number
  date: string
  deltaXp: number
  attribute: RpgAttributeKey
  sourceType: XpSourceType
  category: string
  reason: string
}

export interface XpConfig {
  habitBaseXp: number
  taskBaseXp: number
  workoutBaseXp: number
  studyPer30MinXp: number
  goalMilestoneXp: number
  savingsDepositXp: number
  healthCheckinXp: number
  dailyXpCap: number
  negativeXpEnabled: boolean
  missedHabitPenaltyXp: number
  failedQuestPenaltyXp: number
  brokenStreakPenaltyXp: number
  junkFoodPenaltyXp: number
  missedGoalPenaltyXp: number
}

export interface AttributeSnapshot {
  date: string
  STR: number
  DEX: number
  INT: number
  VIT: number
  WLT: number
  FOC: number
  level: number
  totalXp: number
}

export interface AchievementItem {
  id: string
  code: string
  title: string
  description: string
  attribute: RpgAttributeKey
  xpReward: number
  unlockedAt: string | null
}

export type QuestDifficulty = 'easy' | 'medium' | 'hard' | 'epic'
export type QuestScope = 'daily' | 'weekly' | 'main' | 'side' | 'milestone'
export type QuestDomain = 'habit' | 'task' | 'fitness' | 'learning' | 'finance' | 'goal' | 'nutrition'
export type QuestStatus = 'active' | 'completed' | 'claimed' | 'missed'

export interface QuestItem {
  id: string
  dedupeKey: string
  scope: QuestScope
  domain: QuestDomain
  title: string
  description: string
  sourceRefId: string
  difficulty: QuestDifficulty
  xpReward: number
  attribute: RpgAttributeKey
  targetValue: number
  currentValue: number
  status: QuestStatus
  dueDate: string
  createdDate: string
  streakContribution: boolean
}

export type StreakFreezePolicy = 'none' | 'gentle' | 'generous'

export interface StreakConfig {
  policy: StreakFreezePolicy
  freezesAvailable: number
  freezesUsedDates: string[]
  /** Rest, illness, or schedule-change days exempt from negative XP and streak breaks */
  excusedDates: string[]
}

export type RewardCategory = 'food' | 'entertainment' | 'gaming' | 'shopping' | 'activity' | 'custom'
export type RewardUnlockType = 'xp' | 'weight_delta' | 'savings_milestone' | 'streak' | 'achievement'

export interface RewardRedemption {
  id: string
  date: string
  note: string
  xpSpent: number
}

export interface RewardItem {
  id: string
  title: string
  description: string
  category: RewardCategory
  unlockType: RewardUnlockType
  xpCost: number
  /** Negative means weight loss (e.g. -5 for losing 5 kg), positive means lean gain */
  targetWeightDeltaKg: number | null
  approvedStartingWeightKg: number | null
  targetSavingsMinor: number | null
  targetStreakDays: number | null
  achievementCode: string | null
  enabled: boolean
  guardrailNote: string
  redemptions: RewardRedemption[]
  createdAt: number
}

export interface BattleMatchRecord {
  id: string
  date: string
  opponentName: string
  opponentRank: RpgRankTier
  opponentClass: RpgCharacterClass
  playerPower: number
  opponentPower: number
  outcome: 'victory' | 'defeat' | 'escaped'
  turns: number
}

export interface RpgState {
  xpLedger: XpEvent[]
  xpConfig: XpConfig
  attributeHistory: AttributeSnapshot[]
  achievements: AchievementItem[]
  quests: QuestItem[]
  streakConfig: StreakConfig
  rewards: RewardItem[]
  lastSyncedGymIds: string[]
  battleHistory?: BattleMatchRecord[]
}

/* ---------------- Learning, Journal, Memories, Network, Calendar ---------------- */

export type SubjectCategory = 'academic' | 'technical' | 'language' | 'creative' | 'other'

export interface SubjectItem {
  id: string
  name: string
  category: SubjectCategory
  color: string
  targetHoursPerWeek: number
  createdAt: number
}

export interface CourseItem {
  id: string
  subjectId: string
  title: string
  provider: string
  totalModules: number
  completedModules: number
  status: 'active' | 'completed' | 'queued'
}

export interface StudySession {
  id: string
  subjectId: string
  courseId: string | null
  date: string
  durationMinutes: number
  topic: string
  notes: string
  fromPomodoro: boolean
  createdAt: number
}

export interface StudyNote {
  id: string
  subjectId: string
  title: string
  content: string
  tags: string[]
  updatedAt: number
}

export type LearningResourceKind = 'article' | 'video' | 'book' | 'problem_set' | 'doc'

export interface LearningResource {
  id: string
  subjectId: string
  courseId: string | null
  title: string
  kind: LearningResourceKind
  reference: string
  completed: boolean
  createdAt: number
}

export type MoodLevel = 1 | 2 | 3 | 4 | 5

export interface JournalEntry {
  id: string
  date: string
  title: string
  content: string
  mood: MoodLevel
  energy: MoodLevel
  tags: string[]
  createdAt: number
  updatedAt: number
}

export interface RideMetadata {
  vehicle: string
  startPoint: string
  endPoint: string
  distanceKm: number
  durationMin: number
}

export interface MemoryItem {
  id: string
  date: string
  title: string
  description: string
  kind: 'memory' | 'journey' | 'ride'
  tags: string[]
  /** Keys stored in local IndexedDB/Filesystem photo vault */
  photoIds: string[]
  locationName: string
  lat: number | null
  lng: number | null
  rideStats: RideMetadata | null
  createdAt: number
}

export type ContactCategory = 'family' | 'friend' | 'mentor' | 'colleague' | 'fitness' | 'other'
export type NetworkGroupCategory = 'inner_circle' | 'college' | 'gym' | 'mentors' | 'teams' | 'communities'

export interface NetworkGroup {
  id: string
  name: string
  category: NetworkGroupCategory
  subtitle: string
  color: string
  createdAt: number
}

export interface ContactInteraction {
  id: string
  date: string
  summary: string
}

export interface ContactItem {
  id: string
  name: string
  category: ContactCategory
  groupId?: string | null
  starred: boolean
  phone: string
  email: string
  handle: string
  /** YYYY-MM-DD or MM-DD */
  birthday: string | null
  notes: string
  lastContactedDate: string | null
  followUpDate: string | null
  interactions?: ContactInteraction[]
  createdAt: number
}

export interface CalendarReminder {
  id: string
  date: string
  time: string | null
  title: string
  category: string
  done: boolean
}

export interface FocusPrioritySlot {
  id: string
  text: string
  linkedTaskId: string | null
  done: boolean
}

export interface DailyFocusPlan {
  date: string
  priorities: FocusPrioritySlot[]
  dailyGoalText: string
  dailyGoalDone: boolean
  focusMinutesLogged: number
}

export interface LifeScoreWeights {
  habits: number
  tasks: number
  fitness: number
  learning: number
  finance: number
  goals: number
}

export type AetherAccentPreset = 'violet' | 'electric' | 'emerald' | 'silver' | 'amber' | 'rose'

export interface AetherProfile {
  name: string
  tagline: string
  currency: CurrencyCode
  auraAccent: AetherAccentPreset
  customAccentHex: string | null
  pinHash: string | null
  lockEnabled: boolean
  notificationsEnabled: boolean
  dailyBriefingTime: string
  hydrationReminder: boolean
  lifeScoreWeights: LifeScoreWeights
  enabledModules?: Record<string, boolean>
}

export interface AetherDatabaseState {
  version: number
  updatedAt: number
  profile: AetherProfile
  character: CharacterProfile
  bodyLogs: BodyMeasurementLog[]
  rpg: RpgState
  wealth: WealthState
  habits: Habit[]
  tasks: TaskItem[]
  goals: GoalItem[]
  transactions: FinanceTransaction[]
  budgets: Record<string, MonthlyBudgetConfig>
  savings: SavingsGoal[]
  customFoods: FoodItem[]
  savedMeals: SavedMealTemplate[]
  mealLogs: MealEntry[]
  groceryList: GroceryItem[]
  /** YYYY-MM-DD -> ml */
  waterLogs: Record<string, number>
  nutritionTargets: NutritionTargets
  weightLogs: WeightEntry[]
  subjects: SubjectItem[]
  courses: CourseItem[]
  studySessions: StudySession[]
  studyNotes: StudyNote[]
  learningResources: LearningResource[]
  studyDailyGoalMin: number
  journalEntries: JournalEntry[]
  memories: MemoryItem[]
  contacts: ContactItem[]
  networkGroups: NetworkGroup[]
  reminders: CalendarReminder[]
  dailyFocus: Record<string, DailyFocusPlan>
}
