import type {
  AetherDatabaseState,
  BillItem,
  CurrencyCode,
  FinanceTransaction,
  InvestmentHolding,
  MonthlyBudgetConfig,
} from './types.ts'

export interface CurrencyMeta {
  code: CurrencyCode
  symbol: string
  decimals: number
  locale: string
  name: string
}

export const CURRENCIES: Record<CurrencyCode, CurrencyMeta> = {
  INR: { code: 'INR', symbol: '₹', decimals: 2, locale: 'en-IN', name: 'Indian Rupee (₹)' },
  USD: { code: 'USD', symbol: '$', decimals: 2, locale: 'en-US', name: 'US Dollar ($)' },
  EUR: { code: 'EUR', symbol: '€', decimals: 2, locale: 'en-IE', name: 'Euro (€)' },
  GBP: { code: 'GBP', symbol: '£', decimals: 2, locale: 'en-GB', name: 'British Pound (£)' },
  JPY: { code: 'JPY', symbol: '¥', decimals: 0, locale: 'ja-JP', name: 'Japanese Yen (¥)' },
  AED: { code: 'AED', symbol: 'AED ', decimals: 2, locale: 'en-AE', name: 'UAE Dirham (AED)' },
}

export const INCOME_CATEGORIES = [
  'Salary',
  'Freelance',
  'Investments',
  'Business',
  'Bonus',
  'Gift / Refund',
  'Other Income',
] as const

export const EXPENSE_CATEGORIES = [
  'Food & Dining',
  'Groceries & Nutrition',
  'Gym & Fitness',
  'Housing & Rent',
  'Transport & Fuel',
  'Utilities & Bills',
  'Education & Books',
  'Shopping & Gear',
  'Health & Medical',
  'Subscriptions',
  'Entertainment',
  'Other',
] as const

export const BILL_CATEGORIES = [
  'Rent',
  'Electricity',
  'Water',
  'Food',
  'Fuel',
  'Wi-Fi',
  'Bills',
  'Subscriptions',
  'Other',
] as const

/**
 * Converts a user-entered string/number (major units, e.g. "1250.75") into exact integer minor units (e.g. 125075)
 * using string-based digit arithmetic to avoid IEEE-754 floating-point drift.
 */
export function parseMajorToMinor(raw: string | number, currency: CurrencyCode = 'INR'): number {
  const meta = CURRENCIES[currency]
  const cleaned = String(raw ?? '')
    .trim()
    .replace(/[,₹$€£¥\sA-Za-z]/g, '')
  if (!cleaned || cleaned === '-' || cleaned === '.') return 0

  const negative = cleaned.startsWith('-')
  const unsigned = negative ? cleaned.slice(1) : cleaned
  const parts = unsigned.split('.')
  if (parts.length > 2) return 0

  const wholeStr = (parts[0] || '0').replace(/\D/g, '') || '0'
  const fracRaw = (parts[1] || '').replace(/\D/g, '')

  const factor = 10 ** meta.decimals
  const wholeInt = Number.parseInt(wholeStr, 10)
  if (!Number.isFinite(wholeInt)) return 0

  if (meta.decimals === 0) {
    const rounded = fracRaw.length > 0 && Number(fracRaw[0] ?? '0') >= 5 ? wholeInt + 1 : wholeInt
    return negative ? -rounded : rounded
  }

  const paddedFrac = fracRaw.padEnd(meta.decimals + 1, '0')
  const mainFrac = Number.parseInt(paddedFrac.slice(0, meta.decimals), 10) || 0
  const roundDigit = Number.parseInt(paddedFrac[meta.decimals] ?? '0', 10) || 0
  const totalMinor = wholeInt * factor + mainFrac + (roundDigit >= 5 ? 1 : 0)
  return negative ? -totalMinor : totalMinor
}

export function minorToMajorString(minor: number, currency: CurrencyCode = 'INR'): string {
  const meta = CURRENCIES[currency]
  const safe = Math.trunc(Number(minor) || 0)
  if (meta.decimals === 0) return String(safe)
  const sign = safe < 0 ? '-' : ''
  const abs = Math.abs(safe)
  const factor = 10 ** meta.decimals
  const whole = Math.floor(abs / factor)
  const frac = String(abs % factor).padStart(meta.decimals, '0')
  return frac === '0'.repeat(meta.decimals) ? `${sign}${whole}` : `${sign}${whole}.${frac}`
}

export function formatMinor(
  minor: number,
  currency: CurrencyCode = 'INR',
  opts: { showCentsAlways?: boolean; signed?: boolean } = {}
): string {
  const meta = CURRENCIES[currency]
  const safe = Math.trunc(Number(minor) || 0)
  const sign = safe < 0 ? '-' : opts.signed && safe > 0 ? '+' : ''
  const abs = Math.abs(safe)
  const factor = 10 ** meta.decimals
  const whole = Math.floor(abs / factor)
  const rem = abs % factor
  const formattedWhole = new Intl.NumberFormat(meta.locale, { maximumFractionDigits: 0 }).format(whole)
  if (meta.decimals === 0) {
    return `${sign}${meta.symbol}${formattedWhole}`
  }
  if (rem === 0 && !opts.showCentsAlways) {
    return `${sign}${meta.symbol}${formattedWhole}`
  }
  const frac = String(rem).padStart(meta.decimals, '0')
  return `${sign}${meta.symbol}${formattedWhole}.${frac}`
}

export function previousMonthKey(monthKey: string): string {
  const parts = monthKey.split('-')
  const y = Number(parts[0] ?? 2026)
  const m = Number(parts[1] ?? 1)
  if (m <= 1) return `${y - 1}-12`
  return `${y}-${String(m - 1).padStart(2, '0')}`
}

export interface BudgetAlert {
  scope: 'master' | 'category'
  category?: string
  level: 'warning' | 'exceeded'
  spentMinor: number
  limitMinor: number
  utilizationPct: number
}

export interface CategorySpendSummary {
  category: string
  spentMinor: number
  sharePct: number
  limitMinor: number
  utilizationPct: number
  remainingMinor: number
}

export interface MonthFinanceSummary {
  monthKey: string
  incomeMinor: number
  expenseMinor: number
  transferMinor: number
  netMinor: number
  savingsRatePct: number
  baseBudgetMinor: number
  rolloverMinor: number
  effectiveBudgetMinor: number
  remainingBudgetMinor: number
  budgetUtilizationPct: number
  categoryBreakdown: CategorySpendSummary[]
  alerts: BudgetAlert[]
}

export function computeMonthFinanceSummary(
  transactions: FinanceTransaction[],
  budgets: Record<string, MonthlyBudgetConfig>,
  monthKey: string
): MonthFinanceSummary {
  const monthTx = transactions.filter(tx => tx.date.slice(0, 7) === monthKey)
  let incomeMinor = 0
  let expenseMinor = 0
  let transferMinor = 0
  const byCategory: Record<string, number> = {}

  for (const tx of monthTx) {
    const amt = Math.max(0, Math.trunc(tx.amountMinor))
    if (tx.kind === 'income') {
      incomeMinor += amt
    } else if (tx.kind === 'transfer') {
      transferMinor += amt
    } else {
      expenseMinor += amt
      byCategory[tx.category] = (byCategory[tx.category] ?? 0) + amt
    }
  }

  const cfg = budgets[monthKey]
  const baseBudgetMinor = cfg ? Math.max(0, Math.trunc(cfg.masterLimitMinor)) : 0

  let rolloverMinor = 0
  if (cfg?.rolloverEnabled) {
    const prevKey = previousMonthKey(monthKey)
    const prevCfg = budgets[prevKey]
    if (prevCfg && prevCfg.masterLimitMinor > 0) {
      const prevSpent = transactions
        .filter(tx => tx.kind === 'expense' && tx.date.slice(0, 7) === prevKey)
        .reduce((acc, tx) => acc + Math.max(0, Math.trunc(tx.amountMinor)), 0)
      rolloverMinor = Math.trunc(prevCfg.masterLimitMinor) - prevSpent
    }
  }

  const effectiveBudgetMinor = Math.max(0, baseBudgetMinor + rolloverMinor)
  const remainingBudgetMinor = effectiveBudgetMinor - expenseMinor
  const budgetUtilizationPct =
    effectiveBudgetMinor > 0 ? Math.round((expenseMinor * 1000) / effectiveBudgetMinor) / 10 : 0

  const catLimits = cfg?.categoryLimitsMinor ?? {}
  const allCats = new Set<string>([...Object.keys(byCategory), ...Object.keys(catLimits)])

  const categoryBreakdown: CategorySpendSummary[] = [...allCats]
    .map(category => {
      const spentMinor = byCategory[category] ?? 0
      const limitMinor = Math.max(0, Math.trunc(catLimits[category] ?? 0))
      const sharePct = expenseMinor > 0 ? Math.round((spentMinor * 1000) / expenseMinor) / 10 : 0
      const utilizationPct = limitMinor > 0 ? Math.round((spentMinor * 1000) / limitMinor) / 10 : 0
      return {
        category,
        spentMinor,
        sharePct,
        limitMinor,
        utilizationPct,
        remainingMinor: limitMinor - spentMinor,
      }
    })
    .filter(c => c.spentMinor > 0 || c.limitMinor > 0)
    .sort((a, b) => b.spentMinor - a.spentMinor)

  const alerts: BudgetAlert[] = []
  if (effectiveBudgetMinor > 0) {
    if (expenseMinor > effectiveBudgetMinor) {
      alerts.push({
        scope: 'master',
        level: 'exceeded',
        spentMinor: expenseMinor,
        limitMinor: effectiveBudgetMinor,
        utilizationPct: budgetUtilizationPct,
      })
    } else if (budgetUtilizationPct >= 80) {
      alerts.push({
        scope: 'master',
        level: 'warning',
        spentMinor: expenseMinor,
        limitMinor: effectiveBudgetMinor,
        utilizationPct: budgetUtilizationPct,
      })
    }
  }

  for (const cat of categoryBreakdown) {
    if (cat.limitMinor <= 0) continue
    if (cat.spentMinor > cat.limitMinor) {
      alerts.push({
        scope: 'category',
        category: cat.category,
        level: 'exceeded',
        spentMinor: cat.spentMinor,
        limitMinor: cat.limitMinor,
        utilizationPct: cat.utilizationPct,
      })
    } else if (cat.utilizationPct >= 80) {
      alerts.push({
        scope: 'category',
        category: cat.category,
        level: 'warning',
        spentMinor: cat.spentMinor,
        limitMinor: cat.limitMinor,
        utilizationPct: cat.utilizationPct,
      })
    }
  }

  const netMinor = incomeMinor - expenseMinor
  const savingsRatePct =
    incomeMinor > 0 ? Math.round((netMinor * 1000) / incomeMinor) / 10 : 0

  return {
    monthKey,
    incomeMinor,
    expenseMinor,
    transferMinor,
    netMinor,
    savingsRatePct,
    baseBudgetMinor,
    rolloverMinor,
    effectiveBudgetMinor,
    remainingBudgetMinor,
    budgetUtilizationPct,
    categoryBreakdown,
    alerts,
  }
}

export interface HoldingWithReturn extends InvestmentHolding {
  returnMinor: number
  returnPct: number
}

export interface WealthSummary {
  /** Sum of liquid accounts (bank, cash, wallet) — actual recorded liquid balance */
  currentBalanceMinor: number
  hasConfiguredAccounts: boolean
  savingsGoalsMinor: number
  investmentsInvestedMinor: number
  investmentsCurrentMinor: number
  investmentsReturnMinor: number
  investmentsReturnPct: number
  holdings: HoldingWithReturn[]
  totalAssetsMinor: number
  totalLiabilitiesMinor: number
  /** Net Worth = Total Assets - Total Liabilities */
  netWorthMinor: number
  upcomingBills: Array<BillItem & { isOverdue: boolean }>
  dueNext30DaysMinor: number
  nextWealthMilestoneMinor: number
  wealthMilestonePct: number
}

const WEALTH_MILESTONES_MAJOR = [
  10_000,
  50_000,
  100_000,
  250_000,
  500_000,
  1_000_000,
  2_500_000,
  5_000_000,
  10_000_000,
  25_000_000,
] as const

export function computeWealthSummary(db: AetherDatabaseState, todayIso: string): WealthSummary {
  const hasConfiguredAccounts = db.wealth.accounts.length > 0
  const currentBalanceMinor = db.wealth.accounts.reduce(
    (sum, acc) => sum + Math.trunc(acc.balanceMinor),
    0
  )

  const savingsGoalsMinor = db.savings.reduce(
    (sum, sg) => sum + Math.max(0, Math.trunc(sg.currentMinor)),
    0
  )

  let investmentsInvestedMinor = 0
  let investmentsCurrentMinor = 0
  const holdings: HoldingWithReturn[] = db.wealth.investments.map(h => {
    const invested = Math.max(0, Math.trunc(h.investedMinor))
    const current = Math.max(0, Math.trunc(h.currentValueMinor))
    investmentsInvestedMinor += invested
    investmentsCurrentMinor += current
    const returnMinor = current - invested
    const returnPct = invested > 0 ? Math.round((returnMinor * 1000) / invested) / 10 : 0
    return {
      ...h,
      returnMinor,
      returnPct,
    }
  })

  const investmentsReturnMinor = investmentsCurrentMinor - investmentsInvestedMinor
  const investmentsReturnPct =
    investmentsInvestedMinor > 0
      ? Math.round((investmentsReturnMinor * 1000) / investmentsInvestedMinor) / 10
      : 0

  const totalAssetsMinor = currentBalanceMinor + savingsGoalsMinor + investmentsCurrentMinor
  const totalLiabilitiesMinor = db.wealth.liabilities.reduce(
    (sum, l) => sum + Math.max(0, Math.trunc(l.remainingMinor)),
    0
  )
  const netWorthMinor = totalAssetsMinor - totalLiabilitiesMinor

  const dEnd = new Date(todayIso + 'T12:00:00')
  dEnd.setDate(dEnd.getDate() + 30)
  const in30Iso = `${dEnd.getFullYear()}-${String(dEnd.getMonth() + 1).padStart(2, '0')}-${String(dEnd.getDate()).padStart(2, '0')}`

  const upcomingBills = [...db.wealth.bills]
    .filter(b => !b.paid)
    .sort((a, b) => a.dueDate.localeCompare(b.dueDate))
    .map(b => ({
      ...b,
      isOverdue: b.dueDate < todayIso,
    }))

  const dueNext30DaysMinor = upcomingBills
    .filter(b => b.dueDate <= in30Iso)
    .reduce((s, b) => s + Math.max(0, Math.trunc(b.amountMinor)), 0)

  const factor = 10 ** CURRENCIES[db.profile.currency].decimals
  let nextWealthMilestoneMinor = WEALTH_MILESTONES_MAJOR[0]! * factor
  for (const m of WEALTH_MILESTONES_MAJOR) {
    const candidate = m * factor
    nextWealthMilestoneMinor = candidate
    if (netWorthMinor < candidate) break
  }
  const wealthMilestonePct =
    nextWealthMilestoneMinor > 0
      ? Math.max(0, Math.min(100, Math.round((Math.max(0, netWorthMinor) * 100) / nextWealthMilestoneMinor)))
      : 0

  return {
    currentBalanceMinor,
    hasConfiguredAccounts,
    savingsGoalsMinor,
    investmentsInvestedMinor,
    investmentsCurrentMinor,
    investmentsReturnMinor,
    investmentsReturnPct,
    holdings,
    totalAssetsMinor,
    totalLiabilitiesMinor,
    netWorthMinor,
    upcomingBills,
    dueNext30DaysMinor,
    nextWealthMilestoneMinor,
    wealthMilestonePct,
  }
}
