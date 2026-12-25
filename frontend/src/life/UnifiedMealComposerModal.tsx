import { useEffect, useMemo, useState } from 'react'
import { useAetherStore } from '../database/useAetherStore.ts'
import {
  BUILTIN_FOOD_DATABASE,
  BUILTIN_MEAL_PRESETS,
  FOOD_CATEGORY_LABELS,
} from '../database/foodCatalog.ts'
import {
  lookupFoodByBarcode,
  scaleFoodNutrients,
  summarizeMealTemplate,
} from '../database/nutritionEngine.ts'
import type { FoodGroupCategory, FoodItem, MealCategory, MealEntry } from '../database/types.ts'
import { getTodayIso } from '../database/lifeScoreEngine.ts'
import { importCodeFromImage, scanCode, webScanner } from '../lib/scan.js'
import { AetherIcon } from './AetherIcons.tsx'
import { AetherModal } from './AetherUI.tsx'

const MEAL_SLOTS: ReadonlyArray<{ key: MealCategory; label: string }> = [
  { key: 'breakfast', label: 'Breakfast' },
  { key: 'lunch', label: 'Lunch' },
  { key: 'dinner', label: 'Dinner' },
  { key: 'snacks', label: 'Snacks' },
]

export function UnifiedMealComposerModal({
  open,
  onClose,
  defaultDateIso,
  defaultMealType = 'breakfast',
  editingEntry = null,
  initialTab = 'presets',
  onLogged,
}: {
  open: boolean
  onClose: () => void
  defaultDateIso?: string
  defaultMealType?: MealCategory
  editingEntry?: MealEntry | null
  initialTab?: 'presets' | 'foods' | 'barcode' | 'custom'
  onLogged?: () => void
}) {
  const db = useAetherStore(s => s.db)
  const addMealEntry = useAetherStore(s => s.addMealEntry)
  const updateMealEntry = useAetherStore(s => s.updateMealEntry)
  const saveCustomFood = useAetherStore(s => s.saveCustomFood)
  const logSavedMealTemplate = useAetherStore(s => s.logSavedMealTemplate)
  const setWaterMl = useAetherStore(s => s.setWaterMl)

  const dateIso = defaultDateIso ?? getTodayIso()
  const [mealType, setMealType] = useState<MealCategory>(defaultMealType)
  const [mode, setMode] = useState<'presets' | 'foods' | 'barcode' | 'custom'>(initialTab)

  // Food search & scaling
  const [foodQuery, setFoodQuery] = useState('')
  const [catFilter, setCatFilter] = useState<'all' | FoodGroupCategory>('all')
  const [selectedFood, setSelectedFood] = useState<FoodItem | null>(null)
  const [scaleUnit, setScaleUnit] = useState<'servings' | 'grams'>('servings')
  const [scaleAmount, setScaleAmount] = useState('1')

  // Barcode state
  const [barcodeInput, setBarcodeInput] = useState('')
  const [allowOnlineLookup, setAllowOnlineLookup] = useState(true)
  const [barcodeStatus, setBarcodeStatus] = useState<string>('')
  const [barcodeLoading, setBarcodeLoading] = useState(false)

  // Custom / manual entry
  const [manualName, setManualName] = useState('')
  const [manualServingLabel, setManualServingLabel] = useState('1 serving')
  const [manualBaseGrams, setManualBaseGrams] = useState('100')
  const [manualServings, setManualServings] = useState('1')
  const [manualKcal, setManualKcal] = useState('')
  const [manualProt, setManualProt] = useState('')
  const [manualCarb, setManualCarb] = useState('')
  const [manualFat, setManualFat] = useState('')
  const [manualFiber, setManualFiber] = useState('')
  const [manualBarcode, setManualBarcode] = useState('')
  const [saveToCatalog, setSaveToCatalog] = useState(false)

  useEffect(() => {
    if (!open) return
    setMealType(editingEntry?.mealType ?? defaultMealType)
    if (editingEntry) {
      setMode('custom')
      setManualName(editingEntry.name)
      setManualServings(String(editingEntry.servings || 1))
      setManualKcal(String(editingEntry.calories))
      setManualProt(String(editingEntry.proteinG))
      setManualCarb(String(editingEntry.carbsG))
      setManualFat(String(editingEntry.fatG))
      setManualFiber(editingEntry.fiberG ? String(editingEntry.fiberG) : '')
      setManualBarcode(editingEntry.barcode ?? '')
      setSaveToCatalog(false)
    } else {
      setMode(initialTab)
      setSelectedFood(null)
      setScaleUnit('servings')
      setScaleAmount('1')
      setBarcodeStatus('')
    }
  }, [open, editingEntry, defaultMealType, initialTab])

  const waterMl = db.waterLogs[dateIso] ?? 0
  const allFoods = useMemo(() => [...db.customFoods, ...BUILTIN_FOOD_DATABASE], [db.customFoods])

  const filteredFoods = useMemo(() => {
    const q = foodQuery.trim().toLowerCase()
    return allFoods
      .filter(f => {
        if (catFilter !== 'all' && f.category !== catFilter) return false
        if (!q) return true
        return (
          f.name.toLowerCase().includes(q) ||
          f.servingLabel.toLowerCase().includes(q) ||
          (f.barcode && f.barcode.includes(q))
        )
      })
      .slice(0, 24)
  }, [allFoods, foodQuery, catFilter])

  const allTemplates = useMemo(
    () => [...db.savedMeals, ...BUILTIN_MEAL_PRESETS],
    [db.savedMeals]
  )

  const scaledPreview = useMemo(() => {
    if (!selectedFood) return null
    return scaleFoodNutrients(selectedFood, scaleUnit, Number(scaleAmount) || 1)
  }, [selectedFood, scaleUnit, scaleAmount])

  const pickFood = (f: FoodItem) => {
    setSelectedFood(f)
    setScaleUnit('servings')
    setScaleAmount('1')
  }

  const handleConfirmScaledFood = () => {
    if (!selectedFood || !scaledPreview) return
    if (selectedFood.id.startsWith('off-')) {
      saveCustomFood({
        name: selectedFood.name,
        servingLabel: selectedFood.servingLabel,
        baseGrams: selectedFood.baseGrams ?? 100,
        calories: selectedFood.calories,
        proteinG: selectedFood.proteinG,
        carbsG: selectedFood.carbsG,
        fatG: selectedFood.fatG,
        fiberG: selectedFood.fiberG,
        barcode: selectedFood.barcode,
      })
    }
    addMealEntry({
      date: dateIso,
      mealType,
      name:
        scaleUnit === 'grams'
          ? `${selectedFood.name} (${scaledPreview.grams}g)`
          : scaledPreview.servings !== 1
            ? `${selectedFood.name} (${scaledPreview.servings}x)`
            : selectedFood.name,
      servings: scaledPreview.servings,
      grams: scaledPreview.grams,
      calories: scaledPreview.calories,
      proteinG: scaledPreview.proteinG,
      carbsG: scaledPreview.carbsG,
      fatG: scaledPreview.fatG,
      fiberG: scaledPreview.fiberG,
      barcode: selectedFood.barcode,
    })
    onLogged?.()
    onClose()
  }

  const runBarcodeLookup = async (rawCode: string) => {
    const clean = rawCode.trim()
    if (!clean) return
    setBarcodeInput(clean)
    setBarcodeLoading(true)
    setBarcodeStatus('Checking offline catalog...')
    const res = await lookupFoodByBarcode(clean, db.customFoods, { allowOnline: allowOnlineLookup })
    setBarcodeLoading(false)

    if ((res.status === 'found_local' || res.status === 'found_online') && res.food) {
      setSelectedFood(res.food)
      setScaleUnit(res.food.baseGrams ? 'grams' : 'servings')
      setScaleAmount(String(res.food.baseGrams ?? 1))
      setBarcodeStatus(
        res.status === 'found_local'
          ? `Matched offline food: ${res.food.name}`
          : `Found online via OpenFoodFacts: ${res.food.name} (saves offline when logged)`
      )
      setMode('foods')
      return
    }

    // Offline or unknown barcode -> seamless offline fallback into Custom Food!
    setManualBarcode(res.barcode || clean)
    setManualName('')
    setManualKcal('')
    setManualProt('')
    setManualCarb('')
    setManualFat('')
    setSaveToCatalog(true)
    setBarcodeStatus(
      res.status === 'offline'
        ? `Offline mode (${res.barcode}): enter nutrition once to cache this barcode locally.`
        : `No match for ${res.barcode}: save its nutrition once for instant offline scans next time.`
    )
    setMode('custom')
  }

  const handleCameraBarcodeScan = async () => {
    try {
      const isWeb = await webScanner()
      if (isWeb) {
        setBarcodeStatus('Upload a barcode photo below or type the EAN/UPC digits on desktop.')
        return
      }
      const code = await scanCode()
      if (code?.value) {
        await runBarcodeLookup(code.value)
      }
    } catch {
      setBarcodeStatus('Camera scan unavailable here — upload a barcode image or enter digits below.')
    }
  }

  const handleImageBarcodeScan = async (file: File | null) => {
    if (!file) return
    setBarcodeLoading(true)
    setBarcodeStatus('Decoding barcode from photo...')
    try {
      const code = await importCodeFromImage(file)
      setBarcodeLoading(false)
      if (code?.value) {
        await runBarcodeLookup(code.value)
      } else {
        setBarcodeStatus('No readable barcode detected in photo. Try a sharper crop or type the code.')
      }
    } catch {
      setBarcodeLoading(false)
      setBarcodeStatus('Could not decode image — enter barcode digits manually below.')
    }
  }

  const handleSaveManual = () => {
    if (!manualName.trim()) return
    const kcal = Math.max(0, Number(manualKcal) || 0)
    const prot = Math.max(0, Number(manualProt) || 0)
    const carb = Math.max(0, Number(manualCarb) || 0)
    const fat = Math.max(0, Number(manualFat) || 0)
    const fib = Math.max(0, Number(manualFiber) || 0)
    const sv = Math.max(0.1, Number(manualServings) || 1)

    if (editingEntry) {
      updateMealEntry(editingEntry.id, {
        mealType,
        name: manualName.trim(),
        servings: sv,
        calories: Math.round(kcal),
        proteinG: Math.round(prot * 10) / 10,
        carbsG: Math.round(carb * 10) / 10,
        fatG: Math.round(fat * 10) / 10,
        fiberG: fib || undefined,
        barcode: manualBarcode.trim() || undefined,
      })
    } else {
      if (saveToCatalog) {
        saveCustomFood({
          name: manualName.trim(),
          servingLabel: manualServingLabel.trim() || '1 serving',
          baseGrams: Math.max(1, Number(manualBaseGrams) || 100),
          calories: Math.round(kcal / sv),
          proteinG: Math.round((prot / sv) * 10) / 10,
          carbsG: Math.round((carb / sv) * 10) / 10,
          fatG: Math.round((fat / sv) * 10) / 10,
          fiberG: fib ? Math.round((fib / sv) * 10) / 10 : undefined,
          barcode: manualBarcode.trim() || undefined,
        })
      }
      addMealEntry({
        date: dateIso,
        mealType,
        name: manualName.trim(),
        servings: sv,
        calories: Math.round(kcal),
        proteinG: Math.round(prot * 10) / 10,
        carbsG: Math.round(carb * 10) / 10,
        fatG: Math.round(fat * 10) / 10,
        fiberG: fib || undefined,
        barcode: manualBarcode.trim() || undefined,
      })
    }
    onLogged?.()
    onClose()
  }

  return (
    <AetherModal
      open={open}
      title={editingEntry ? 'Edit Logged Meal' : 'Log Meal & Hydration'}
      onClose={onClose}
    >
      <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
        {/* Quick Hydration Strip */}
        {!editingEntry && (
          <div
            className="ae-card-soft"
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: 8,
              flexWrap: 'wrap',
              padding: '8px 10px',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 7 }}>
              <AetherIcon name="water" size={16} style={{ color: '#38bdf8' }} />
              <span style={{ fontSize: '0.78rem', fontWeight: 650 }}>
                Water: <span className="ae-mono">{waterMl}</span> / {db.nutritionTargets.waterMl} ml
              </span>
            </div>
            <div style={{ display: 'flex', gap: 5 }}>
              {[250, 500, 750].map(ml => (
                <button
                  key={ml}
                  type="button"
                  className="ae-btn ae-btn-sm"
                  onClick={() => setWaterMl(dateIso, waterMl + ml)}
                >
                  +{ml}ml
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Target Meal Slot */}
        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
          {MEAL_SLOTS.map(slot => (
            <button
              key={slot.key}
              type="button"
              className={`ae-tab ${mealType === slot.key ? 'active' : ''}`}
              style={{ flex: 1, minWidth: 74, textAlign: 'center' }}
              onClick={() => setMealType(slot.key)}
            >
              {slot.label}
            </button>
          ))}
        </div>

        {/* Mode Switcher */}
        {!editingEntry && (
          <div className="ae-tabs">
            <button type="button" className={`ae-tab ${mode === 'presets' ? 'active' : ''}`} onClick={() => setMode('presets')}>
              1-Tap Presets
            </button>
            <button type="button" className={`ae-tab ${mode === 'foods' ? 'active' : ''}`} onClick={() => setMode('foods')}>
              Indian &amp; Gym Foods
            </button>
            <button type="button" className={`ae-tab ${mode === 'barcode' ? 'active' : ''}`} onClick={() => setMode('barcode')}>
              Barcode
            </button>
            <button type="button" className={`ae-tab ${mode === 'custom' ? 'active' : ''}`} onClick={() => setMode('custom')}>
              Custom
            </button>
          </div>
        )}

        {barcodeStatus && (
          <div
            className="ae-card-soft"
            style={{ fontSize: '0.76rem', color: 'var(--ae-acc-ink)', padding: '8px 10px' }}
          >
            {barcodeStatus}
          </div>
        )}

        {/* TAB 1 — 1-TAP MEAL PRESETS */}
        {mode === 'presets' && !editingEntry && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 330, overflowY: 'auto' }}>
            {allTemplates.map(tpl => {
              const sum = summarizeMealTemplate(tpl)
              return (
                <div
                  key={tpl.id}
                  className="ae-card-soft"
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '0.84rem', fontWeight: 700 }}>{tpl.name}</div>
                    {tpl.description && (
                      <div style={{ fontSize: '0.72rem', color: 'var(--ae-ink-2)', marginTop: 2 }}>{tpl.description}</div>
                    )}
                    <div className="ae-mono" style={{ fontSize: '0.7rem', color: 'var(--ae-ink-3)', marginTop: 4 }}>
                      {sum.calories} kcal · P {sum.proteinG}g · C {sum.carbsG}g · F {sum.fatG}g
                    </div>
                  </div>
                  <button
                    type="button"
                    className="ae-btn ae-btn-primary ae-btn-sm"
                    style={{ flexShrink: 0 }}
                    onClick={() => {
                      logSavedMealTemplate(tpl.id, dateIso, mealType)
                      onLogged?.()
                      onClose()
                    }}
                  >
                    Log
                  </button>
                </div>
              )
            })}
          </div>
        )}

        {/* TAB 2 — 112+ INDIAN & FITNESS FOOD DATABASE + GRAM/SERVING CALCULATOR */}
        {mode === 'foods' && !editingEntry && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <input
              className="ae-input"
              placeholder="Search 110+ foods (roti, paneer, poha, idli, chicken, whey, sattu...)"
              value={foodQuery}
              onChange={e => setFoodQuery(e.target.value)}
            />
            <div style={{ display: 'flex', gap: 5, overflowX: 'auto', paddingBottom: 2 }}>
              <button
                type="button"
                className={`ae-tab ${catFilter === 'all' ? 'active' : ''}`}
                style={{ fontSize: '0.7rem', padding: '4px 9px' }}
                onClick={() => setCatFilter('all')}
              >
                All
              </button>
              {(Object.keys(FOOD_CATEGORY_LABELS) as FoodGroupCategory[]).map(cat => (
                <button
                  key={cat}
                  type="button"
                  className={`ae-tab ${catFilter === cat ? 'active' : ''}`}
                  style={{ fontSize: '0.7rem', padding: '4px 9px', whiteSpace: 'nowrap' }}
                  onClick={() => setCatFilter(cat)}
                >
                  {FOOD_CATEGORY_LABELS[cat]}
                </button>
              ))}
            </div>

            {selectedFood && scaledPreview && (
              <div
                className="ae-card"
                style={{ border: '1px solid var(--ae-acc)', padding: 11, display: 'flex', flexDirection: 'column', gap: 8 }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.86rem' }}>{selectedFood.name}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--ae-ink-2)' }}>
                      Base: {selectedFood.servingLabel}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 4 }}>
                    <button
                      type="button"
                      className={`ae-tab ${scaleUnit === 'servings' ? 'active' : ''}`}
                      style={{ fontSize: '0.7rem', padding: '4px 8px' }}
                      onClick={() => {
                        setScaleUnit('servings')
                        setScaleAmount('1')
                      }}
                    >
                      Servings
                    </button>
                    <button
                      type="button"
                      className={`ae-tab ${scaleUnit === 'grams' ? 'active' : ''}`}
                      style={{ fontSize: '0.7rem', padding: '4px 8px' }}
                      onClick={() => {
                        setScaleUnit('grams')
                        setScaleAmount(String(selectedFood.baseGrams ?? 100))
                      }}
                    >
                      Grams (g)
                    </button>
                  </div>
                </div>

                <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                  <input
                    type="number"
                    step={scaleUnit === 'grams' ? '10' : '0.25'}
                    min="0.1"
                    className="ae-input"
                    style={{ maxWidth: 110 }}
                    value={scaleAmount}
                    onChange={e => setScaleAmount(e.target.value)}
                  />
                  <div className="ae-mono" style={{ fontSize: '0.75rem', flex: 1 }}>
                    <strong>{scaledPreview.calories} kcal</strong> · P {scaledPreview.proteinG}g · C {scaledPreview.carbsG}g · F {scaledPreview.fatG}g
                  </div>
                  <button type="button" className="ae-btn ae-btn-primary ae-btn-sm" onClick={handleConfirmScaledFood}>
                    Add Food
                  </button>
                </div>
              </div>
            )}

            <div style={{ maxHeight: 215, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
              {filteredFoods.map(f => (
                <button
                  key={f.id}
                  type="button"
                  className="ae-card-soft"
                  onClick={() => pickFood(f)}
                  style={{
                    textAlign: 'left',
                    cursor: 'pointer',
                    padding: '8px 10px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    border: selectedFood?.id === f.id ? '1px solid var(--ae-acc)' : undefined,
                  }}
                >
                  <div>
                    <div style={{ fontSize: '0.82rem', fontWeight: 650 }}>{f.name}</div>
                    <div style={{ fontSize: '0.7rem', color: 'var(--ae-ink-3)' }}>{f.servingLabel}</div>
                  </div>
                  <div className="ae-mono" style={{ fontSize: '0.73rem', textAlign: 'right' }}>
                    <div style={{ fontWeight: 700 }}>{f.calories} kcal</div>
                    <div style={{ color: '#2ec486', fontSize: '0.67rem' }}>{f.proteinG}g P</div>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* TAB 3 — BARCODE SCANNER (OFFLINE CATALOG + OPTIONAL OPENFOODFACTS + FALLBACK) */}
        {mode === 'barcode' && !editingEntry && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              <button type="button" className="ae-btn ae-btn-primary" onClick={() => void handleCameraBarcodeScan()}>
                <AetherIcon name="barcode" size={16} />
                <span>Scan with Camera</span>
              </button>
              <label className="ae-btn" style={{ cursor: 'pointer' }}>
                <AetherIcon name="upload" size={16} />
                <span>Scan Barcode Photo</span>
                <input
                  type="file"
                  accept="image/*"
                  style={{ display: 'none' }}
                  onChange={e => void handleImageBarcodeScan(e.target.files?.[0] ?? null)}
                />
              </label>
            </div>

            <label className="ae-field">
              <span>EAN / UPC Barcode Digits</span>
              <div style={{ display: 'flex', gap: 8 }}>
                <input
                  className="ae-input"
                  placeholder="e.g. 8906067021076 (Whey) or any pack barcode"
                  value={barcodeInput}
                  onChange={e => setBarcodeInput(e.target.value)}
                />
                <button
                  type="button"
                  className="ae-btn ae-btn-primary"
                  disabled={barcodeLoading || !barcodeInput.trim()}
                  onClick={() => void runBarcodeLookup(barcodeInput)}
                >
                  {barcodeLoading ? 'Looking up...' : 'Lookup'}
                </button>
              </div>
            </label>

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.78rem', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={allowOnlineLookup}
                onChange={e => setAllowOnlineLookup(e.target.checked)}
              />
              <span>Query OpenFoodFacts when online (auto-caches locally; falls back offline cleanly)</span>
            </label>
          </div>
        )}

        {/* TAB 4 — CUSTOM / MANUAL ENTRY */}
        {(mode === 'custom' || Boolean(editingEntry)) && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <div className="ae-grid-2">
              <label className="ae-field">
                <span>Food / Meal Name</span>
                <input
                  className="ae-input"
                  placeholder="e.g. Hostel Dal + 3 Roti + Eggs"
                  value={manualName}
                  onChange={e => setManualName(e.target.value)}
                />
              </label>
              <label className="ae-field">
                <span>Servings</span>
                <input
                  type="number"
                  step="0.25"
                  min="0.1"
                  className="ae-input"
                  value={manualServings}
                  onChange={e => setManualServings(e.target.value)}
                />
              </label>
            </div>

            <div className="ae-grid-4">
              <label className="ae-field">
                <span>Calories</span>
                <input type="number" className="ae-input" value={manualKcal} onChange={e => setManualKcal(e.target.value)} />
              </label>
              <label className="ae-field">
                <span>Protein (g)</span>
                <input type="number" step="0.1" className="ae-input" value={manualProt} onChange={e => setManualProt(e.target.value)} />
              </label>
              <label className="ae-field">
                <span>Carbs (g)</span>
                <input type="number" step="0.1" className="ae-input" value={manualCarb} onChange={e => setManualCarb(e.target.value)} />
              </label>
              <label className="ae-field">
                <span>Fats (g)</span>
                <input type="number" step="0.1" className="ae-input" value={manualFat} onChange={e => setManualFat(e.target.value)} />
              </label>
            </div>

            {!editingEntry && (
              <>
                <div className="ae-grid-3">
                  <label className="ae-field">
                    <span>Serving Label</span>
                    <input className="ae-input" value={manualServingLabel} onChange={e => setManualServingLabel(e.target.value)} />
                  </label>
                  <label className="ae-field">
                    <span>Base Grams (g)</span>
                    <input type="number" className="ae-input" value={manualBaseGrams} onChange={e => setManualBaseGrams(e.target.value)} />
                  </label>
                  <label className="ae-field">
                    <span>Barcode (optional)</span>
                    <input className="ae-input" placeholder="EAN/UPC" value={manualBarcode} onChange={e => setManualBarcode(e.target.value)} />
                  </label>
                </div>

                <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.8rem', cursor: 'pointer' }}>
                  <input type="checkbox" checked={saveToCatalog} onChange={e => setSaveToCatalog(e.target.checked)} />
                  <span>Save to my offline Custom Foods database</span>
                </label>
              </>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8 }}>
              <button type="button" className="ae-btn" onClick={onClose}>
                Cancel
              </button>
              <button type="button" className="ae-btn ae-btn-primary" onClick={handleSaveManual}>
                {editingEntry ? 'Update Meal' : 'Log Meal'}
              </button>
            </div>
          </div>
        )}
      </div>
    </AetherModal>
  )
}
