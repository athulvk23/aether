// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { useAetherStore } from '../database/useAetherStore.ts'
import { computeMonthFinanceSummary, computeWealthSummary } from '../database/financeEngine.ts'
import { analyzeFinancialIntelligence } from '../database/financialIntelligence.ts'
import { analyzePersonalIntelligence } from '../database/personalIntelligence.ts'
import { computeRpgSummary, deriveCommanderSkillsAndPerks } from '../database/rpgEngine.ts'
import { getTodayIso, isoDateOffset } from '../database/lifeScoreEngine.ts'
import DashboardView from '../life/DashboardView.tsx'
import CharacterHubView from '../life/CharacterHubView.tsx'
import LifeLauncherView from '../life/LifeLauncherView.tsx'
import FinanceView from '../life/FinanceView.tsx'
import NutritionView from '../life/NutritionView.tsx'
import LearningView from '../life/LearningView.tsx'
import NetworkView from '../life/NetworkView.tsx'
import MemoriesView from '../life/MemoriesView.tsx'
import UnifiedCalendarView from '../life/UnifiedCalendarView.tsx'
import WeeklyInsightsView from '../life/WeeklyInsightsView.tsx'
import AetherSettingsView from '../life/AetherSettingsView.tsx'

describe('AETHER Silver Cosmic Edition — Cross-Module Integrity, Financial & Personal Intelligence', () => {
  beforeEach(async () => {
    ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
    localStorage.clear()
    await useAetherStore.getState().resetAetherData()
  })

  it('maintains atomic account balances across linked income, expenses, edits, deletes, and transfers', () => {
    const store = useAetherStore.getState()
    const today = getTodayIso()
    const monthKey = today.slice(0, 7)

    const bankId = store.saveLiquidAccount({
      name: 'HDFC Checking',
      accountType: 'bank',
      institution: 'HDFC',
      balanceMinor: 5000000, // ₹50,000
    })
    const cashId = store.saveLiquidAccount({
      name: 'Cash Wallet',
      accountType: 'cash',
      institution: '',
      balanceMinor: 500000, // ₹5,000
    })

    // Linked expense deducts from bank account
    const expId = store.saveTransaction({
      kind: 'expense',
      amountMinor: 120000, // ₹1,200
      category: 'Food & Dining',
      title: 'Protein Groceries',
      note: '',
      date: today,
      recurring: 'none',
      accountId: bankId,
    })
    expect(useAetherStore.getState().db.wealth.accounts.find(a => a.id === bankId)?.balanceMinor).toBe(4880000)

    // Transfer between accounts updates both balances AND does NOT inflate monthly income/expenses!
    const trfId = store.saveTransaction({
      kind: 'transfer',
      amountMinor: 300000, // ₹3,000 ATM withdrawal
      category: 'Transfer',
      title: 'ATM Cash Withdrawal',
      note: '',
      date: today,
      recurring: 'none',
      accountId: bankId,
      toAccountId: cashId,
    })

    let db = useAetherStore.getState().db
    expect(db.wealth.accounts.find(a => a.id === bankId)?.balanceMinor).toBe(4580000)
    expect(db.wealth.accounts.find(a => a.id === cashId)?.balanceMinor).toBe(800000)

    const summary = computeMonthFinanceSummary(db.transactions, db.budgets, monthKey)
    expect(summary.expenseMinor).toBe(120000)
    expect(summary.incomeMinor).toBe(0)
    expect(summary.transferMinor).toBe(300000)

    // Total liquid balance after internal transfer remains ₹53,800 (55,000 - 1,200)
    expect(computeWealthSummary(db, today).currentBalanceMinor).toBe(5380000)

    // Deleting transactions cleanly reverses their exact balance impact
    store.deleteTransaction(trfId)
    store.deleteTransaction(expId)
    db = useAetherStore.getState().db
    expect(db.wealth.accounts.find(a => a.id === bankId)?.balanceMinor).toBe(5000000)
    expect(db.wealth.accounts.find(a => a.id === cashId)?.balanceMinor).toBe(500000)
  })

  it('generates strictly data-grounded Financial Intelligence insights (MoM spend, upcoming bills, savings rate, allocation)', () => {
    const store = useAetherStore.getState()

    // Prior month: ₹4,000 Food & Dining
    store.saveTransaction({
      kind: 'expense',
      amountMinor: 400000,
      category: 'Food & Dining',
      title: 'Nov Food',
      note: '',
      date: '2026-11-12',
      recurring: 'none',
    })

    // Current target month (2026-12): ₹80,000 Income, ₹5,200 Food (+30% MoM!), ₹2,400 Upcoming Bill
    store.saveTransaction({
      kind: 'income',
      amountMinor: 8000000,
      category: 'Salary',
      title: 'Dec Salary',
      note: '',
      date: '2026-12-01',
      recurring: 'monthly',
    })
    store.saveTransaction({
      kind: 'expense',
      amountMinor: 520000,
      category: 'Food & Dining',
      title: 'Dec Food',
      note: '',
      date: '2026-12-05',
      recurring: 'none',
    })
    store.saveBill({
      title: 'Electricity & Wi-Fi',
      category: 'Electricity',
      amountMinor: 240000, // ₹2,400
      dueDate: '2026-12-12',
      recurrence: 'monthly',
      paid: false,
      lastPaidDate: null,
      autoLogExpense: true,
    })
    store.saveInvestment({
      name: 'Nifty 50 Index',
      symbol: 'NIFTY',
      assetClass: 'etf',
      quantity: 100,
      buyPriceMinor: 25000,
      investedMinor: 2500000,
      currentValueMinor: 3000000,
      notes: '',
    })

    const report = analyzeFinancialIntelligence(useAetherStore.getState().db, '2026-12-08', '2026-12')
    expect(report.upcoming14dBillsMinor).toBe(240000)
    expect(report.savingsRatePct).toBe(93.5)
    expect(report.allocation[0]?.assetClass).toBe('etf')
    expect(report.allocation[0]?.sharePct).toBe(100)
    expect(report.insights.some(i => i.title.includes('30% higher than last month'))).toBe(true)
    expect(report.insights.some(i => i.title.includes('₹2,400 in upcoming bills'))).toBe(true)
  })

  it('connects Nutrition (edit/grocery/XP), Learning (resources/side quests), Network (groups/interactions), and Personal Intelligence', () => {
    const store = useAetherStore.getState()
    const today = getTodayIso()
    const yesterday = isoDateOffset(today, -1)

    // 1. Overdue P1 task -> prioritized in Personal Intelligence recommended focus & alerts
    store.saveTask({
      title: 'Submit OS Lab Record',
      notes: '',
      category: 'Academic',
      priority: 'p1',
      dueDate: yesterday,
      dueTime: null,
      recurring: 'none',
      subtasks: [],
      linkedGoalId: null,
    })

    // 2. Nutrition meal + edit + grocery list + VIT XP
    const mealId = store.addMealEntry({
      date: today,
      mealType: 'breakfast',
      name: 'Oats & Whey',
      servings: 1,
      calories: 500,
      proteinG: 40,
      carbsG: 55,
      fatG: 10,
    })
    store.updateMealEntry(mealId, { proteinG: 155, calories: 720 })
    expect(useAetherStore.getState().db.mealLogs[0]?.proteinG).toBe(155)
    expect(
      useAetherStore.getState().db.rpg.xpLedger.some(e => e.dedupeKey === `nutrition_protein_hit_${today}`)
    ).toBe(true)

    const grocId = store.saveGroceryItem({
      name: 'Greek Yogurt',
      quantity: '500g',
      category: 'Dairy',
      checked: false,
    })
    store.toggleGroceryItem(grocId)
    expect(useAetherStore.getState().db.groceryList[0]?.checked).toBe(true)
    store.clearCheckedGroceries()
    expect(useAetherStore.getState().db.groceryList).toHaveLength(0)

    // 3. Learning resource -> generates Side Quest & completes idempotently
    const resId = store.saveLearningResource({
      subjectId: 'sub_os',
      courseId: null,
      title: 'Virtual Memory Problem Set',
      kind: 'problem_set',
      reference: 'Unit 4',
      completed: false,
    })
    expect(useAetherStore.getState().db.rpg.quests.some(q => q.dedupeKey === `sq_res_${resId}`)).toBe(true)
    store.toggleLearningResource(resId)
    expect(
      useAetherStore.getState().db.rpg.quests.find(q => q.dedupeKey === `sq_res_${resId}`)?.status
    ).toBe('claimed')

    // 4. Network Group & Interaction history
    const grpId = store.saveNetworkGroup({
      name: 'SRM KTR',
      category: 'college',
      subtitle: '12 peers',
      color: '#f59e0b',
    })
    const cntId = store.saveContact({
      name: 'Rohan',
      category: 'colleague',
      groupId: grpId,
      starred: true,
      phone: '',
      email: '',
      handle: '',
      birthday: null,
      notes: 'Lab partner',
      lastContactedDate: null,
      followUpDate: today,
    })

    const pi = analyzePersonalIntelligence(useAetherStore.getState().db, [], today, 'Push Day')
    expect(pi.overdueTasks).toHaveLength(1)
    expect(pi.recommendedFocus[0]?.title).toBe('Submit OS Lab Record')
    expect(pi.recommendedFocus[0]?.priorityBadge).toBe('OVERDUE')
    expect(pi.alerts.some(a => a.title.includes('Network Follow-Up'))).toBe(true)

    store.markContactedToday(cntId, isoDateOffset(today, 14), 'Reviewed OS notes')
    expect(useAetherStore.getState().db.contacts[0]?.interactions?.[0]?.summary).toBe('Reviewed OS notes')

    // 5. Commander Skills & Perks derived from single RPG engine
    const rpgSummary = computeRpgSummary(useAetherStore.getState().db)
    const skillsMeta = deriveCommanderSkillsAndPerks(rpgSummary, 4)
    expect(skillsMeta.skills).toHaveLength(6)
    expect(skillsMeta.perks.find(p => p.id === 'pk_momentum')?.active).toBe(true)
  })

  it('renders all 10 Silver Cosmic screens + Unified Calendar & Weekly Insights with the uploaded AETHER logo', async () => {
    const container = document.createElement('div')
    document.body.appendChild(container)
    const root = createRoot(container)

    const screens = [
      <DashboardView />,
      <CharacterHubView />,
      <LifeLauncherView />,
      <FinanceView />,
      <NutritionView />,
      <LearningView />,
      <NetworkView />,
      <MemoriesView />,
      <UnifiedCalendarView />,
      <WeeklyInsightsView />,
      <AetherSettingsView />,
    ]

    for (const screen of screens) {
      await act(async () => {
        root.render(<MemoryRouter>{screen}</MemoryRouter>)
      })
      expect(container.textContent?.length).toBeGreaterThan(25)
    }

    // Confirm uploaded Silver Cosmic AETHER logo asset is rendered as an <img> mark
    await act(async () => {
      root.render(
        <MemoryRouter>
          <DashboardView />
        </MemoryRouter>
      )
    })
    const logoImg = container.querySelector('img[alt="AETHER"]')
    expect(logoImg).not.toBeNull()

    await act(async () => {
      root.unmount()
    })
    container.remove()
  })
})
