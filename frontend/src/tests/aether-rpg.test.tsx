// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { hydrateStateWithDefaults, createDefaultCharacter } from '../database/storage.ts'
import { calibrateCharacterPhysique } from '../database/physiqueEngine.ts'
import { computeAllStreaks, computeDateSetStreak } from '../database/streakEngine.ts'
import { computeRpgSummary, evaluateRewardUnlock } from '../database/rpgEngine.ts'
import { computeRpgGearProgression } from '../database/rpgLoadoutEngine.ts'
import { computeWealthSummary } from '../database/financeEngine.ts'
import { getTodayIso, isoDateOffset } from '../database/lifeScoreEngine.ts'
import { useAetherStore } from '../database/useAetherStore.ts'
import CharacterHubView from '../life/CharacterHubView.tsx'
import QuestBoardView from '../life/QuestBoardView.tsx'
import RewardStoreView from '../life/RewardStoreView.tsx'
import BodyProgressView from '../life/BodyProgressView.tsx'
import HealthInvestmentView from '../life/HealthInvestmentView.tsx'

describe('AETHER v2 — 3D Character, RPG XP, Quests, Streaks, Rewards & Wealth', () => {
  beforeEach(async () => {
    ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
    localStorage.clear()
    await useAetherStore.getState().resetAetherData()
  })

  it('migrates v1 state non-destructively to v2 while preserving profile, habits, and weight logs', () => {
    const legacyV1 = {
      version: 1,
      updatedAt: 1700000000000,
      profile: {
        name: 'Athul',
        tagline: 'Build your life.',
        currency: 'INR' as const,
        auraAccent: 'violet' as const,
        customAccentHex: null,
        pinHash: null,
        lockEnabled: false,
        notificationsEnabled: true,
        dailyBriefingTime: '07:00',
        hydrationReminder: true,
        lifeScoreWeights: { habits: 20, tasks: 20, fitness: 20, learning: 15, finance: 15, goals: 10 },
      },
      weightLogs: [{ date: '2026-12-01', weightKg: 81.4, note: 'v1 weigh-in' }],
      habits: [
        {
          id: 'h_v1',
          title: 'Creatine 5g',
          description: '',
          category: 'nutrition' as const,
          frequency: 'daily' as const,
          targetDaysPerWeek: 7,
          customDays: [],
          reminderTime: null,
          color: '#10b981',
          createdAt: 1,
          archived: false,
          logs: { '2026-12-01': 'done' as const },
        },
      ],
    }

    const migrated = hydrateStateWithDefaults(legacyV1)
    expect(migrated.version).toBe(2)
    expect(migrated.character.displayName).toBe('Athul')
    expect(migrated.character.weightKg).toBe(81.4)
    expect(migrated.habits[0]?.title).toBe('Creatine 5g')
    expect(migrated.rpg.rewards.length).toBeGreaterThanOrEqual(3)
    expect(migrated.wealth.accounts).toEqual([])
  })

  it('calibrates physique using multi-factor biometrics & strength rather than BMI alone', () => {
    // Same height (178cm) & same high weight (92kg, BMI 29.0), completely different body compositions!
    const sedentaryHighBf = {
      ...createDefaultCharacter('UserA'),
      heightCm: 178,
      weightKg: 92,
      bodyFatPct: 29,
      experienceLevel: 'beginner' as const,
      measurements: { waistCm: 99, chestCm: 101, armCm: 33, thighCm: 56, shoulderCm: null },
    }
    const muscularLifter = {
      ...createDefaultCharacter('UserB'),
      heightCm: 178,
      weightKg: 92,
      bodyFatPct: 14,
      experienceLevel: 'advanced' as const,
      strengthStats: { benchKg: 130, squatKg: 175, deadliftKg: 215, ohpKg: 82 },
      measurements: { waistCm: 80, chestCm: 116, armCm: 42, thighCm: 64, shoulderCm: 126 },
    }

    const mSoft = calibrateCharacterPhysique(sedentaryHighBf, [], [], 1, 0)
    const mMuscular = calibrateCharacterPhysique(muscularLifter, [], [{ d: getTodayIso(), vol: 12000 }], 10, 14)

    expect(mSoft.bmi).toBe(mMuscular.bmi)
    expect(mSoft.category).toBe('higher_bf')
    expect(mMuscular.category).toBe('muscular')
    expect(mMuscular.shoulderWidth).toBeGreaterThan(mSoft.shoulderWidth)
    expect(mMuscular.waistWidth).toBeLessThan(mSoft.waistWidth)
    expect(mMuscular.bellyProminence).toBeLessThan(mSoft.bellyProminence)
  })

  it('awards idempotent XP for OpenGym workouts & Life actions without duplicate workout XP', () => {
    const store = useAetherStore.getState()
    const today = getTodayIso()
    const gymSession = { id: 'wk_unique_101', d: today, name: 'Heavy Push', vol: 9600, dur: 3600 }

    store.syncRpgWithGym([gymSession], 'Push Routine')
    const countAfterFirst = useAetherStore.getState().db.rpg.xpLedger.filter(
      e => e.dedupeKey === 'gym_workout_wk_unique_101'
    ).length
    const xpAfterFirst = computeRpgSummary(useAetherStore.getState().db).levelInfo.totalNetXp

    // Sync exact same OpenGym workout multiple times -> zero duplicate XP!
    store.syncRpgWithGym([gymSession], 'Push Routine')
    store.syncRpgWithGym([gymSession], 'Push Routine')

    const countAfterRepeat = useAetherStore.getState().db.rpg.xpLedger.filter(
      e => e.dedupeKey === 'gym_workout_wk_unique_101'
    ).length
    const xpAfterRepeat = computeRpgSummary(useAetherStore.getState().db).levelInfo.totalNetXp

    expect(countAfterFirst).toBe(1)
    expect(countAfterRepeat).toBe(1)
    expect(xpAfterRepeat).toBe(xpAfterFirst)
    expect(xpAfterRepeat).toBeGreaterThan(80)
  })

  it('applies negative XP for self-reported junk slips and missed habits, while excusing rest/illness days', () => {
    const store = useAetherStore.getState()
    const today = getTodayIso()
    const yesterday = isoDateOffset(today, -1)

    // Seed positive XP first so net XP stays above 0
    const tId = store.saveTask({
      title: 'Deep Work Sprint',
      notes: '',
      category: 'Work',
      priority: 'p1',
      dueDate: today,
      dueTime: null,
      recurring: 'none',
      subtasks: [],
      linkedGoalId: null,
      completed: true,
    })
    expect(tId).toBeTruthy()

    // Mark yesterday as Rest / Illness Day -> missed habit on yesterday MUST NOT deduct XP
    store.toggleExcusedDate(yesterday)
    const hId = store.saveHabit({
      title: 'Cold Shower',
      description: '',
      category: 'morning',
      frequency: 'daily',
      targetDaysPerWeek: 7,
      customDays: [],
      reminderTime: null,
      color: '#38bdf8',
    })
    store.setHabitStatus(hId, yesterday, 'missed')

    const missedExcusedEvent = useAetherStore
      .getState()
      .db.rpg.xpLedger.find(e => e.dedupeKey === `habit_missed_${hId}_${yesterday}`)
    expect(missedExcusedEvent).toBeUndefined()

    // Self-reported junk-food slip on non-excused today -> records negative VIT XP
    store.logSelfReportedPenalty('junk_food', 'Sugary pastry')
    const junkEvent = useAetherStore.getState().db.rpg.xpLedger.find(e => e.sourceType === 'self_reported')
    expect(junkEvent).toBeDefined()
    expect(junkEvent!.deltaXp).toBeLessThan(0)
  })

  it('supports none, gentle, and generous streak freeze policies accurately', () => {
    const today = '2026-12-05'
    // Active on Dec 5, Dec 4, skipped Dec 3 (1-day gap), active Dec 2 & Dec 1
    const activeSet = new Set(['2026-12-05', '2026-12-04', '2026-12-02', '2026-12-01'])
    const excused = new Set<string>()

    const strictRes = computeDateSetStreak(activeSet, excused, today, 'none', 2)
    const gentleRes = computeDateSetStreak(activeSet, excused, today, 'gentle', 2)

    expect(strictRes.current).toBe(2)
    expect(gentleRes.current).toBe(4)
    expect(gentleRes.freezesApplied).toBe(1)

    // 2 consecutive missed days bridged only by generous policy
    const twoGapSet = new Set(['2026-12-05', '2026-12-02', '2026-12-01'])
    expect(computeDateSetStreak(twoGapSet, excused, today, 'gentle', 2).current).toBe(1)
    expect(computeDateSetStreak(twoGapSet, excused, today, 'generous', 2).current).toBe(3)
  })

  it('verifies and unlocks the -5 kg weight-milestone reward from approved starting weight', () => {
    const store = useAetherStore.getState()
    const today = getTodayIso()

    store.approveStartingWeight(85.0)
    store.saveBodyLog({
      date: isoDateOffset(today, -10),
      weightKg: 82.0,
      bodyFatPct: 21,
      waistCm: 88,
      chestCm: null,
      armCm: null,
      thighCm: null,
      shoulderCm: null,
      sleepHours: 7.5,
      frontPhotoId: null,
      sidePhotoId: null,
      backPhotoId: null,
      notes: 'Down 3kg',
    })

    let db = useAetherStore.getState().db
    let cheatReward = db.rpg.rewards.find(r => r.id === 'rw_5kg_cheat_meal')!
    let ev = evaluateRewardUnlock(cheatReward, db, 500, 5)
    expect(ev.unlocked).toBe(false)
    expect(ev.progressPct).toBe(60)

    // Log reaching 79.8 kg (-5.2 kg from 85.0 kg baseline!)
    store.saveBodyLog({
      date: today,
      weightKg: 79.8,
      bodyFatPct: 18.5,
      waistCm: 84,
      chestCm: null,
      armCm: null,
      thighCm: null,
      shoulderCm: null,
      sleepHours: 8,
      frontPhotoId: null,
      sidePhotoId: null,
      backPhotoId: null,
      notes: 'Hit 5kg milestone!',
    })

    db = useAetherStore.getState().db
    cheatReward = db.rpg.rewards.find(r => r.id === 'rw_5kg_cheat_meal')!
    ev = evaluateRewardUnlock(cheatReward, db, 500, 5)
    expect(ev.unlocked).toBe(true)
    expect(ev.canRedeemNow).toBe(true)

    const ok = store.redeemReward('rw_5kg_cheat_meal', 'Planned wood-fired pizza night')
    expect(ok).toBe(true)
    expect(useAetherStore.getState().db.rpg.rewards.find(r => r.id === 'rw_5kg_cheat_meal')!.redemptions).toHaveLength(1)
  })

  it('distinguishes Current Liquid Balance from Net Worth (Assets - Liabilities), Investments, and Bills', () => {
    const store = useAetherStore.getState()
    const today = getTodayIso()

    store.saveLiquidAccount({
      name: 'HDFC Primary',
      accountType: 'bank',
      institution: 'HDFC',
      balanceMinor: 12000000, // ₹1,20,000
    })
    store.saveSavingsGoal({
      name: 'Emergency Reserve',
      isEmergencyFund: true,
      targetMinor: 30000000,
      currentMinor: 8000000, // ₹80,000
      deadline: null,
    })
    store.saveInvestment({
      name: 'Nifty 50 ETF',
      symbol: 'NIFTYBEES',
      assetClass: 'etf',
      quantity: 500,
      buyPriceMinor: 20000,
      investedMinor: 10000000, // ₹1,00,000 invested
      currentValueMinor: 12500000, // ₹1,25,000 current (+25%)
      notes: '',
    })
    store.saveLiability({
      name: 'Bike Loan',
      category: 'loan',
      principalMinor: 10000000,
      remainingMinor: 4500000, // ₹45,000 remaining debt
      interestRatePct: 9.0,
      dueDay: 5,
    })
    const billId = store.saveBill({
      title: 'Fiber Wi-Fi',
      category: 'Wi-Fi',
      amountMinor: 99900, // ₹999
      dueDate: today,
      recurrence: 'monthly',
      paid: false,
      lastPaidDate: null,
      autoLogExpense: true,
    })

    const w = computeWealthSummary(useAetherStore.getState().db, today)
    expect(w.currentBalanceMinor).toBe(12000000)
    expect(w.totalAssetsMinor).toBe(32500000) // 1.2L + 0.8L + 1.25L = 3.25L
    expect(w.totalLiabilitiesMinor).toBe(4500000)
    expect(w.netWorthMinor).toBe(28000000) // ₹2,80,000 Net Worth
    expect(w.investmentsReturnMinor).toBe(2500000)
    expect(w.investmentsReturnPct).toBe(25)

    // Pay recurring bill -> advances due date 1 month + logs expense + awards WLT XP
    store.markBillPaid(billId, today)
    const updatedBill = useAetherStore.getState().db.wealth.bills.find(b => b.id === billId)!
    expect(updatedBill.dueDate > today).toBe(true)
    expect(useAetherStore.getState().db.transactions.some(tx => tx.title === 'Fiber Wi-Fi')).toBe(true)
    expect(computeAllStreaks(useAetherStore.getState().db, [], today).policy).toBe('gentle')
  })

  it('upgrades 3D RPG weapons, shields, armor tiers, and orbiting relics deterministically from real tasks, habits, workouts, and study', () => {
    const store = useAetherStore.getState()
    const today = getTodayIso()

    // Initial state: Level 1 Bronze starts as Normal Human ('initiate'), Tier 0 weapon, Tier 0 offhand, Tier 1 base armor, 0 relics
    let gear = computeRpgGearProgression(useAetherStore.getState().db, [], 0, 1)
    expect(gear.rpgClass).toBe('initiate')
    expect(gear.weaponTier).toBe(0)
    expect(gear.shieldTier).toBe(0)
    expect(gear.armorTier).toBe(1)
    expect(gear.relicCount).toBe(0)

    // Complete 1 task -> forges Tier 1 Broadsword!
    const t1 = store.saveTask({
      title: 'Finish OS Assignment',
      notes: '',
      category: 'Academic',
      priority: 'p1',
      dueDate: today,
      dueTime: null,
      recurring: 'none',
      subtasks: [],
      linkedGoalId: null,
    })
    store.toggleTaskComplete(t1)

    // Complete 2 habit check-ins -> equips Tier 1 Offhand Shield!
    const h1 = store.saveHabit({
      title: 'Morning Hydration',
      description: '',
      category: 'morning',
      frequency: 'daily',
      targetDaysPerWeek: 7,
      customDays: [],
      reminderTime: null,
      color: '#f0643b',
    })
    store.setHabitStatus(h1, isoDateOffset(today, -1), 'done')
    store.setHabitStatus(h1, today, 'done')

    // Log a 45m study session -> awakens 1 Orbiting Arcane Relic!
    const subId = store.saveSubject({ name: 'Algorithms', category: 'technical', color: '#3b82f6', targetHoursPerWeek: 6 })
    store.addStudySession({
      subjectId: subId,
      courseId: null,
      date: today,
      durationMinutes: 45,
      topic: 'Graph Traversal',
      notes: '',
      fromPomodoro: true,
    })

    // At Level 3, attempting to switch to Shadow Monarch stays gated to Normal Human ('initiate')
    store.updateCharacter({
      appearance: { ...useAetherStore.getState().db.character.appearance, rpgClass: 'shadow_rogue' },
    })
    gear = computeRpgGearProgression(
      useAetherStore.getState().db,
      [{ id: 'w1', d: today, name: 'Pull Day', vol: 7800 }],
      2,
      3
    )
    expect(gear.rpgClass).toBe('initiate')
    expect(gear.weaponTier).toBe(1)
    expect(gear.slots.weapon.itemName).toBe('Initiate Training Longsword')
    expect(gear.shieldTier).toBe(1)
    expect(gear.armorTier).toBe(2)
    expect(gear.relicCount).toBe(1)
    expect(gear.totalGearPower).toBeGreaterThan(100)

    // Once awakened to Level 22+, Shadow Monarch unlocks with its class-specific Runic Fang progression
    const awakenedState = JSON.parse(JSON.stringify(useAetherStore.getState().db))
    awakenedState.character.appearance.rpgClass = 'shadow_rogue'
    const monarchGear = computeRpgGearProgression(
      awakenedState,
      [{ id: 'w1', d: today, name: 'Pull Day', vol: 7800 }],
      2,
      22
    )
    expect(monarchGear.rpgClass).toBe('shadow_rogue')
    expect(monarchGear.slots.weapon.itemName).toBe('Shadow Iron Dirk')
  })

  it('renders CharacterHub, QuestBoard, RewardStore, BodyProgress, and HealthInvestment views cleanly', async () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)

    const views = [
      <CharacterHubView />,
      <QuestBoardView />,
      <RewardStoreView />,
      <BodyProgressView />,
      <HealthInvestmentView />,
    ]

    for (const v of views) {
      await act(async () => {
        root.render(<MemoryRouter>{v}</MemoryRouter>)
      })
      expect(container.textContent?.length).toBeGreaterThan(30)
    }

    await act(async () => {
      root.unmount()
    })
    container.remove()
  })
})
