// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { useAetherStore } from '../database/useAetherStore.ts'
import { computeHunterSystemStatus, computeRpgSummary } from '../database/rpgEngine.ts'
import { computeRpgGearProgression } from '../database/rpgLoadoutEngine.ts'
import { computeAllStreaks } from '../database/streakEngine.ts'
import { computeWealthSummary } from '../database/financeEngine.ts'
import { getTodayIso } from '../database/lifeScoreEngine.ts'
import DashboardView from '../life/DashboardView.tsx'
import HowItWorksView from '../life/HowItWorksView.tsx'
import { AetherBottomDock } from '../life/AetherUI.tsx'

describe('AETHER Full Automated Solo Leveling Gamification & All-Module Audit', () => {
  beforeEach(async () => {
    ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
    localStorage.clear()
    await useAetherStore.getState().resetAetherData()
  })

  it('automatically awards XP, clears all 5 Daily System Directives, grants +75 XP Clear Bonus, awakens Shadow Army, and upgrades 3D Gear across every module', () => {
    const today = getTodayIso()
    const store = useAetherStore.getState()

    // 0. Fresh state already spawns the 5 Automated Daily System Directives (never 0 missions!)
    store.syncRpgWithGym([], null)
    let db = useAetherStore.getState().db
    let rpg = computeRpgSummary(db)
    let hunter = computeHunterSystemStatus(db, rpg, [], today)
    expect(hunter.directives.length).toBe(5)
    expect(hunter.clearedCount).toBe(0)
    expect(hunter.bonusClaimed).toBe(false)

    // 1. TASKS + FOCUS SPRINT -> FOC XP + Directive #1 + Mainhand Weapon & Greathelm!
    const taskId = store.saveTask({
      title: 'Complete System Architecture Audit',
      notes: 'Verify every module',
      category: 'Engineering',
      priority: 'p1',
      dueDate: today,
      dueTime: null,
      recurring: 'none',
      subtasks: [{ id: 'st1', title: 'Check store', done: false }],
      linkedGoalId: null,
    })
    store.toggleSubtask(taskId, 'st1')
    store.toggleTaskComplete(taskId)
    store.updateDailyFocus(today, cur => ({
      ...cur,
      focusMinutesLogged: 30,
      priorities: cur.priorities.map((p, idx) => (idx === 0 ? { ...p, text: 'Ship v2.3', done: true } : p)),
    }))

    // 2. HABITS + BODY WEIGH-IN + OPENGYM WORKOUT -> DEX, VIT, STR XP + Directive #2 + Shield & Armor!
    const habitId = store.saveHabit({
      title: 'Morning Mobility & Creatine',
      description: '10 mins mobility',
      category: 'morning',
      frequency: 'daily',
      targetDaysPerWeek: 7,
      customDays: [],
      reminderTime: '07:00',
      color: '#f0643b',
    })
    store.setHabitStatus(habitId, today, 'done')
    const habitId2 = store.saveHabit({
      title: 'Evening Stretch',
      description: '',
      category: 'personal',
      frequency: 'daily',
      targetDaysPerWeek: 7,
      customDays: [],
      reminderTime: null,
      color: '#10b981',
    })
    store.setHabitStatus(habitId2, today, 'done')

    store.saveBodyLog({
      date: today,
      weightKg: 77.6,
      bodyFatPct: 14.5,
      waistCm: 79,
      chestCm: 106,
      armCm: 38,
      thighCm: 58,
      shoulderCm: 122,
      sleepHours: 7.8,
      frontPhotoId: null,
      sidePhotoId: null,
      backPhotoId: null,
      notes: 'Lean check-in',
    })

    const gymWorkouts = [{ id: 'wk_audit_1', d: today, name: 'Heavy Upper Push', vol: 10400, dur: 3600 }]
    store.syncRpgWithGym(gymWorkouts, 'Upper Push')

    // 3. NUTRITION (MEALS + 2.0L WATER) -> VIT XP + Directive #3!
    store.addMealEntry({
      date: today,
      mealType: 'breakfast',
      name: 'Whey Oats & Eggs',
      servings: 1,
      calories: 680,
      proteinG: 58,
      carbsG: 72,
      fatG: 18,
    })
    store.addMealEntry({
      date: today,
      mealType: 'dinner',
      name: 'Grilled Chicken & Rice',
      servings: 1,
      calories: 820,
      proteinG: 92,
      carbsG: 88,
      fatG: 16,
    })
    store.setWaterMl(today, 2000)

    // 4. FINANCE (ACCOUNT + EXPENSE + INCOME + PAID BILL + SAVINGS + INVESTMENT) -> WLT XP + Directive #4 + Clear Bonus (+75 XP)!
    const accId = store.saveLiquidAccount({
      name: 'Primary Checking',
      accountType: 'bank',
      balanceMinor: 5_000_000, // ₹50,000.00
      institution: 'HDFC',
    })
    store.saveTransaction({
      kind: 'expense',
      amountMinor: 45_000, // ₹450.00
      category: 'Food & Dining',
      title: 'Post-workout meal',
      note: '',
      date: today,
      recurring: 'none',
      accountId: accId,
    })
    store.saveTransaction({
      kind: 'income',
      amountMinor: 1_500_000, // ₹15,000.00
      category: 'Freelance',
      title: 'Client Milestone',
      note: '',
      date: today,
      recurring: 'none',
      accountId: accId,
    })
    const billId = store.saveBill({
      title: 'Fiber Wi-Fi',
      amountMinor: 99_900, // ₹999.00
      category: 'Wi-Fi',
      dueDate: today,
      recurrence: 'monthly',
      paid: false,
      lastPaidDate: null,
      autoLogExpense: true,
    })
    store.markBillPaid(billId, today)

    const savId = store.saveSavingsGoal({
      name: 'Emergency Reserve',
      targetMinor: 10_000_000,
      currentMinor: 0,
      deadline: null,
      isEmergencyFund: true,
    })
    store.adjustSavingsGoal(savId, 500_000, 'Monthly deposit', today)

    store.saveInvestment({
      name: 'Nifty 50 Index ETF',
      symbol: 'NIFTYBEES',
      assetClass: 'etf',
      quantity: 100,
      buyPriceMinor: 25_000,
      investedMinor: 2_500_000,
      currentValueMinor: 2_750_000,
      notes: '',
    })

    // 5. REFLECTION, MEMORIES, LEARNING, GOALS & NETWORK -> INT/FOC/DEX XP + Directive #5 + Orbiting Arcane Relic!
    store.saveJournalEntry({
      date: today,
      title: 'High-conviction execution day',
      content: 'Cleared every directive cleanly.',
      mood: 5,
      energy: 5,
      tags: ['win'],
    })
    store.saveMemory({
      date: today,
      title: 'Evening Ride',
      description: '22 km city loop',
      kind: 'ride',
      tags: ['ride'],
      locationName: 'Coast Road',
      lat: null,
      lng: null,
      rideStats: { vehicle: 'Bike', startPoint: 'Home', endPoint: 'Coast', distanceKm: 22, durationMin: 45 },
      photoIds: [],
    })
    const subId = store.saveSubject({
      name: 'Distributed Systems',
      category: 'technical',
      color: '#3b82f6',
      targetHoursPerWeek: 6,
    })
    store.addStudySession({
      subjectId: subId,
      courseId: null,
      date: today,
      durationMinutes: 60,
      topic: 'Raft Consensus',
      notes: '',
      fromPomodoro: true,
    })
    store.saveStudyNote({
      subjectId: subId,
      title: 'Leader Election Notes',
      content: 'Term numbers increase monotonically.',
      tags: ['raft'],
    })
    const resId = store.saveLearningResource({
      subjectId: subId,
      courseId: null,
      title: 'Raft Paper PDF',
      kind: 'article',
      reference: 'raft.github.io',
      completed: false,
    })
    store.toggleLearningResource(resId)

    const goalId = store.saveGoal({
      title: 'Hit 12% Body Fat & S-Rank Conditioning',
      description: '12-week cut',
      category: 'fitness',
      horizon: 'short',
      deadline: today,
      status: 'active',
      manualProgress: 50,
      useTaskProgress: false,
      milestones: [{ id: 'ms1', title: 'Week 1 Macro Streak', done: false, targetDate: null }],
      reminderDate: null,
    })
    store.toggleGoalMilestone(goalId, 'ms1')

    const contactId = store.saveContact({
      name: 'Rohan (Training Partner)',
      category: 'fitness',
      groupId: null,
      starred: true,
      phone: '',
      email: '',
      handle: '',
      birthday: null,
      notes: 'Spotter on bench days',
      lastContactedDate: null,
      followUpDate: today,
    })
    store.markContactedToday(contactId, null, 'Trained heavy push together')

    // VERIFY ALL AUTOMATED OUTCOMES!
    db = useAetherStore.getState().db
    const streaks = computeAllStreaks(db, gymWorkouts, today)
    rpg = computeRpgSummary(db, 85, streaks.overallDiscipline.current)
    hunter = computeHunterSystemStatus(db, rpg, gymWorkouts, today)
    const gear = computeRpgGearProgression(db, gymWorkouts, streaks.overallDiscipline.current, rpg.levelInfo.level)
    const wealth = computeWealthSummary(db, today)

    // All 5 Daily Directives automatically cleared + +75 XP Daily Clear Bonus claimed!
    expect(hunter.clearedCount).toBe(5)
    expect(hunter.bonusClaimed).toBe(true)

    // Level & All 6 Hunter Stats grew automatically above base 10!
    expect(rpg.levelInfo.level).toBeGreaterThanOrEqual(3)
    expect(rpg.attributes.STR.statValue).toBeGreaterThanOrEqual(11)
    expect(rpg.attributes.DEX.statValue).toBeGreaterThanOrEqual(11)
    expect(rpg.attributes.INT.statValue).toBeGreaterThanOrEqual(11)
    expect(rpg.attributes.VIT.statValue).toBeGreaterThanOrEqual(11)
    expect(rpg.attributes.WLT.statValue).toBeGreaterThanOrEqual(11)
    expect(rpg.attributes.FOC.statValue).toBeGreaterThanOrEqual(11)

    // All 6 Shadow Commanders automatically extracted once all 6 stats hit 11!
    expect(hunter.extractedShadowCount).toBe(6)

    // 3D Hero Armory automatically upgraded across Weapon, Shield, Armor, Helm & Orbiting Relic!
    expect(gear.weaponTier).toBeGreaterThanOrEqual(1)
    expect(gear.shieldTier).toBeGreaterThanOrEqual(1)
    expect(gear.armorTier).toBeGreaterThanOrEqual(2)
    expect(gear.helmUnlocked).toBe(true)
    expect(gear.relicCount).toBeGreaterThanOrEqual(1)

    // Financial calculations remain minor-unit exact:
    // ₹50,000 - ₹450 + ₹15,000 = ₹64,550.00 (6,455,000 paise; markBillPaid logs an unlinked expense unless accountId set)
    expect(wealth.currentBalanceMinor).toBe(6_455_000)
    expect(wealth.investmentsCurrentMinor).toBe(2_750_000)
    expect(wealth.savingsGoalsMinor).toBe(500_000)
    expect(wealth.netWorthMinor).toBe(6_455_000 + 500_000 + 2_750_000)
  })

  it('renders Solo Leveling Home Ground, reactive [SYSTEM] HUD toast, and all 4 How It Works tabs interactively', async () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)

    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/aether/home']}>
          <DashboardView />
          <AetherBottomDock />
        </MemoryRouter>
      )
    })

    expect(container.textContent).toContain('SYSTEM')
    expect(container.textContent).toContain('Daily Directives')
    expect(container.textContent).toContain('Dungeon Gates')
    expect(container.textContent).toContain('Shadow Army')
    expect(container.textContent).toContain('How It Works')

    // Trigger a live XP action while mounted -> verify [SYSTEM NOTIFICATION] toast portals to document.body!
    await act(async () => {
      useAetherStore.getState().setWaterMl(getTodayIso(), 1000)
    })
    const toast = document.querySelector('[data-testid="aether-system-toast"]')
    expect(toast).not.toBeNull()
    expect(toast?.textContent).toContain('VIT XP')

    // Render HowItWorksView and click all 4 tabs
    await act(async () => {
      root.render(
        <MemoryRouter initialEntries={['/aether/guide']}>
          <HowItWorksView />
        </MemoryRouter>
      )
    })
    expect(container.textContent).toContain('How AETHER Works')
    expect(container.textContent).toContain('You never type fake XP')

    const segBtns = Array.from(container.querySelectorAll('.ae-seg-btn')) as HTMLButtonElement[]
    expect(segBtns.length).toBe(4)

    for (const btn of segBtns) {
      await act(async () => {
        btn.click()
      })
      expect(container.textContent?.length).toBeGreaterThan(200)
    }

    await act(async () => {
      root.unmount()
    })
    container.remove()
  })
})
