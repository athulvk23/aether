// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import { BUILTIN_FOOD_DATABASE, BUILTIN_MEAL_PRESETS } from '../database/foodCatalog.ts'
import {
  calculateTdeeAndMacros,
  lookupFoodByBarcode,
  scaleFoodNutrients,
  toNutritionTargets,
} from '../database/nutritionEngine.ts'
import {
  computeRpgGearProgression,
  isRpgClassUnlocked,
  resolveEffectiveRpgClass,
} from '../database/rpgLoadoutEngine.ts'
import { computeRpgSummary } from '../database/rpgEngine.ts'
import { computeAllStreaks } from '../database/streakEngine.ts'
import {
  BUILTIN_SPARRING_RIVALS,
  buildPlayerFighterCard,
  createDuelSession,
  decodeFighterQrPayload,
  encodeFighterQrPayload,
  stepDuelTurn,
} from '../database/battleEngine.ts'
import { computeLifeScore, getTodayIso, isoDateOffset } from '../database/lifeScoreEngine.ts'
import { useAetherStore } from '../database/useAetherStore.ts'
import DashboardView from '../life/DashboardView.tsx'
import NutritionView from '../life/NutritionView.tsx'
import BattleView from '../life/BattleView.tsx'
import AetherSettingsView from '../life/AetherSettingsView.tsx'
import { AetherBottomDock, AetherSystemHudOverlay } from '../life/AetherUI.tsx'

describe('AETHER Phases 2 & 3 — Complete Nutrition, Navigation, Earned Progression & QR 1v1 Battle', () => {
  beforeEach(async () => {
    ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
    localStorage.clear()
    await useAetherStore.getState().resetAetherData()
  })

  it('provides 100+ Indian & fitness foods, 16 meal presets, gram/serving scaling, TDEE calculation, and barcode offline/online lookup', async () => {
    expect(BUILTIN_FOOD_DATABASE.length).toBeGreaterThanOrEqual(100)
    expect(BUILTIN_MEAL_PRESETS.length).toBeGreaterThanOrEqual(15)

    // Verify Indian foods & gram scaling
    const paneer = BUILTIN_FOOD_DATABASE.find(f => f.id === 'fd-paneer')!
    expect(paneer).toBeDefined()
    const scaled250g = scaleFoodNutrients(paneer, 'grams', 250)
    expect(scaled250g.grams).toBe(250)
    expect(scaled250g.calories).toBe(Math.round(296 * 2.5))
    expect(scaled250g.proteinG).toBeCloseTo(18.3 * 2.5, 1)

    // Verify Mifflin-St Jeor TDEE & Macro Calculator
    const calc = calculateTdeeAndMacros({
      weightKg: 75,
      heightCm: 178,
      age: 22,
      sex: 'male',
      activityLevel: 'moderate',
      goalMode: 'cut',
    })
    expect(calc.bmr).toBe(Math.round(10 * 75 + 6.25 * 178 - 5 * 22 + 5)) // 1758
    expect(calc.tdee).toBe(Math.round(calc.bmr * 1.55))
    expect(calc.targetCalories).toBe(calc.tdee - 450)
    expect(calc.proteinG).toBe(Math.round(75 * 2.1))

    const store = useAetherStore.getState()
    store.updateNutritionTargets(toNutritionTargets(calc))
    expect(useAetherStore.getState().db.nutritionTargets.calories).toBe(calc.targetCalories)

    // Verify Barcode lookup: 1) Local offline match, 2) Online OpenFoodFacts mock, 3) Offline fallback
    const localBarcodeHit = await lookupFoodByBarcode('8906067021076', [])
    expect(localBarcodeHit.status).toBe('found_local')
    expect(localBarcodeHit.food?.name).toContain('Whey')

    const onlineHit = await lookupFoodByBarcode('1234567890128', [], {
      allowOnline: true,
      fetchImpl: (async () =>
        ({
          ok: true,
          json: async () => ({
            status: 1,
            product: {
              brands: 'Amul',
              product_name: 'High Protein Buttermilk',
              serving_size: '200ml',
              nutriments: {
                'energy-kcal_100g': 54,
                proteins_100g: 7.5,
                carbohydrates_100g: 4.2,
                fat_100g: 0.6,
              },
            },
          }),
        }) as Response) as typeof fetch,
    })
    expect(onlineHit.status).toBe('found_online')
    expect(onlineHit.food?.name).toContain('Amul')
    expect(onlineHit.food?.proteinG).toBe(7.5)

    const offlineFallback = await lookupFoodByBarcode('9999999900001', [], { allowOnline: false })
    expect(offlineFallback.status).toBe('offline')
    expect(offlineFallback.barcode).toBe('9999999900001')
  })

  it('shares UnifiedMealComposerModal between Home Log Meal and NutritionView, logging 1-tap presets and hydration', async () => {
    const today = getTodayIso()
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)

    try {
      await act(async () => {
        root.render(
          <MemoryRouter initialEntries={['/aether/home']}>
            <Routes>
              <Route path="/aether/home" element={<DashboardView />} />
              <Route path="/aether/nutrition" element={<NutritionView />} />
            </Routes>
            <AetherBottomDock />
          </MemoryRouter>
        )
      })

      // Verify primary navigation order: Home | Gym | Battle | Life | Finance
      const dockLabels = Array.from(host.querySelectorAll('.ae-dock-btn')).map(b => b.textContent?.trim())
      expect(dockLabels).toEqual(['Home', 'Gym', 'Battle', 'Life', 'Finance'])

      // Click "Log Meal" quick action on Home -> opens UnifiedMealComposerModal in document.body portal
      const logMealBtn = Array.from(host.querySelectorAll('button')).find(b => b.textContent?.trim() === 'Log Meal')!
      expect(logMealBtn).toBeDefined()
      await act(async () => {
        logMealBtn.click()
      })

      const modal = document.body.querySelector('[role="dialog"]')!
      expect(modal).not.toBeNull()
      expect(modal.textContent).toContain('1-Tap Presets')
      expect(modal.textContent).toContain('Indian & Gym Foods')
      expect(modal.textContent).toContain('Barcode')

      // Tap "+500ml" hydration inside the unified composer
      const plus500 = Array.from(modal.querySelectorAll('button')).find(b => b.textContent?.trim() === '+500ml')!
      await act(async () => {
        plus500.click()
      })
      expect(useAetherStore.getState().db.waterLogs[today]).toBe(500)

      // Tap "Log" on the first 1-Tap Meal Preset
      const presetLogBtn = Array.from(modal.querySelectorAll('button')).find(b => b.textContent?.trim() === 'Log')!
      await act(async () => {
        presetLogBtn.click()
      })

      expect(useAetherStore.getState().db.mealLogs.length).toBeGreaterThanOrEqual(3)
      expect(useAetherStore.getState().db.rpg.xpLedger.some(e => e.category === 'nutrition')).toBe(true)
    } finally {
      act(() => root.unmount())
      host.remove()
    }
  })

  it('enforces Level-1 Bronze Normal Human start and unlocks higher classes & Gold 200+ Battle Power strictly via earned XP', () => {
    const store = useAetherStore.getState()
    const today = getTodayIso()

    // At Level 1 (0 XP): Normal Human ('initiate'), Base Battle Power = 100, higher classes locked
    expect(useAetherStore.getState().db.character.appearance.rpgClass).toBe('initiate')
    expect(isRpgClassUnlocked('initiate', 1)).toBe(true)
    expect(isRpgClassUnlocked('vanguard', 1)).toBe(false)
    expect(isRpgClassUnlocked('paladin', 1)).toBe(false)
    expect(isRpgClassUnlocked('crusader', 1)).toBe(false)
    expect(isRpgClassUnlocked('shadow_rogue', 1)).toBe(false)

    // Attempting to equip Paladin or Shadow Monarch at Level 1 stays gated to 'initiate'
    store.updateCharacter({ appearance: { ...store.db.character.appearance, rpgClass: 'shadow_rogue' } })
    expect(useAetherStore.getState().db.character.appearance.rpgClass).toBe('initiate')

    const lv1Card = buildPlayerFighterCard(useAetherStore.getState().db, [], today)
    expect(lv1Card.rpgClass).toBe('initiate')
    expect(lv1Card.league).toBe('Bronze')
    expect(lv1Card.power).toBe(100)

    // Earn real XP across multiple days of verified workouts, tasks, and study to reach Level 8+ (Gold / C-Rank)
    const workouts = Array.from({ length: 24 }, (_, idx) => ({
      id: `wk_earn_${idx}`,
      d: isoDateOffset(today, -(24 - idx)),
      name: `Training Day ${idx + 1}`,
      vol: 9500,
      dur: 3600,
    }))
    store.syncRpgWithGym(workouts)

    const subId = store.saveSubject({ name: 'System Design', category: 'technical', color: '#3b82f6', targetHoursPerWeek: 8 })
    for (let i = 0; i < 14; i++) {
      const d = isoDateOffset(today, -i)
      const tid = store.saveTask({
        title: `Sprint Deliverable ${i}`,
        notes: '',
        category: 'Deep Work',
        priority: 'p1',
        dueDate: d,
        dueTime: null,
        recurring: 'none',
        subtasks: [],
        linkedGoalId: null,
      })
      store.toggleTaskComplete(tid)
      store.addStudySession({
        subjectId: subId,
        courseId: null,
        date: d,
        durationMinutes: 60,
        topic: `Module ${i}`,
        notes: '',
        fromPomodoro: true,
      })
    }

    const rpgAfter = computeRpgSummary(useAetherStore.getState().db)
    expect(rpgAfter.levelInfo.level).toBeGreaterThanOrEqual(8)
    expect(isRpgClassUnlocked('initiate_hunter', rpgAfter.levelInfo.level)).toBe(true)
    expect(isRpgClassUnlocked('vanguard', rpgAfter.levelInfo.level)).toBe(true)

    // Equip unlocked Lv.8 Vanguard -> verified 200+ Battle Power!
    store.updateCharacter({
      appearance: { ...useAetherStore.getState().db.character.appearance, rpgClass: 'vanguard' },
    })
    expect(useAetherStore.getState().db.character.appearance.rpgClass).toBe('vanguard')
    expect(resolveEffectiveRpgClass('vanguard', rpgAfter.levelInfo.level)).toBe('vanguard')

    const awakenedCard = buildPlayerFighterCard(useAetherStore.getState().db, workouts, today)
    expect(awakenedCard.rpgClass).toBe('vanguard')
    expect(awakenedCard.power).toBeGreaterThanOrEqual(200)

    const gearAfter = computeRpgGearProgression(useAetherStore.getState().db, workouts, 7, rpgAfter.levelInfo.level)
    expect(gearAfter.rpgClass).toBe('vanguard')
    expect(gearAfter.weaponTier).toBeGreaterThanOrEqual(2)
  })

  it('encodes/decodes offline signed QR Fighter Cards, runs tactical 1v1 duels, and preserves /aether/character inside BattleView', async () => {
    const today = getTodayIso()
    const myCard = buildPlayerFighterCard(useAetherStore.getState().db, [], today)
    const qrString = encodeFighterQrPayload(myCard)
    expect(qrString.startsWith('AETHER1:')).toBe(true)

    const decoded = decodeFighterQrPayload(qrString)
    expect(decoded).not.toBeNull()
    expect(decoded?.name).toBe(myCard.name)
    expect(decoded?.power).toBe(myCard.power)
    expect(decoded?.rpgClass).toBe('initiate')

    // Tampered QR payload must be rejected by FNV-1a signature
    expect(decodeFighterQrPayload(qrString.slice(0, -3) + 'XYZ')).toBeNull()

    // Deterministic 1v1 combat actions: Strike, Dodge & Counter, Guard, Escape
    let session = createDuelSession(myCard, BUILTIN_SPARRING_RIVALS[0]!)
    session = stepDuelTurn(session, 'strike', () => 0.5)
    expect(session.opponentHp).toBeLessThan(session.opponent.maxHp)
    session = stepDuelTurn(session, 'dodge', () => 0.1) // triggers Perfect Dodge + Counter!
    expect(session.logs[0]).toContain('Perfect Dodge')
    const escaped = stepDuelTurn(session, 'escape', () => 0.05)
    expect(escaped.status).toBe('escaped')

    // Render BattleView on /aether/battle (Arena) and /aether/character (Character & Armory preserved route)
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    try {
      await act(async () => {
        root.render(
          <MemoryRouter initialEntries={['/aether/battle']}>
            <Routes>
              <Route path="/aether/battle" element={<BattleView />} />
              <Route path="/aether/character" element={<BattleView initialSection="character" />} />
            </Routes>
          </MemoryRouter>
        )
      })
      expect(host.textContent).toContain('1v1 Tactical Arena')
      expect(host.textContent).toContain('Normal Human')

      await act(async () => {
        root.render(
          <MemoryRouter key="char-router" initialEntries={['/aether/character']}>
            <Routes>
              <Route path="/aether/character" element={<BattleView initialSection="character" />} />
            </Routes>
          </MemoryRouter>
        )
      })
      expect(host.textContent).toContain('Earned Hunter Evolutions')
    } finally {
      act(() => root.unmount())
      host.remove()
    }
  })

  it('renders styled .ae-check grocery checkboxes, unified Settings Total Power, Focus Sprint reset control, and bottom-anchored system toast', async () => {
    const store = useAetherStore.getState()
    const today = getTodayIso()
    store.syncRpgWithGym([{ id: 'wk_audit_1', d: today, name: 'Push Day', vol: 4500, dur: 2700 }])

    const rpg = computeRpgSummary(useAetherStore.getState().db)
    const gear = computeRpgGearProgression(useAetherStore.getState().db, [{ id: 'wk_audit_1', d: today, name: 'Push Day', vol: 4500, dur: 2700 }], 1, rpg.levelInfo.level)
    const expectedTotalPower = rpg.levelInfo.powerScore + gear.totalGearPower
    expect(gear.totalGearPower).toBeGreaterThan(0)

    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)

    try {
      // 1. Nutrition -> Grocery uses .ae-check + .ae-row and clears purchased items
      await act(async () => {
        root.render(
          <MemoryRouter initialEntries={['/aether/nutrition']}>
            <Routes>
              <Route path="/aether/nutrition" element={<NutritionView />} />
            </Routes>
            <AetherSystemHudOverlay />
          </MemoryRouter>
        )
      })

      // Trigger an XP event so AetherSystemHudOverlay renders and verify bottom positioning (no top-right header overlap)
      await act(async () => {
        const tid = useAetherStore.getState().saveTask({
          title: 'Audit Toast Check',
          notes: '',
          category: 'Focus',
          priority: 'p1',
          dueDate: today,
          dueTime: null,
          recurring: 'none',
          subtasks: [],
          linkedGoalId: null,
        })
        useAetherStore.getState().toggleTaskComplete(tid)
      })

      const toast = document.body.querySelector('[data-testid="aether-system-toast"]') as HTMLElement | null
      expect(toast).not.toBeNull()
      expect(toast?.style.top).toBe('')
      expect(toast?.style.bottom).not.toBe('')

      const groceryTabBtn = Array.from(host.querySelectorAll('button')).find(b => b.textContent?.includes('Grocery'))!
      await act(async () => {
        groceryTabBtn.click()
      })

      await act(async () => {
        useAetherStore.getState().saveGroceryItem({
          name: 'Low-Fat Paneer',
          quantity: '500g',
          category: 'Nutrition',
          checked: false,
        })
      })

      const checkBtn = host.querySelector('button.ae-check') as HTMLButtonElement | null
      expect(checkBtn).not.toBeNull()
      expect(host.querySelector('button.ae-checkbox')).toBeNull()

      await act(async () => {
        checkBtn!.click()
      })
      expect(useAetherStore.getState().db.groceryList[0]?.checked).toBe(true)

      const clearBtn = Array.from(host.querySelectorAll('button')).find(b => b.textContent?.trim() === 'Clear Purchased')!
      expect(clearBtn).toBeDefined()
      await act(async () => {
        clearBtn.click()
      })
      expect(useAetherStore.getState().db.groceryList.length).toBe(0)

      // 2. Settings Commander card shows full Total Power (base + lifeScore + gear + streak) matching Home identically
      const afterStreaks = computeAllStreaks(useAetherStore.getState().db, [], today)
      const afterLifeScore = computeLifeScore(useAetherStore.getState().db, [], today)
      const afterTaskRpg = computeRpgSummary(
        useAetherStore.getState().db,
        afterLifeScore.totalScore,
        afterStreaks.overallDiscipline.current
      )
      const afterTaskGear = computeRpgGearProgression(
        useAetherStore.getState().db,
        [],
        afterStreaks.overallDiscipline.current,
        afterTaskRpg.levelInfo.level
      )
      const settingsExpectedPower = afterTaskRpg.levelInfo.powerScore + afterTaskGear.totalGearPower
      expect(afterTaskGear.totalGearPower).toBeGreaterThan(0)
      expect(expectedTotalPower).toBeGreaterThan(rpg.levelInfo.powerScore)

      await act(async () => {
        root.render(
          <MemoryRouter key="settings-router" initialEntries={['/aether/settings']}>
            <Routes>
              <Route path="/aether/settings" element={<AetherSettingsView />} />
            </Routes>
          </MemoryRouter>
        )
      })
      expect(host.textContent).toContain(`Power ${settingsExpectedPower}`)

      // 3. Home renders identical Total Power and exposes accessible Focus Sprint Reset control when running
      await act(async () => {
        root.render(
          <MemoryRouter key="home-router" initialEntries={['/aether/home']}>
            <Routes>
              <Route path="/aether/home" element={<DashboardView />} />
            </Routes>
          </MemoryRouter>
        )
      })
      expect(host.textContent).toContain(`PWR ${settingsExpectedPower}`)
      const timerBtn = Array.from(host.querySelectorAll('button')).find(b => b.textContent?.includes('25:00'))!
      expect(timerBtn).toBeDefined()
      await act(async () => {
        timerBtn.click()
      })
      const resetTimerBtn = host.querySelector('button[aria-label="Reset focus timer"]') as HTMLButtonElement | null
      expect(resetTimerBtn).not.toBeNull()
      await act(async () => {
        resetTimerBtn!.click()
      })
      expect(host.querySelector('button[aria-label="Reset focus timer"]')).toBeNull()
    } finally {
      act(() => root.unmount())
      host.remove()
    }
  })
})
