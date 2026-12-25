// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import {
  computeMonthFinanceSummary,
  formatMinor,
  minorToMajorString,
  parseMajorToMinor,
} from '../database/financeEngine.ts'
import {
  buildHabitHeatmap,
  computeGoalProgress,
  computeHabitStreak,
  computeLifeScore,
  getTodayIso,
  isoDateOffset,
} from '../database/lifeScoreEngine.ts'
import { hashPinCode, loadLocalSync } from '../database/storage.ts'
import { useAetherStore } from '../database/useAetherStore.ts'
import { useStore } from '../store/useStore.js'
import DashboardView from '../life/DashboardView.tsx'
import HabitsView from '../life/HabitsView.tsx'
import TasksView from '../life/TasksView.tsx'
import FinanceView from '../life/FinanceView.tsx'
import NutritionView from '../life/NutritionView.tsx'
import LearningView from '../life/LearningView.tsx'
import PersonalJournalView from '../life/PersonalJournalView.tsx'
import UnifiedCalendarView from '../life/UnifiedCalendarView.tsx'
import WeeklyInsightsView from '../life/WeeklyInsightsView.tsx'
import AetherSettingsView from '../life/AetherSettingsView.tsx'
import App from '../App.jsx'

describe('AETHER — Life OS Core Engine & Modules', () => {
  beforeEach(async () => {
    ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
    localStorage.clear()
    await useAetherStore.getState().resetAetherData()
  })

  it('parses and formats minor currency units (paise/cents) without floating-point drift', () => {
    expect(parseMajorToMinor('19.99', 'INR')).toBe(1999)
    expect(parseMajorToMinor('1,25,000.50', 'INR')).toBe(12500050)
    expect(parseMajorToMinor('499', 'INR')).toBe(49900)
    expect(parseMajorToMinor('1500', 'JPY')).toBe(1500)
    expect(minorToMajorString(1999, 'INR')).toBe('19.99')
    expect(formatMinor(12500000, 'INR')).toContain('₹')
  })

  it('tracks habits, streaks, missed days, and builds GitHub contribution heatmap', () => {
    const store = useAetherStore.getState()
    const today = getTodayIso()
    const yesterday = isoDateOffset(today, -1)
    const twoDaysAgo = isoDateOffset(today, -2)

    const hId = store.saveHabit({
      title: 'Morning Sunlight & Hydration',
      description: '500ml water + 10m sunlight',
      category: 'morning',
      frequency: 'daily',
      targetDaysPerWeek: 7,
      customDays: [],
      reminderTime: '06:30',
      color: '#7c5cff',
    })

    store.setHabitStatus(hId, twoDaysAgo, 'done')
    store.setHabitStatus(hId, yesterday, 'done')
    store.setHabitStatus(hId, today, 'done')

    const updatedHabit = useAetherStore.getState().db.habits.find(h => h.id === hId)!
    const streak = computeHabitStreak(updatedHabit, today)
    expect(streak.current).toBe(3)
    expect(streak.best).toBe(3)

    const heatmap = buildHabitHeatmap(useAetherStore.getState().db.habits, today, 4)
    expect(heatmap.length).toBeGreaterThanOrEqual(22)
    const todayCell = heatmap.find(c => c.date === today)
    expect(todayCell?.doneCount).toBe(1)
    expect(todayCell?.level).toBe(4)
  })

  it('manages tasks, subtasks, completion, and spawns recurring task occurrences', () => {
    const store = useAetherStore.getState()
    const today = getTodayIso()

    const tId = store.saveTask({
      title: 'Review Weekly Systems',
      notes: 'Audit goals and finance',
      category: 'Personal',
      priority: 'p1',
      dueDate: today,
      dueTime: '18:00',
      recurring: 'weekly',
      subtasks: [{ id: 's1', title: 'Check ledger', done: false }],
      linkedGoalId: null,
    })

    store.toggleSubtask(tId, 's1')
    expect(useAetherStore.getState().db.tasks.find(t => t.id === tId)?.subtasks[0]?.done).toBe(true)

    store.toggleTaskComplete(tId)
    const allTasks = useAetherStore.getState().db.tasks
    expect(allTasks.find(t => t.id === tId)?.completed).toBe(true)
    const spawned = allTasks.find(t => t.id !== tId && t.title === 'Review Weekly Systems')
    expect(spawned).toBeDefined()
    expect(spawned?.dueDate).toBe(isoDateOffset(today, 7))
    expect(spawned?.completed).toBe(false)
  })

  it('links goals to tasks and milestones and computes accurate progress', () => {
    const store = useAetherStore.getState()
    const today = getTodayIso()

    const gId = store.saveGoal({
      title: 'Ship AETHER APK',
      description: 'Complete Life OS build',
      category: 'career',
      horizon: 'short',
      deadline: isoDateOffset(today, 30),
      status: 'active',
      manualProgress: 0,
      useTaskProgress: true,
      milestones: [
        { id: 'm1', title: 'Database layer', done: true, targetDate: null },
        { id: 'm2', title: 'APK packaging', done: false, targetDate: null },
      ],
      reminderDate: null,
    })

    const t1 = store.saveTask({
      title: 'Write unit tests',
      notes: '',
      category: 'Dev',
      priority: 'p1',
      dueDate: today,
      dueTime: null,
      recurring: 'none',
      subtasks: [],
      linkedGoalId: gId,
    })

    expect(
      computeGoalProgress(
        useAetherStore.getState().db.goals.find(g => g.id === gId)!,
        useAetherStore.getState().db.tasks
      )
    ).toBe(33)

    store.toggleTaskComplete(t1)
    store.toggleGoalMilestone(gId, 'm2')

    expect(
      computeGoalProgress(
        useAetherStore.getState().db.goals.find(g => g.id === gId)!,
        useAetherStore.getState().db.tasks
      )
    ).toBe(100)
  })

  it('computes monthly budgets, category limits, alerts, rollover, and savings accurately', () => {
    const store = useAetherStore.getState()
    store.saveMonthlyBudget({
      monthKey: '2026-11',
      masterLimitMinor: 3000000,
      categoryLimitsMinor: {},
      rolloverEnabled: true,
    })
    store.saveTransaction({
      kind: 'expense',
      amountMinor: 2500000,
      category: 'Housing & Rent',
      title: 'Rent',
      note: '',
      date: '2026-11-05',
      recurring: 'monthly',
    })

    store.saveMonthlyBudget({
      monthKey: '2026-12',
      masterLimitMinor: 3000000,
      categoryLimitsMinor: { 'Food & Dining': 500000 },
      rolloverEnabled: true,
    })
    store.saveTransaction({
      kind: 'income',
      amountMinor: 8500000,
      category: 'Salary',
      title: 'Salary',
      note: '',
      date: '2026-12-01',
      recurring: 'monthly',
    })
    store.saveTransaction({
      kind: 'expense',
      amountMinor: 450000,
      category: 'Food & Dining',
      title: 'Groceries & Meals',
      note: '',
      date: '2026-12-03',
      recurring: 'none',
    })

    const db = useAetherStore.getState().db
    const dec = computeMonthFinanceSummary(db.transactions, db.budgets, '2026-12')
    expect(dec.rolloverMinor).toBe(500000)
    expect(dec.effectiveBudgetMinor).toBe(3500000)
    expect(dec.incomeMinor).toBe(8500000)
    expect(dec.expenseMinor).toBe(450000)
    expect(dec.netMinor).toBe(8050000)
    expect(dec.alerts.some(a => a.category === 'Food & Dining' && a.level === 'warning')).toBe(true)

    const savId = store.saveSavingsGoal({
      name: 'Emergency Fund',
      isEmergencyFund: true,
      targetMinor: 20000000,
      currentMinor: 5000000,
      deadline: null,
    })
    store.adjustSavingsGoal(savId, 1500000, 'December deposit')
    expect(useAetherStore.getState().db.savings.find(s => s.id === savId)?.currentMinor).toBe(6500000)
  })

  it('tracks nutrition, saved meals, learning sessions, journal, network, and computes real Life Score', () => {
    const store = useAetherStore.getState()
    const today = getTodayIso()

    const tplId = store.saveMealTemplate({
      name: 'High Protein Breakfast',
      mealType: 'breakfast',
      items: [{ name: 'Eggs + Oats + Whey', calories: 620, proteinG: 52, carbsG: 55, fatG: 16 }],
    })
    store.logSavedMealTemplate(tplId, today)
    store.setWaterMl(today, 2500)
    store.logWeightKg(today, 75.6, 'Morning check-in')

    const subId = store.saveSubject({
      name: 'Systems Engineering',
      category: 'technical',
      color: '#3b82f6',
      targetHoursPerWeek: 10,
    })
    store.addStudySession({
      subjectId: subId,
      courseId: null,
      date: today,
      durationMinutes: 60,
      topic: 'Storage Engines',
      notes: 'B-Trees vs LSM',
      fromPomodoro: true,
    })

    store.saveJournalEntry({
      date: today,
      title: 'Locked In',
      content: '# Strong execution today',
      mood: 5,
      energy: 5,
      tags: ['focus'],
    })

    store.saveContact({
      name: 'Arjun Nair',
      category: 'friend',
      starred: true,
      phone: '+919999999999',
      email: '',
      handle: '',
      birthday: today,
      notes: 'Training partner',
      lastContactedDate: today,
      followUpDate: null,
    })

    const score = computeLifeScore(
      useAetherStore.getState().db,
      [{ d: today, name: 'Push Day', vol: 8400 }],
      today
    )
    // Fitness (~15.4/20) + Learning (~11.4/15) = 27 when Habits/Tasks/Finance/Goals are empty
    expect(score.totalScore).toBeGreaterThanOrEqual(25)
    expect(score.categories).toHaveLength(6)
  })

  it('persists across localStorage reloads, hashes PINs, and performs full Master Backup & Restore', async () => {
    const store = useAetherStore.getState()
    store.updateProfile({ name: 'Athul' })
    store.saveHabit({
      title: 'Gym Session',
      description: '',
      category: 'gym',
      frequency: 'daily',
      targetDaysPerWeek: 6,
      customDays: [],
      reminderTime: null,
      color: '#22c55e',
    })

    const reloaded = loadLocalSync()
    expect(reloaded.profile.name).toBe('Athul')
    expect(reloaded.habits).toHaveLength(1)

    const h1 = await hashPinCode('2580')
    const h2 = await hashPinCode('2580')
    const h3 = await hashPinCode('0000')
    expect(h1).toBe(h2)
    expect(h1).not.toBe(h3)

    const gymSnapshot = useStore.getState().S
    const backup = await store.buildMasterBackup(gymSnapshot)
    expect(backup.schema).toBe('aether.master.backup.v1')

    await store.resetAetherData()
    expect(useAetherStore.getState().db.habits).toHaveLength(0)

    await store.restoreMasterBackup(backup)
    expect(useAetherStore.getState().db.profile.name).toBe('Athul')
    expect(useAetherStore.getState().db.habits[0]?.title).toBe('Gym Session')
  })

  it('renders Dashboard, Habits, Tasks, Finance, Nutrition, Learning, Journal, Calendar, Insights, and Settings views cleanly', async () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)

    const screens = [
      <DashboardView />,
      <HabitsView />,
      <TasksView />,
      <FinanceView />,
      <NutritionView />,
      <LearningView />,
      <PersonalJournalView />,
      <UnifiedCalendarView />,
      <WeeklyInsightsView />,
      <AetherSettingsView />,
    ]

    for (const view of screens) {
      await act(async () => {
        root.render(<MemoryRouter>{view}</MemoryRouter>)
      })
      expect(container.textContent?.length).toBeGreaterThan(20)
    }

    await act(async () => {
      root.unmount()
    })
    container.remove()
  })

  it('boots full integrated AETHER + OpenGym <App /> shell and navigates across Home, Gym, Life, Finance, and Settings', async () => {
    localStorage.setItem('gym_guest', '1')
    window.location.hash = '#/aether/home'

    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)

    await act(async () => {
      root.render(<App />)
    })

    // Verify AETHER Home Dashboard renders with Life Score & persistent 5-tab dock
    expect(container.textContent).toContain('AETHER — LIFE OS')
    expect(container.textContent).toContain('LIFE SCORE')

    const dockButtons = Array.from(container.querySelectorAll('.ae-dock-btn'))
    expect(dockButtons.length).toBe(5)
    expect(dockButtons.map(b => b.textContent?.trim())).toEqual(['Home', 'Gym', 'Battle', 'Life', 'Finance'])

    // Global header Settings button navigates cleanly to /aether/settings
    const settingsHeaderBtn = container.querySelector('button[aria-label="Profile & Settings"]')!
    expect(settingsHeaderBtn).not.toBeNull()
    await act(async () => {
      settingsHeaderBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })
    expect(window.location.hash).toBe('#/aether/settings')

    // Switch to Gym tab -> verifies real OpenGym Dashboard & AETHER Gym SubBar render
    const gymBtn = dockButtons.find(b => b.textContent?.includes('Gym'))!
    await act(async () => {
      gymBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })
    expect(container.textContent).toContain('AETHER GYM')
    expect(container.textContent).toContain('AETHER Gym')

    // Switch to Life Launcher tab
    const lifeBtn = Array.from(container.querySelectorAll('.ae-dock-btn')).find(b =>
      b.textContent?.includes('Life')
    )!
    await act(async () => {
      lifeBtn.dispatchEvent(new MouseEvent('click', { bubbles: true }))
    })
    expect(window.location.hash).toBe('#/aether/life')

    await act(async () => {
      root.unmount()
    })
    container.remove()
  })
})
