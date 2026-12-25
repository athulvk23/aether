import type { AetherDatabaseState, InvestmentAssetClass } from './types.ts'
import {
  computeMonthFinanceSummary,
  computeWealthSummary,
  formatMinor,
  previousMonthKey,
} from './financeEngine.ts'
import { isoDateOffset } from './lifeScoreEngine.ts'

export type InsightSeverity = 'positive' | 'warning' | 'critical' | 'info'

export interface FinancialInsight {
  id: string
  severity: InsightSeverity
  basis: 'fact' | 'estimate'
  title: string
  detail: string
  actionRoute: string
}

export interface AssetAllocationItem {
  assetClass: InvestmentAssetClass
  label: string
  valueMinor: number
  sharePct: number
}

export interface FinancialIntelligenceReport {
  monthKey: string
  savingsRatePct: number
  dailyBurnMinor: number
  projectedMonthExpenseMinor: number
  netWorthMonthDeltaMinor: number | null
  netWorthMonthDeltaPct: number | null
  upcoming14dBillsMinor: number
  overdueBillsCount: number
  allocation: AssetAllocationItem[]
  insights: FinancialInsight[]
}

const ASSET_LABELS: Record<InvestmentAssetClass, string> = {
  stock: 'Stocks',
  mutual_fund: 'Mutual Funds',
  etf: 'ETFs',
  fd: 'Fixed Deposits',
  other: 'Other Assets',
}

function daysInMonth(monthKey: string): number {
  const parts = monthKey.split('-')
  const y = Number(parts[0] ?? 2026)
  const m = Number(parts[1] ?? 1)
  return new Date(y, m, 0).getDate()
}

/**
 * Centralized Financial Intelligence service.
 * Strictly analyzes real persisted transactions, budgets, bills, savings, accounts,
 * liabilities, and holdings — zero fabricated numbers.
 */
export function analyzeFinancialIntelligence(
  db: AetherDatabaseState,
  todayIso: string,
  targetMonthKey = todayIso.slice(0, 7)
): FinancialIntelligenceReport {
  const currency = db.profile.currency
  const curMonth = computeMonthFinanceSummary(db.transactions, db.budgets, targetMonthKey)
  const prevKey = previousMonthKey(targetMonthKey)
  const prevMonth = computeMonthFinanceSummary(db.transactions, db.budgets, prevKey)
  const wealth = computeWealthSummary(db, todayIso)

  const totalDays = daysInMonth(targetMonthKey)
  const isCurrentMonth = targetMonthKey === todayIso.slice(0, 7)
  const elapsedDays = isCurrentMonth
    ? Math.max(1, Math.min(totalDays, Number(todayIso.slice(8, 10)) || 1))
    : totalDays

  const dailyBurnMinor = Math.round(curMonth.expenseMinor / elapsedDays)
  const projectedMonthExpenseMinor = isCurrentMonth ? dailyBurnMinor * totalDays : curMonth.expenseMinor

  // Net worth change within targetMonthKey from real snapshots
  const monthSnaps = db.wealth.netWorthHistory
    .filter(s => s.date.slice(0, 7) <= targetMonthKey)
    .sort((a, b) => a.date.localeCompare(b.date))
  let netWorthMonthDeltaMinor: number | null = null
  let netWorthMonthDeltaPct: number | null = null
  if (monthSnaps.length >= 2) {
    const baseline =
      [...monthSnaps].reverse().find(s => s.date.slice(0, 7) < targetMonthKey) ?? monthSnaps[0]!
    const latest = monthSnaps[monthSnaps.length - 1]!
    if (latest.date !== baseline.date) {
      netWorthMonthDeltaMinor = latest.netWorthMinor - baseline.netWorthMinor
      if (baseline.netWorthMinor > 0) {
        netWorthMonthDeltaPct =
          Math.round((netWorthMonthDeltaMinor * 1000) / baseline.netWorthMinor) / 10
      }
    }
  }

  // Upcoming 14-day & overdue bills
  const in14Iso = isoDateOffset(todayIso, 14)
  const due14 = wealth.upcomingBills.filter(b => b.dueDate <= in14Iso)
  const upcoming14dBillsMinor = due14.reduce((s, b) => s + b.amountMinor, 0)
  const overdueBillsCount = wealth.upcomingBills.filter(b => b.isOverdue).length

  // Investment Asset Class Allocation
  const byClass: Record<InvestmentAssetClass, number> = {
    stock: 0,
    mutual_fund: 0,
    etf: 0,
    fd: 0,
    other: 0,
  }
  for (const h of wealth.holdings) {
    byClass[h.assetClass] += h.currentValueMinor
  }
  const allocation: AssetAllocationItem[] = (Object.keys(byClass) as InvestmentAssetClass[])
    .filter(k => byClass[k] > 0)
    .map(k => ({
      assetClass: k,
      label: ASSET_LABELS[k],
      valueMinor: byClass[k],
      sharePct:
        wealth.investmentsCurrentMinor > 0
          ? Math.round((byClass[k] * 1000) / wealth.investmentsCurrentMinor) / 10
          : 0,
    }))
    .sort((a, b) => b.valueMinor - a.valueMinor)

  const insights: FinancialInsight[] = []

  // 1. Overdue or upcoming bills alert
  if (overdueBillsCount > 0) {
    insights.push({
      id: 'fin_overdue_bills',
      severity: 'critical',
      basis: 'fact',
      title: `${overdueBillsCount} overdue bill${overdueBillsCount === 1 ? '' : 's'} require settlement`,
      detail: `You have ${formatMinor(upcoming14dBillsMinor, currency)} due across overdue and next-14-day recurring bills.`,
      actionRoute: '/aether/finance',
    })
  } else if (upcoming14dBillsMinor > 0) {
    insights.push({
      id: 'fin_upcoming_bills',
      severity: 'info',
      basis: 'fact',
      title: `You have ${formatMinor(upcoming14dBillsMinor, currency)} in upcoming bills`,
      detail: `${due14.length} scheduled bill${due14.length === 1 ? '' : 's'} due within the next 14 days.`,
      actionRoute: '/aether/finance',
    })
  }

  // 2. Budget burn-rate risk (projection)
  if (
    isCurrentMonth &&
    curMonth.effectiveBudgetMinor > 0 &&
    elapsedDays >= 3 &&
    projectedMonthExpenseMinor > curMonth.effectiveBudgetMinor
  ) {
    const overMinor = projectedMonthExpenseMinor - curMonth.effectiveBudgetMinor
    insights.push({
      id: 'fin_burn_projection',
      severity: curMonth.expenseMinor > curMonth.effectiveBudgetMinor ? 'critical' : 'warning',
      basis: 'estimate',
      title:
        curMonth.expenseMinor > curMonth.effectiveBudgetMinor
          ? `Monthly budget exceeded by ${formatMinor(curMonth.expenseMinor - curMonth.effectiveBudgetMinor, currency)}`
          : 'Current spending pace may exceed your monthly budget',
      detail: `At ${formatMinor(dailyBurnMinor, currency)}/day, month-end spend projects to ${formatMinor(projectedMonthExpenseMinor, currency)} (+${formatMinor(overMinor, currency)} over limit).`,
      actionRoute: '/aether/finance',
    })
  }

  // 3. Month-over-Month category spend comparison
  if (curMonth.expenseMinor > 0 && prevMonth.expenseMinor > 0) {
    const prevMap = new Map(prevMonth.categoryBreakdown.map(c => [c.category, c.spentMinor]))
    for (const cat of curMonth.categoryBreakdown) {
      const prevCat = prevMap.get(cat.category) ?? 0
      if (prevCat > 0 && cat.spentMinor > prevCat * 1.15) {
        const pctUp = Math.round(((cat.spentMinor - prevCat) * 100) / prevCat)
        insights.push({
          id: `fin_mom_${cat.category}`,
          severity: 'warning',
          basis: 'fact',
          title: `${cat.category} spending is ${pctUp}% higher than last month`,
          detail: `${formatMinor(cat.spentMinor, currency)} in ${targetMonthKey} vs ${formatMinor(prevCat, currency)} in ${prevKey}.`,
          actionRoute: '/aether/finance',
        })
        break
      }
    }
  }

  // 4. Unusual single expense detection
  const monthExpenses = db.transactions.filter(
    t => t.kind === 'expense' && t.date.slice(0, 7) === targetMonthKey
  )
  if (monthExpenses.length >= 4) {
    const avgExp = curMonth.expenseMinor / monthExpenses.length
    const outlier = [...monthExpenses].sort((a, b) => b.amountMinor - a.amountMinor)[0]
    if (outlier && outlier.amountMinor >= avgExp * 2.5) {
      insights.push({
        id: 'fin_outlier_tx',
        severity: 'info',
        basis: 'fact',
        title: `Unusual large expense: ${outlier.title} (${formatMinor(outlier.amountMinor, currency)})`,
        detail: `This single ${outlier.category} outflow is ${(outlier.amountMinor / avgExp).toFixed(1)}x your average transaction this month.`,
        actionRoute: '/aether/finance',
      })
    }
  }

  // 5. Net worth change & positive savings rate
  if (netWorthMonthDeltaMinor !== null && netWorthMonthDeltaMinor !== 0) {
    const up = netWorthMonthDeltaMinor > 0
    insights.push({
      id: 'fin_nw_delta',
      severity: up ? 'positive' : 'warning',
      basis: 'fact',
      title: `Your net worth ${up ? 'increased' : 'decreased'} by ${formatMinor(Math.abs(netWorthMonthDeltaMinor), currency)}`,
      detail:
        netWorthMonthDeltaPct !== null
          ? `Recorded Net Worth moved ${up ? '+' : ''}${netWorthMonthDeltaPct}% across tracked snapshots.`
          : 'Based on recorded asset and liability snapshots.',
      actionRoute: '/aether/finance',
    })
  } else if (curMonth.incomeMinor > 0 && curMonth.savingsRatePct >= 20) {
    insights.push({
      id: 'fin_savings_rate',
      severity: 'positive',
      basis: 'fact',
      title: `Strong ${curMonth.savingsRatePct}% monthly savings rate`,
      detail: `Retained ${formatMinor(curMonth.netMinor, currency)} net positive cashflow in ${targetMonthKey}.`,
      actionRoute: '/aether/finance',
    })
  }

  // 6. Portfolio concentration check
  if (wealth.holdings.length >= 2 && allocation[0] && allocation[0].sharePct >= 75) {
    insights.push({
      id: 'fin_concentration',
      severity: 'info',
      basis: 'fact',
      title: `${allocation[0].sharePct}% of portfolio is concentrated in ${allocation[0].label}`,
      detail: 'Review asset allocation balance across equity, index ETFs, and fixed-income reserves.',
      actionRoute: '/aether/finance',
    })
  }

  return {
    monthKey: targetMonthKey,
    savingsRatePct: curMonth.savingsRatePct,
    dailyBurnMinor,
    projectedMonthExpenseMinor,
    netWorthMonthDeltaMinor,
    netWorthMonthDeltaPct,
    upcoming14dBillsMinor,
    overdueBillsCount,
    allocation,
    insights,
  }
}
