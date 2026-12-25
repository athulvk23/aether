import { useMemo, useState } from 'react'
import { useAetherStore } from '../database/useAetherStore.ts'
import type {
  FoodItem,
  MealCategory,
  MealEntry,
  TdeeActivityLevel,
  TdeeGoalMode,
  TdeeSex,
} from '../database/types.ts'
import { analyzeNaturalMealQuery } from '../database/nutritionAnalyzer.ts'
import {
  BUILTIN_FOOD_DATABASE,
  BUILTIN_MEAL_PRESETS,
  FOOD_CATEGORY_LABELS,
} from '../database/foodCatalog.ts'
import {
  ACTIVITY_MULTIPLIERS,
  calculateTdeeAndMacros,
  GOAL_MODE_META,
  inferActivityFromWorkoutFreq,
  scaleFoodNutrients,
  summarizeMealTemplate,
  toNutritionTargets,
} from '../database/nutritionEngine.ts'
import { getTodayIso, isoDateOffset } from '../database/lifeScoreEngine.ts'
import { AetherIcon } from './AetherIcons.tsx'
import { OrbitalScoreRing } from './AetherCharts.tsx'
import { AetherModal, AetherPageHeader } from './AetherUI.tsx'
import { UnifiedMealComposerModal } from './UnifiedMealComposerModal.tsx'

const MEAL_SECTIONS: Array<{ key: MealCategory; label: string }> = [
  { key: 'breakfast', label: 'Meal 1 — Breakfast' },
  { key: 'lunch', label: 'Meal 2 — Lunch' },
  { key: 'dinner', label: 'Meal 3 — Dinner' },
  { key: 'snacks', label: 'Meal 4 — Snacks' },
]

export default function NutritionView() {
  const db = useAetherStore(s => s.db)
  const updateNutritionTargets = useAetherStore(s => s.updateNutritionTargets)
  const deleteMealEntry = useAetherStore(s => s.deleteMealEntry)
  const deleteCustomFood = useAetherStore(s => s.deleteCustomFood)
  const saveMealTemplate = useAetherStore(s => s.saveMealTemplate)
  const addMealEntry = useAetherStore(s => s.addMealEntry)
  const logSavedMealTemplate = useAetherStore(s => s.logSavedMealTemplate)
  const deleteMealTemplate = useAetherStore(s => s.deleteMealTemplate)
  const setWaterMl = useAetherStore(s => s.setWaterMl)
  const saveGroceryItem = useAetherStore(s => s.saveGroceryItem)
  const toggleGroceryItem = useAetherStore(s => s.toggleGroceryItem)
  const deleteGroceryItem = useAetherStore(s => s.deleteGroceryItem)
  const clearCheckedGroceries = useAetherStore(s => s.clearCheckedGroceries)

  const todayIso = getTodayIso()
  const [selectedDate, setSelectedDate] = useState(todayIso)
  const [tab, setTab] = useState<'meals' | 'recipes' | 'tdee' | 'foods' | 'grocery'>('meals')

  // Unified Meal Composer Modal
  const [composerOpen, setComposerOpen] = useState(false)
  const [composerTab, setComposerTab] = useState<'presets' | 'foods' | 'barcode' | 'custom'>('presets')
  const [activeMealType, setActiveMealType] = useState<MealCategory>('breakfast')
  const [editingEntry, setEditingEntry] = useState<MealEntry | null>(null)

  // Multi-Ingredient Recipe Builder Modal
  const [recipeModal, setRecipeModal] = useState(false)
  const [recName, setRecName] = useState('')
  const [recDesc, setRecDesc] = useState('')
  const [recMealType, setRecMealType] = useState<MealCategory>('lunch')
  const [recFoodSearch, setRecFoodSearch] = useState('')
  const [recDraftItems, setRecDraftItems] = useState<
    Array<{
      name: string
      grams: number
      calories: number
      proteinG: number
      carbsG: number
      fatG: number
      fiberG: number
    }>
  >([])
  const [pickedRecFood, setPickedRecFood] = useState<FoodItem | null>(null)
  const [pickedRecGrams, setPickedRecGrams] = useState('100')

  // Food DB Search
  const [catalogSearch, setCatalogSearch] = useState('')

  // Grocery Quick Input
  const [grocName, setGrocName] = useState('')
  const [grocQty, setGrocQty] = useState('')

  // TDEE & Macro Calculator State
  const savedTdee = db.nutritionTargets.tdeeConfig
  const [tdeeAge, setTdeeAge] = useState(String(savedTdee?.age ?? 22))
  const [tdeeSex, setTdeeSex] = useState<TdeeSex>(savedTdee?.sex ?? 'male')
  const [tdeeActivity, setTdeeActivity] = useState<TdeeActivityLevel>(
    savedTdee?.activityLevel ?? inferActivityFromWorkoutFreq(db.character.workoutFreqTarget)
  )
  const [tdeeGoal, setTdeeGoal] = useState<TdeeGoalMode>(savedTdee?.goalMode ?? 'recomp')
  const [tdeeBanner, setTdeeBanner] = useState('')

  // Manual Macro Targets Modal
  const [targetsModal, setTargetsModal] = useState(false)
  const [tCal, setTCal] = useState(String(db.nutritionTargets.calories))
  const [tProt, setTProt] = useState(String(db.nutritionTargets.proteinG))
  const [tCarb, setTCarb] = useState(String(db.nutritionTargets.carbsG))
  const [tFat, setTFat] = useState(String(db.nutritionTargets.fatG))
  const [tWater, setTWater] = useState(String(db.nutritionTargets.waterMl))

  const weekDays = useMemo(() => {
    const d = new Date(selectedDate + 'T12:00:00')
    const offsetToMon = (d.getDay() + 6) % 7
    const mon = isoDateOffset(selectedDate, -offsetToMon)
    const names = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']
    return Array.from({ length: 7 }, (_, i) => {
      const iso = isoDateOffset(mon, i)
      return {
        iso,
        dow: names[i] ?? 'Day',
        dom: Number(iso.slice(8, 10)),
      }
    })
  }, [selectedDate])

  const allFoods = useMemo(() => [...db.customFoods, ...BUILTIN_FOOD_DATABASE], [db.customFoods])
  const filteredCatalog = useMemo(() => {
    const q = catalogSearch.trim().toLowerCase()
    if (!q) return allFoods.slice(0, 40)
    return allFoods.filter(f => f.name.toLowerCase().includes(q) || (f.barcode && f.barcode.includes(q)))
  }, [allFoods, catalogSearch])

  const [mealText, setMealText] = useState('')
  const [mealTextType, setMealTextType] = useState<MealCategory>('lunch')
  const analyzed = useMemo(() => analyzeNaturalMealQuery(mealText, allFoods), [mealText, allFoods])

  const logAnalyzedMeal = () => {
    if (!analyzed) return
    for (const { servings, ...item } of analyzed.items) {
      addMealEntry({ ...item, servings, date: selectedDate, mealType: mealTextType })
    }
    setMealText('')
  }

  const dayMeals = useMemo(
    () => db.mealLogs.filter(m => m.date === selectedDate),
    [db.mealLogs, selectedDate]
  )

  const totals = useMemo(() => {
    let kcal = 0
    let protein = 0
    let carbs = 0
    let fat = 0
    let fiber = 0
    for (const m of dayMeals) {
      kcal += m.calories
      protein += m.proteinG
      carbs += m.carbsG
      fat += m.fatG
      fiber += m.fiberG ?? 0
    }
    return {
      kcal: Math.round(kcal),
      protein: Math.round(protein),
      carbs: Math.round(carbs),
      fat: Math.round(fat),
      fiber: Math.round(fiber),
    }
  }, [dayMeals])

  const waterMl = db.waterLogs[selectedDate] ?? 0
  const calPct = Math.min(100, Math.round((totals.kcal / Math.max(1, db.nutritionTargets.calories)) * 100))
  const remainingKcal = db.nutritionTargets.calories - totals.kcal

  const tdeeCalc = useMemo(
    () =>
      calculateTdeeAndMacros({
        weightKg: db.character.weightKg,
        heightCm: db.character.heightCm,
        age: Number(tdeeAge) || 22,
        sex: tdeeSex,
        activityLevel: tdeeActivity,
        goalMode: tdeeGoal,
      }),
    [db.character.weightKg, db.character.heightCm, tdeeAge, tdeeSex, tdeeActivity, tdeeGoal]
  )

  const openComposer = (
    mealCategory: MealCategory,
    mode: 'presets' | 'foods' | 'barcode' | 'custom' = 'presets',
    entry?: MealEntry
  ) => {
    setActiveMealType(mealCategory)
    setComposerTab(mode)
    setEditingEntry(entry ?? null)
    setComposerOpen(true)
  }

  const addIngredientToRecipe = () => {
    if (!pickedRecFood) return
    const scaled = scaleFoodNutrients(pickedRecFood, 'grams', Number(pickedRecGrams) || 100)
    setRecDraftItems(prev => [
      ...prev,
      {
        name: `${pickedRecFood.name} (${scaled.grams}g)`,
        grams: scaled.grams,
        calories: scaled.calories,
        proteinG: scaled.proteinG,
        carbsG: scaled.carbsG,
        fatG: scaled.fatG,
        fiberG: scaled.fiberG,
      },
    ])
    setPickedRecFood(null)
    setRecFoodSearch('')
  }

  const handleSaveRecipe = () => {
    if (!recName.trim() || recDraftItems.length === 0) return
    saveMealTemplate({
      name: recName.trim(),
      description: recDesc.trim() || `${recDraftItems.length} ingredients`,
      mealType: recMealType,
      items: recDraftItems,
    })
    setRecName('')
    setRecDesc('')
    setRecDraftItems([])
    setRecipeModal(false)
  }

  const handleSaveTargets = () => {
    updateNutritionTargets({
      calories: Math.max(1000, Number(tCal) || 2200),
      proteinG: Math.max(30, Number(tProt) || 150),
      carbsG: Math.max(20, Number(tCarb) || 230),
      fatG: Math.max(20, Number(tFat) || 65),
      waterMl: Math.max(1000, Number(tWater) || 3000),
    })
    setTargetsModal(false)
  }

  return (
    <div className="ae-page">
      <AetherPageHeader
        title="Nutrition & Fuel"
        subtitle={`${BUILTIN_FOOD_DATABASE.length} Indian & Gym Foods · ${BUILTIN_MEAL_PRESETS.length} Meal Presets · TDEE`}
        backTo="/aether/life"
        actions={
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button
              type="button"
              className="ae-btn ae-btn-sm"
              onClick={() => openComposer('snacks', 'barcode')}
            >
              <AetherIcon name="barcode" size={14} />
              <span>Scan</span>
            </button>
            <button
              type="button"
              className="ae-btn ae-btn-sm"
              onClick={() => {
                setTCal(String(db.nutritionTargets.calories))
                setTProt(String(db.nutritionTargets.proteinG))
                setTCarb(String(db.nutritionTargets.carbsG))
                setTFat(String(db.nutritionTargets.fatG))
                setTWater(String(db.nutritionTargets.waterMl))
                setTargetsModal(true)
              }}
            >
              Targets
            </button>
            <button
              type="button"
              className="ae-btn ae-btn-primary ae-btn-sm"
              onClick={() => openComposer('breakfast', 'presets')}
            >
              <AetherIcon name="plus" size={14} />
              <span>Log Meal</span>
            </button>
          </div>
        }
      />

      {/* MON–SUN WEEK SELECTOR */}
      <div className="ae-week-strip" style={{ marginBottom: 14 }}>
        {weekDays.map(d => (
          <button
            key={d.iso}
            type="button"
            onClick={() => setSelectedDate(d.iso)}
            className={`ae-week-day ${d.iso === selectedDate ? 'active' : ''}`}
          >
            <span className="dow">{d.dow}</span>
            <span className="dom">{d.dom}</span>
          </button>
        ))}
      </div>

      {/* HERO CALORIE RING + MACRO BARS + HYDRATION PRESETS */}
      <div className="ae-card" style={{ marginBottom: 14 }}>
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'auto 1fr',
            gap: 18,
            alignItems: 'center',
          }}
        >
          <OrbitalScoreRing
            score={totals.kcal}
            max={Math.max(1, db.nutritionTargets.calories)}
            size={128}
            strokeWidth={10}
            label="KCAL"
            sublabel={`/ ${db.nutritionTargets.calories.toLocaleString()}`}
          />

          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            {[
              { label: 'Protein', val: totals.protein, target: db.nutritionTargets.proteinG, color: '#2ec486' },
              { label: 'Carbs', val: totals.carbs, target: db.nutritionTargets.carbsG, color: '#e59a23' },
              { label: 'Fats', val: totals.fat, target: db.nutritionTargets.fatG, color: '#f0643b' },
            ].map(m => {
              const pct = Math.min(100, Math.round((m.val / Math.max(1, m.target)) * 100))
              return (
                <div key={m.label}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.79rem', marginBottom: 4 }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontWeight: 600 }}>
                      <span style={{ width: 8, height: 8, borderRadius: '50%', background: m.color }} />
                      {m.label}
                    </span>
                    <span className="ae-mono" style={{ fontSize: '0.75rem', color: 'var(--ae-ink-2)' }}>
                      {m.val} / {m.target} g
                    </span>
                  </div>
                  <div className="ae-progress-track" style={{ height: 6 }}>
                    <div className="ae-progress-fill" style={{ width: `${pct}%`, background: m.color }} />
                  </div>
                </div>
              )
            })}
            <div className="ae-mono" style={{ fontSize: '0.72rem', color: 'var(--ae-ink-2)' }}>
              {remainingKcal >= 0 ? `${remainingKcal} kcal remaining` : `${Math.abs(remainingKcal)} kcal over target`} · Fiber {totals.fiber}g
            </div>
          </div>
        </div>

        {/* Hydration Preset Bar */}
        <div
          style={{
            marginTop: 14,
            paddingTop: 12,
            borderTop: '1px solid var(--ae-border)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: 10,
            flexWrap: 'wrap',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <AetherIcon name="water" size={16} style={{ color: '#38bdf8' }} />
            <span style={{ fontSize: '0.82rem', fontWeight: 600 }}>
              Hydration:{' '}
              <span className="ae-mono">
                {waterMl} / {db.nutritionTargets.waterMl} ml
              </span>
            </span>
          </div>
          <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
            <button type="button" className="ae-btn ae-btn-sm" onClick={() => setWaterMl(selectedDate, waterMl + 250)}>
              +250ml Glass
            </button>
            <button type="button" className="ae-btn ae-btn-sm" onClick={() => setWaterMl(selectedDate, waterMl + 500)}>
              +500ml Bottle
            </button>
            <button type="button" className="ae-btn ae-btn-sm" onClick={() => setWaterMl(selectedDate, waterMl + 750)}>
              +750ml Shaker
            </button>
            {waterMl > 0 && (
              <button
                type="button"
                className="ae-btn ae-btn-sm ae-btn-ghost"
                onClick={() => setWaterMl(selectedDate, Math.max(0, waterMl - 250))}
              >
                -250ml
              </button>
            )}
          </div>
        </div>
      </div>

      {/* QUICK LOG — type a meal in plain words */}
      <form
        className="ae-card"
        style={{ marginBottom: 14 }}
        onSubmit={e => {
          e.preventDefault()
          logAnalyzedMeal()
        }}
      >
        <label htmlFor="meal-text" className="ae-card-title" style={{ display: 'block', marginBottom: 8 }}>
          Quick log
        </label>
        <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
          <input
            id="meal-text"
            className="ae-input"
            data-testid="meal-text-input"
            style={{ flex: '1 1 240px' }}
            placeholder="e.g. 3 boiled eggs + 2 roti + 200g curd"
            value={mealText}
            onChange={e => setMealText(e.target.value)}
          />
          <select
            className="ae-input"
            aria-label="Meal"
            style={{ flex: '0 0 auto', width: 'auto' }}
            value={mealTextType}
            onChange={e => setMealTextType(e.target.value as MealCategory)}
          >
            <option value="breakfast">Breakfast</option>
            <option value="lunch">Lunch</option>
            <option value="dinner">Dinner</option>
            <option value="snacks">Snacks</option>
          </select>
          <button type="submit" className="ae-btn ae-btn-primary" disabled={!analyzed} data-testid="meal-text-log">
            Log meal
          </button>
        </div>
        {mealText.trim() && (
          <div data-testid="meal-text-result" style={{ marginTop: 10, fontSize: '0.84rem', lineHeight: 1.6 }}>
            {analyzed ? (
              <>
                <strong>
                  {analyzed.totalCalories} kcal · {analyzed.totalProteinG}g protein · {analyzed.totalCarbsG}g carbs ·{' '}
                  {analyzed.totalFatG}g fat
                </strong>
                {analyzed.items.map((item, i) => (
                  <div key={i} style={{ opacity: 0.8 }}>
                    {item.name}
                    {item.grams ? ` (${item.grams}g)` : ''}: {item.calories} kcal
                  </div>
                ))}
              </>
            ) : null}
            {(!analyzed || analyzed.unmatched.length > 0) && (
              <div style={{ color: '#fbbf24' }}>Not found: {analyzed ? analyzed.unmatched.join(', ') : mealText.trim()}</div>
            )}
          </div>
        )}
      </form>

      {/* SECTION TABS */}
      <div className="ae-tabs" style={{ marginBottom: 14 }}>
        <button type="button" className={`ae-tab ${tab === 'meals' ? 'active' : ''}`} onClick={() => setTab('meals')}>
          Diary ({dayMeals.length})
        </button>
        <button type="button" className={`ae-tab ${tab === 'recipes' ? 'active' : ''}`} onClick={() => setTab('recipes')}>
          Presets &amp; Recipes ({BUILTIN_MEAL_PRESETS.length + db.savedMeals.length})
        </button>
        <button type="button" className={`ae-tab ${tab === 'tdee' ? 'active' : ''}`} onClick={() => setTab('tdee')}>
          TDEE Calculator
        </button>
        <button type="button" className={`ae-tab ${tab === 'foods' ? 'active' : ''}`} onClick={() => setTab('foods')}>
          Food DB ({allFoods.length})
        </button>
        <button type="button" className={`ae-tab ${tab === 'grocery' ? 'active' : ''}`} onClick={() => setTab('grocery')}>
          Grocery ({db.groceryList.filter(g => !g.checked).length})
        </button>
      </div>

      {/* TAB 1 — MEALS DIARY */}
      {tab === 'meals' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          {MEAL_SECTIONS.map(sec => {
            const items = dayMeals.filter(m => m.mealType === sec.key)
            const mealKcal = items.reduce((s, x) => s + x.calories, 0)
            const mealProt = Math.round(items.reduce((s, x) => s + x.proteinG, 0))
            return (
              <div key={sec.key} className="ae-card">
                <div className="ae-card-head">
                  <div>
                    <div className="ae-card-title">{sec.label}</div>
                    <div style={{ fontSize: '0.75rem', color: 'var(--ae-ink-2)' }}>
                      {items.length > 0
                        ? `${Math.round(mealKcal)} kcal · ${mealProt}g protein`
                        : 'No items logged yet'}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6 }}>
                    <button
                      type="button"
                      className="ae-btn ae-btn-sm"
                      onClick={() => openComposer(sec.key, 'presets')}
                    >
                      Presets
                    </button>
                    <button
                      type="button"
                      className="ae-btn ae-btn-sm ae-btn-soft"
                      onClick={() => openComposer(sec.key, 'foods')}
                    >
                      <AetherIcon name="plus" size={14} />
                      <span>Add Food</span>
                    </button>
                  </div>
                </div>

                {items.length > 0 && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                    {items.map(item => (
                      <div
                        key={item.id}
                        className="ae-card-soft"
                        style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontSize: '0.86rem', fontWeight: 650 }}>{item.name}</div>
                          <div className="ae-mono" style={{ fontSize: '0.71rem', color: 'var(--ae-ink-3)' }}>
                            P {item.proteinG}g · C {item.carbsG}g · F {item.fatG}g
                            {item.grams ? ` · ${item.grams}g` : item.servings !== 1 ? ` · ${item.servings}x` : ''}
                          </div>
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <span className="ae-mono" style={{ fontSize: '0.84rem', fontWeight: 700 }}>
                            {Math.round(item.calories)} kcal
                          </span>
                          <button
                            type="button"
                            className="ae-icon-btn"
                            style={{ width: 30, height: 30 }}
                            aria-label={`Edit ${item.name}`}
                            onClick={() => openComposer(sec.key, 'custom', item)}
                          >
                            <AetherIcon name="edit" size={13} />
                          </button>
                          <button
                            type="button"
                            className="ae-icon-btn"
                            style={{ width: 30, height: 30 }}
                            aria-label={`Delete ${item.name}`}
                            onClick={() => deleteMealEntry(item.id)}
                          >
                            <AetherIcon name="trash" size={13} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )
          })}
        </div>
      )}

      {/* TAB 2 — BUILT-IN INDIAN/GYM PRESETS & MULTI-INGREDIENT RECIPE BUILDER */}
      {tab === 'recipes' && (
        <div className="ae-card">
          <div className="ae-card-head">
            <div>
              <h2 className="ae-card-title">1-Tap Meal Presets &amp; Custom Recipes</h2>
              <span className="ae-card-sub">Log complete Indian home, hostel, South Indian, or gym meals in one tap</span>
            </div>
            <button type="button" className="ae-btn ae-btn-primary ae-btn-sm" onClick={() => setRecipeModal(true)}>
              <AetherIcon name="plus" size={14} />
              <span>Build Recipe</span>
            </button>
          </div>

          <div className="ae-grid-2">
            {[...db.savedMeals, ...BUILTIN_MEAL_PRESETS].map(tpl => {
              const sum = summarizeMealTemplate(tpl)
              return (
                <div key={tpl.id} className="ae-card-soft" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 }}>
                    <div>
                      <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{tpl.name}</div>
                      <span className="ae-badge" style={{ marginTop: 4, textTransform: 'capitalize' }}>
                        {tpl.mealType} {tpl.isPreset ? '· Built-in Preset' : '· Custom Recipe'}
                      </span>
                    </div>
                    <span className="ae-mono" style={{ fontWeight: 700, fontSize: '0.84rem' }}>
                      {sum.calories} kcal
                    </span>
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--ae-ink-2)' }}>
                    {tpl.items.map(i => i.name).join(' + ')}
                  </div>
                  <div className="ae-mono" style={{ fontSize: '0.72rem', color: 'var(--ae-ink-3)' }}>
                    Protein {sum.proteinG}g · Carbs {sum.carbsG}g · Fat {sum.fatG}g
                  </div>
                  <div style={{ display: 'flex', gap: 6, marginTop: 'auto', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="ae-btn ae-btn-primary ae-btn-sm"
                      onClick={() => {
                        logSavedMealTemplate(tpl.id, selectedDate)
                        setTab('meals')
                      }}
                    >
                      1-Tap Log
                    </button>
                    <button
                      type="button"
                      className="ae-btn ae-btn-sm"
                      onClick={() => {
                        tpl.items.forEach(i =>
                          saveGroceryItem({
                            name: i.name,
                            quantity: i.grams ? `${i.grams}g` : '1 pack',
                            category: 'Recipe',
                            checked: false,
                          })
                        )
                        setTab('grocery')
                      }}
                    >
                      + Grocery
                    </button>
                    {!tpl.isPreset && (
                      <button
                        type="button"
                        className="ae-btn ae-btn-danger ae-btn-sm"
                        onClick={() => deleteMealTemplate(tpl.id)}
                      >
                        Delete
                      </button>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        </div>
      )}

      {/* TAB 3 — MIFFLIN-ST JEOR TDEE & MACRO CALCULATOR */}
      {tab === 'tdee' && (
        <div className="ae-grid-2">
          <div className="ae-card">
            <h2 className="ae-card-title" style={{ marginBottom: 4 }}>TDEE &amp; Macro Calculator</h2>
            <p style={{ fontSize: '0.78rem', color: 'var(--ae-ink-2)', marginTop: 0 }}>
              Synced automatically with your calibrated biometrics ({db.character.weightKg} kg · {db.character.heightCm} cm).
            </p>
            <div className="ae-grid-2" style={{ gap: 10 }}>
              <label className="ae-field">
                <span>Age (years)</span>
                <input
                  type="number"
                  min={13}
                  max={95}
                  className="ae-input"
                  value={tdeeAge}
                  onChange={e => setTdeeAge(e.target.value)}
                />
              </label>
              <label className="ae-field">
                <span>Biological Formula</span>
                <select className="ae-select" value={tdeeSex} onChange={e => setTdeeSex(e.target.value as TdeeSex)}>
                  <option value="male">Male (+5 offset)</option>
                  <option value="female">Female (-161 offset)</option>
                </select>
              </label>
              <label className="ae-field">
                <span>Activity Level</span>
                <select
                  className="ae-select"
                  value={tdeeActivity}
                  onChange={e => setTdeeActivity(e.target.value as TdeeActivityLevel)}
                >
                  {(Object.keys(ACTIVITY_MULTIPLIERS) as TdeeActivityLevel[]).map(k => (
                    <option key={k} value={k}>
                      {ACTIVITY_MULTIPLIERS[k].label}
                    </option>
                  ))}
                </select>
              </label>
              <label className="ae-field">
                <span>Physique Goal</span>
                <select className="ae-select" value={tdeeGoal} onChange={e => setTdeeGoal(e.target.value as TdeeGoalMode)}>
                  {(Object.keys(GOAL_MODE_META) as TdeeGoalMode[]).map(k => (
                    <option key={k} value={k}>
                      {GOAL_MODE_META[k].label}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          </div>

          <div className="ae-card" style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <h2 className="ae-card-title" style={{ marginBottom: 0 }}>Calculated Daily Blueprint</h2>
            <div className="ae-grid-2" style={{ gap: 8 }}>
              <div className="ae-card-soft">
                <div style={{ fontSize: '0.72rem', color: 'var(--ae-ink-2)' }}>Resting BMR</div>
                <div className="ae-mono" style={{ fontSize: '1.05rem', fontWeight: 700 }}>{tdeeCalc.bmr} kcal</div>
              </div>
              <div className="ae-card-soft">
                <div style={{ fontSize: '0.72rem', color: 'var(--ae-ink-2)' }}>Maintenance TDEE</div>
                <div className="ae-mono" style={{ fontSize: '1.05rem', fontWeight: 700 }}>{tdeeCalc.tdee} kcal</div>
              </div>
            </div>

            <div className="ae-card-soft" style={{ border: '1px solid var(--ae-acc)' }}>
              <div style={{ fontSize: '0.75rem', color: 'var(--ae-ink-2)' }}>Recommended Daily Target</div>
              <div className="ae-mono" style={{ fontSize: '1.35rem', fontWeight: 800, color: 'var(--ae-acc-ink)' }}>
                {tdeeCalc.targetCalories} kcal / day
              </div>
              <div className="ae-mono" style={{ fontSize: '0.78rem', marginTop: 6 }}>
                Protein <strong>{tdeeCalc.proteinG}g</strong> · Carbs <strong>{tdeeCalc.carbsG}g</strong> · Fat{' '}
                <strong>{tdeeCalc.fatG}g</strong> · Fiber {tdeeCalc.fiberG}g · Water {tdeeCalc.waterMl}ml
              </div>
            </div>

            {tdeeBanner && (
              <div style={{ fontSize: '0.78rem', color: '#2ec486', fontWeight: 600 }}>{tdeeBanner}</div>
            )}

            <button
              type="button"
              className="ae-btn ae-btn-primary"
              onClick={() => {
                updateNutritionTargets(toNutritionTargets(tdeeCalc))
                setTdeeBanner(`Applied ${tdeeCalc.targetCalories} kcal & ${tdeeCalc.proteinG}g protein target.`)
              }}
            >
              Apply Recommended Targets
            </button>
          </div>
        </div>
      )}

      {/* TAB 4 — FOOD DATABASE & BARCODE */}
      {tab === 'foods' && (
        <div className="ae-card">
          <div className="ae-card-head">
            <div>
              <h2 className="ae-card-title">Indian &amp; Fitness Food Database</h2>
              <span className="ae-card-sub">
                {db.customFoods.length} custom offline foods + {BUILTIN_FOOD_DATABASE.length} curated foods
              </span>
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="ae-btn ae-btn-sm" onClick={() => openComposer('snacks', 'barcode')}>
                <AetherIcon name="barcode" size={14} />
                <span>Scan Barcode</span>
              </button>
              <button type="button" className="ae-btn ae-btn-primary ae-btn-sm" onClick={() => openComposer('snacks', 'custom')}>
                + Custom Food
              </button>
            </div>
          </div>

          <input
            className="ae-input"
            style={{ marginBottom: 10 }}
            placeholder="Search foods or barcode..."
            value={catalogSearch}
            onChange={e => setCatalogSearch(e.target.value)}
          />

          <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 420, overflowY: 'auto' }}>
            {filteredCatalog.map(f => (
              <div
                key={f.id}
                className="ae-card-soft"
                style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
              >
                <div>
                  <div style={{ fontWeight: 650, fontSize: '0.84rem' }}>
                    {f.name}{' '}
                    {f.category && (
                      <span className="ae-badge" style={{ marginLeft: 6 }}>
                        {FOOD_CATEGORY_LABELS[f.category]}
                      </span>
                    )}
                  </div>
                  <div className="ae-mono" style={{ fontSize: '0.72rem', color: 'var(--ae-ink-2)' }}>
                    {f.servingLabel} · {f.calories} kcal · P {f.proteinG}g · C {f.carbsG}g · F {f.fatG}g
                    {f.barcode ? ` · EAN ${f.barcode}` : ''}
                  </div>
                </div>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="ae-btn ae-btn-sm"
                    onClick={() => openComposer('lunch', 'foods')}
                  >
                    Log
                  </button>
                  {f.isCustom && (
                    <button type="button" className="ae-btn ae-btn-danger ae-btn-sm" onClick={() => deleteCustomFood(f.id)}>
                      Delete
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* TAB 5 — GROCERY CHECKLIST */}
      {tab === 'grocery' && (
        <div className="ae-card">
          <div className="ae-card-head">
            <div>
              <h2 className="ae-card-title">Grocery &amp; Prep List</h2>
              <span className="ae-card-sub">Keep high-protein staples stocked</span>
            </div>
            {db.groceryList.some(g => g.checked) && (
              <button type="button" className="ae-btn ae-btn-sm" onClick={clearCheckedGroceries}>
                Clear Purchased
              </button>
            )}
          </div>

          <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
            <input
              className="ae-input"
              style={{ flex: 2, minWidth: 160 }}
              placeholder="Add item (e.g. Low-Fat Paneer, Oats, Eggs)"
              value={grocName}
              onChange={e => setGrocName(e.target.value)}
            />
            <input
              className="ae-input"
              style={{ flex: 1, minWidth: 90 }}
              placeholder="Qty (e.g. 500g)"
              value={grocQty}
              onChange={e => setGrocQty(e.target.value)}
            />
            <button
              type="button"
              className="ae-btn ae-btn-primary"
              onClick={() => {
                if (!grocName.trim()) return
                saveGroceryItem({
                  name: grocName,
                  quantity: grocQty || '1',
                  category: 'Nutrition',
                  checked: false,
                })
                setGrocName('')
                setGrocQty('')
              }}
            >
              Add
            </button>
          </div>

          {db.groceryList.length === 0 ? (
            <div className="ae-empty">No grocery items queued.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column' }}>
              {db.groceryList.map(g => (
                <div key={g.id} className="ae-row">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10, flex: 1 }}>
                    <button
                      type="button"
                      className={`ae-check ${g.checked ? 'done' : ''}`}
                      aria-label={`Toggle ${g.name}`}
                      aria-pressed={g.checked}
                      onClick={() => toggleGroceryItem(g.id)}
                    >
                      {g.checked && <AetherIcon name="check" size={12} />}
                    </button>
                    <div style={{ flex: 1, textDecoration: g.checked ? 'line-through' : 'none', opacity: g.checked ? 0.6 : 1 }}>
                      <span style={{ fontSize: '0.86rem', fontWeight: 600 }}>{g.name}</span>
                      {g.quantity && (
                        <span className="ae-mono" style={{ fontSize: '0.73rem', color: 'var(--ae-ink-3)', marginLeft: 8 }}>
                          {g.quantity}
                        </span>
                      )}
                    </div>
                  </div>
                  <button type="button" className="ae-icon-btn" style={{ width: 28, height: 28 }} aria-label={`Delete ${g.name}`} onClick={() => deleteGroceryItem(g.id)}>
                    <AetherIcon name="trash" size={13} />
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* UNIFIED MEAL & HYDRATION COMPOSER */}
      <UnifiedMealComposerModal
        open={composerOpen}
        onClose={() => setComposerOpen(false)}
        defaultDateIso={selectedDate}
        defaultMealType={activeMealType}
        editingEntry={editingEntry}
        initialTab={composerTab}
      />

      {/* MULTI-INGREDIENT RECIPE BUILDER MODAL */}
      <AetherModal open={recipeModal} title="Build Multi-Ingredient Meal Recipe" onClose={() => setRecipeModal(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="ae-grid-2">
            <label className="ae-field">
              <span>Recipe Name</span>
              <input className="ae-input" placeholder="e.g. Hostel Post-Gym Thali" value={recName} onChange={e => setRecName(e.target.value)} />
            </label>
            <label className="ae-field">
              <span>Meal Slot</span>
              <select className="ae-select" value={recMealType} onChange={e => setRecMealType(e.target.value as MealCategory)}>
                <option value="breakfast">Breakfast</option>
                <option value="lunch">Lunch</option>
                <option value="dinner">Dinner</option>
                <option value="snacks">Snacks</option>
              </select>
            </label>
          </div>

          <label className="ae-field">
            <span>Search Ingredient from Food Database</span>
            <input
              className="ae-input"
              placeholder="Type food (e.g. chicken breast, rice, dal, roti, whey)..."
              value={recFoodSearch}
              onChange={e => setRecFoodSearch(e.target.value)}
            />
          </label>

          {recFoodSearch.trim() && (
            <div style={{ maxHeight: 130, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 4 }}>
              {allFoods
                .filter(f => f.name.toLowerCase().includes(recFoodSearch.trim().toLowerCase()))
                .slice(0, 8)
                .map(f => (
                  <button
                    key={f.id}
                    type="button"
                    className="ae-card-soft"
                    style={{ textAlign: 'left', padding: '6px 10px', cursor: 'pointer', display: 'flex', justifyContent: 'space-between' }}
                    onClick={() => {
                      setPickedRecFood(f)
                      setPickedRecGrams(String(f.baseGrams ?? 100))
                    }}
                  >
                    <span style={{ fontSize: '0.8rem', fontWeight: 600 }}>{f.name}</span>
                    <span className="ae-mono" style={{ fontSize: '0.72rem' }}>{f.calories} kcal / {f.baseGrams ?? 100}g</span>
                  </button>
                ))}
            </div>
          )}

          {pickedRecFood && (
            <div className="ae-card-soft" style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
              <span style={{ fontSize: '0.8rem', fontWeight: 600, flex: 1 }}>{pickedRecFood.name}</span>
              <input
                type="number"
                className="ae-input"
                style={{ width: 90 }}
                value={pickedRecGrams}
                onChange={e => setPickedRecGrams(e.target.value)}
              />
              <span style={{ fontSize: '0.75rem' }}>g</span>
              <button type="button" className="ae-btn ae-btn-primary ae-btn-sm" onClick={addIngredientToRecipe}>
                + Add
              </button>
            </div>
          )}

          {recDraftItems.length > 0 && (
            <div className="ae-card-soft" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {recDraftItems.map((it, idx) => (
                <div key={idx} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem' }}>
                  <span>{it.name}</span>
                  <span className="ae-mono">
                    {it.calories} kcal · {it.proteinG}g P{' '}
                    <button
                      type="button"
                      className="ae-btn ae-btn-ghost ae-btn-sm"
                      onClick={() => setRecDraftItems(prev => prev.filter((_, i) => i !== idx))}
                    >
                      ✕
                    </button>
                  </span>
                </div>
              ))}
              <div className="ae-mono" style={{ fontSize: '0.76rem', fontWeight: 700, paddingTop: 6, borderTop: '1px solid var(--ae-border)' }}>
                Total: {recDraftItems.reduce((s, x) => s + x.calories, 0)} kcal ·{' '}
                {Math.round(recDraftItems.reduce((s, x) => s + x.proteinG, 0) * 10) / 10}g Protein
              </div>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="ae-btn" onClick={() => setRecipeModal(false)}>Cancel</button>
            <button type="button" className="ae-btn ae-btn-primary" disabled={!recName.trim() || recDraftItems.length === 0} onClick={handleSaveRecipe}>
              Save Recipe
            </button>
          </div>
        </div>
      </AetherModal>

      {/* MANUAL TARGETS MODAL */}
      <AetherModal open={targetsModal} title="Daily Macro & Hydration Targets" onClose={() => setTargetsModal(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="ae-grid-2">
            <label className="ae-field">
              <span>Calories (kcal)</span>
              <input type="number" className="ae-input" value={tCal} onChange={e => setTCal(e.target.value)} />
            </label>
            <label className="ae-field">
              <span>Water (ml)</span>
              <input type="number" step="250" className="ae-input" value={tWater} onChange={e => setTWater(e.target.value)} />
            </label>
          </div>
          <div className="ae-grid-3">
            <label className="ae-field">
              <span>Protein (g)</span>
              <input type="number" className="ae-input" value={tProt} onChange={e => setTProt(e.target.value)} />
            </label>
            <label className="ae-field">
              <span>Carbs (g)</span>
              <input type="number" className="ae-input" value={tCarb} onChange={e => setTCarb(e.target.value)} />
            </label>
            <label className="ae-field">
              <span>Fats (g)</span>
              <input type="number" className="ae-input" value={tFat} onChange={e => setTFat(e.target.value)} />
            </label>
          </div>
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
            <button type="button" className="ae-btn" onClick={() => setTargetsModal(false)}>Cancel</button>
            <button type="button" className="ae-btn ae-btn-primary" onClick={handleSaveTargets}>Save Targets</button>
          </div>
        </div>
      </AetherModal>
    </div>
  )
}
