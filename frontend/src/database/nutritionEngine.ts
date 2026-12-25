import { BUILTIN_FOOD_DATABASE } from './foodCatalog.ts'
import { clampHeightCm, clampWeightKg } from './physiqueEngine.ts'
import type {
  FoodItem,
  NutritionTargets,
  SavedMealTemplate,
  TdeeActivityLevel,
  TdeeGoalMode,
  TdeeProfileConfig,
  TdeeSex,
} from './types.ts'

export const ACTIVITY_MULTIPLIERS: Record<TdeeActivityLevel, { factor: number; label: string }> = {
  sedentary: { factor: 1.2, label: 'Sedentary (Desk / <3k steps)' },
  light: { factor: 1.375, label: 'Lightly Active (1–2 workouts/wk)' },
  moderate: { factor: 1.55, label: 'Moderately Active (3–4 workouts/wk)' },
  active: { factor: 1.725, label: 'Very Active (5–6 workouts/wk)' },
  athlete: { factor: 1.9, label: 'Athlete (Daily intense training)' },
}

export const GOAL_MODE_META: Record<
  TdeeGoalMode,
  { kcalDelta: number; proteinPerKg: number; fatPerKg: number; label: string }
> = {
  cut: { kcalDelta: -450, proteinPerKg: 2.1, fatPerKg: 0.8, label: 'Fat Loss Cut (-450 kcal)' },
  recomp: { kcalDelta: -150, proteinPerKg: 2.0, fatPerKg: 0.85, label: 'Body Recomp (-150 kcal)' },
  maintain: { kcalDelta: 0, proteinPerKg: 1.8, fatPerKg: 0.9, label: 'Maintenance (TDEE)' },
  lean_bulk: { kcalDelta: 280, proteinPerKg: 1.9, fatPerKg: 0.95, label: 'Lean Muscle Bulk (+280 kcal)' },
}

export interface TdeeCalculationResult {
  bmr: number
  tdee: number
  targetCalories: number
  proteinG: number
  carbsG: number
  fatG: number
  fiberG: number
  waterMl: number
  config: TdeeProfileConfig
}

export function inferActivityFromWorkoutFreq(workoutFreqTarget: number): TdeeActivityLevel {
  if (workoutFreqTarget >= 6) return 'active'
  if (workoutFreqTarget >= 3) return 'moderate'
  if (workoutFreqTarget >= 1) return 'light'
  return 'sedentary'
}

/**
 * Mifflin-St Jeor BMR & TDEE + Evidence-Based Macro & Hydration Targets.
 */
export function calculateTdeeAndMacros(input: {
  weightKg: number
  heightCm: number
  age: number
  sex: TdeeSex
  activityLevel: TdeeActivityLevel
  goalMode: TdeeGoalMode
}): TdeeCalculationResult {
  const w = clampWeightKg(input.weightKg, 74)
  const h = clampHeightCm(input.heightCm, 175)
  const age = Math.max(13, Math.min(95, Math.round(Number.isFinite(input.age) ? input.age : 22)))
  const sex: TdeeSex = input.sex === 'female' ? 'female' : 'male'
  const activityLevel: TdeeActivityLevel = ACTIVITY_MULTIPLIERS[input.activityLevel] ? input.activityLevel : 'moderate'
  const goalMode: TdeeGoalMode = GOAL_MODE_META[input.goalMode] ? input.goalMode : 'recomp'

  const sexOffset = sex === 'male' ? 5 : -161
  const bmr = Math.round(10 * w + 6.25 * h - 5 * age + sexOffset)
  const tdee = Math.round(bmr * ACTIVITY_MULTIPLIERS[activityLevel].factor)

  const goal = GOAL_MODE_META[goalMode]
  const minSafeKcal = sex === 'male' ? 1400 : 1200
  const targetCalories = Math.max(minSafeKcal, tdee + goal.kcalDelta)

  const proteinG = Math.round(w * goal.proteinPerKg)
  const fatG = Math.max(35, Math.round(w * goal.fatPerKg))
  const remainingKcal = Math.max(160, targetCalories - proteinG * 4 - fatG * 9)
  const carbsG = Math.round(remainingKcal / 4)
  const fiberG = Math.max(22, Math.round((targetCalories / 1000) * 14))
  const workoutWaterBonus = activityLevel === 'athlete' ? 900 : activityLevel === 'active' ? 650 : activityLevel === 'moderate' ? 450 : 200
  const waterMl = Math.round((w * 35 + workoutWaterBonus) / 100) * 100

  return {
    bmr,
    tdee,
    targetCalories,
    proteinG,
    carbsG,
    fatG,
    fiberG,
    waterMl,
    config: { age, sex, activityLevel, goalMode },
  }
}

export function toNutritionTargets(calc: TdeeCalculationResult): NutritionTargets {
  return {
    calories: calc.targetCalories,
    proteinG: calc.proteinG,
    carbsG: calc.carbsG,
    fatG: calc.fatG,
    waterMl: calc.waterMl,
    fiberG: calc.fiberG,
    tdeeConfig: calc.config,
  }
}

/**
 * Scales a FoodItem cleanly by either serving count (e.g. 1.5x) or exact gram weight (e.g. 200g).
 */
export function scaleFoodNutrients(
  food: FoodItem,
  mode: 'servings' | 'grams',
  rawAmount: number
): {
  servings: number
  grams: number
  calories: number
  proteinG: number
  carbsG: number
  fatG: number
  fiberG: number
} {
  const baseGrams = food.baseGrams && food.baseGrams > 0 ? food.baseGrams : 100
  const safeAmt = Number.isFinite(rawAmount) && rawAmount > 0 ? rawAmount : mode === 'grams' ? baseGrams : 1
  const multiplier = mode === 'grams' ? safeAmt / baseGrams : safeAmt
  const servings = Math.round(multiplier * 100) / 100
  const grams = Math.round(baseGrams * multiplier)

  return {
    servings,
    grams,
    calories: Math.round(food.calories * multiplier),
    proteinG: Math.round(food.proteinG * multiplier * 10) / 10,
    carbsG: Math.round(food.carbsG * multiplier * 10) / 10,
    fatG: Math.round(food.fatG * multiplier * 10) / 10,
    fiberG: Math.round((food.fiberG ?? 0) * multiplier * 10) / 10,
  }
}

export function summarizeMealTemplate(tpl: SavedMealTemplate): {
  calories: number
  proteinG: number
  carbsG: number
  fatG: number
  fiberG: number
} {
  let calories = 0
  let proteinG = 0
  let carbsG = 0
  let fatG = 0
  let fiberG = 0
  for (const item of tpl.items) {
    calories += item.calories
    proteinG += item.proteinG
    carbsG += item.carbsG
    fatG += item.fatG
    fiberG += item.fiberG ?? 0
  }
  return {
    calories: Math.round(calories),
    proteinG: Math.round(proteinG * 10) / 10,
    carbsG: Math.round(carbsG * 10) / 10,
    fatG: Math.round(fatG * 10) / 10,
    fiberG: Math.round(fiberG * 10) / 10,
  }
}

export interface BarcodeLookupOutcome {
  status: 'found_local' | 'found_online' | 'not_found' | 'offline'
  barcode: string
  food?: FoodItem
}

/**
 * Offline-first Barcode Lookup:
 * 1. Checks user's saved customFoods and BUILTIN_FOOD_DATABASE locally first.
 * 2. Optionally queries OpenFoodFacts v2 API when online (`allowOnline = true`).
 * 3. Gracefully falls back to offline custom food creation when offline or unindexed.
 */
export async function lookupFoodByBarcode(
  rawBarcode: string,
  customFoods: FoodItem[],
  options: { allowOnline?: boolean; fetchImpl?: typeof fetch } = {}
): Promise<BarcodeLookupOutcome> {
  const barcode = String(rawBarcode || '').replace(/[^0-9A-Za-z]/g, '').trim()
  if (!barcode) return { status: 'not_found', barcode: '' }

  const localPool = [...customFoods, ...BUILTIN_FOOD_DATABASE]
  const localHit = localPool.find(f => f.barcode && f.barcode === barcode)
  if (localHit) {
    return { status: 'found_local', barcode, food: localHit }
  }

  const allowOnline = options.allowOnline !== false
  const isOnline = typeof navigator === 'undefined' ? true : navigator.onLine !== false
  if (!allowOnline || !isOnline) {
    return { status: 'offline', barcode }
  }

  const fetchFn = options.fetchImpl ?? (typeof fetch !== 'undefined' ? fetch : undefined)
  if (!fetchFn) return { status: 'offline', barcode }

  const ctrl = typeof AbortController !== 'undefined' ? new AbortController() : null
  const timer = ctrl ? setTimeout(() => ctrl.abort(), 4500) : null
  try {
    const res = await fetchFn(
      `https://world.openfoodfacts.org/api/v2/product/${encodeURIComponent(barcode)}.json?fields=product_name,brands,serving_size,nutriments`,
      ctrl ? { signal: ctrl.signal } : undefined
    )
    if (!res.ok) return { status: 'not_found', barcode }
    const data = (await res.json()) as {
      status?: number
      product?: {
        product_name?: string
        brands?: string
        serving_size?: string
        nutriments?: Record<string, number | string | undefined>
      }
    }
    if (!data || data.status !== 1 || !data.product) {
      return { status: 'not_found', barcode }
    }
    const p = data.product
    const nut = p.nutriments ?? {}
    const num = (k: string): number => {
      const v = Number(nut[k])
      return Number.isFinite(v) && v >= 0 ? v : 0
    }
    const kcal100 = num('energy-kcal_100g') || Math.round(num('energy_100g') / 4.184)
    const prot100 = num('proteins_100g')
    const carb100 = num('carbohydrates_100g')
    const fat100 = num('fat_100g')
    const fib100 = num('fiber_100g')

    const rawName = [p.brands, p.product_name].filter(Boolean).join(' — ').trim() || `Scanned Food (${barcode})`
    const food: FoodItem = {
      id: `off-${barcode}`,
      name: rawName,
      servingLabel: p.serving_size ? `100g (Pack: ${p.serving_size})` : '100g',
      baseGrams: 100,
      calories: Math.round(kcal100),
      proteinG: Math.round(prot100 * 10) / 10,
      carbsG: Math.round(carb100 * 10) / 10,
      fatG: Math.round(fat100 * 10) / 10,
      fiberG: Math.round(fib100 * 10) / 10,
      barcode,
      isCustom: true,
    }
    return { status: 'found_online', barcode, food }
  } catch {
    return { status: 'offline', barcode }
  } finally {
    if (timer) clearTimeout(timer)
  }
}
