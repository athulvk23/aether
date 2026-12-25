import { useMemo, useState } from 'react'
import { useAetherStore } from '../database/useAetherStore.ts'
import type {
  BillCategory,
  CurrencyCode,
  FinanceTransaction,
  InvestmentAssetClass,
  LiabilityCategory,
  LiquidAccountType,
  RecurrenceRule,
  SavingsGoal,
} from '../database/types.ts'
import {
  BILL_CATEGORIES,
  CURRENCIES,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  computeMonthFinanceSummary,
  computeWealthSummary,
  formatMinor,
  minorToMajorString,
  parseMajorToMinor,
  previousMonthKey,
} from '../database/financeEngine.ts'
import { analyzeFinancialIntelligence } from '../database/financialIntelligence.ts'
import { getTodayIso, isoDateOffset } from '../database/lifeScoreEngine.ts'
import { AetherIcon } from './AetherIcons.tsx'
import { AetherAreaChart, AetherBarChart, AetherDonutChart } from './AetherCharts.tsx'
import { AetherModal, AetherPageHeader } from './AetherUI.tsx'

const DONUT_COLORS = ['#f0643b', '#dfc496', '#2ec486', '#5299f5', '#eba02d', '#8b95a5', '#14b8a6']

export default function FinanceView() {
  const db = useAetherStore(s => s.db)
  const updateProfile = useAetherStore(s => s.updateProfile)
  const saveTransaction = useAetherStore(s => s.saveTransaction)
  const deleteTransaction = useAetherStore(s => s.deleteTransaction)
  const saveMonthlyBudget = useAetherStore(s => s.saveMonthlyBudget)
  const saveSavingsGoal = useAetherStore(s => s.saveSavingsGoal)
  const adjustSavingsGoal = useAetherStore(s => s.adjustSavingsGoal)
  const deleteSavingsGoal = useAetherStore(s => s.deleteSavingsGoal)
  const saveLiquidAccount = useAetherStore(s => s.saveLiquidAccount)
  const deleteLiquidAccount = useAetherStore(s => s.deleteLiquidAccount)
  const saveLiability = useAetherStore(s => s.saveLiability)
  const deleteLiability = useAetherStore(s => s.deleteLiability)
  const saveInvestment = useAetherStore(s => s.saveInvestment)
  const deleteInvestment = useAetherStore(s => s.deleteInvestment)
  const saveBill = useAetherStore(s => s.saveBill)
  const markBillPaid = useAetherStore(s => s.markBillPaid)
  const deleteBill = useAetherStore(s => s.deleteBill)

  const todayIso = getTodayIso()
  const currency = db.profile.currency
  const [tab, setTab] = useState<'overview' | 'accounts' | 'investments' | 'bills' | 'transactions' | 'budget'>('overview')
  const [selectedMonth, setSelectedMonth] = useState(todayIso.slice(0, 7))
  const [txPeriod, setTxPeriod] = useState<'daily' | 'weekly' | 'monthly' | 'all'>('monthly')
  const [txKindFilter, setTxKindFilter] = useState<'all' | 'income' | 'expense' | 'transfer'>('all')

  // Transaction Modal (supports Income, Expense, and Account-to-Account Transfer!)
  const [txModal, setTxModal] = useState(false)
  const [editTxId, setEditTxId] = useState<string | undefined>(undefined)
  const [txKind, setTxKind] = useState<'income' | 'expense' | 'transfer'>('expense')
  const [txAmount, setTxAmount] = useState('')
  const [txCategory, setTxCategory] = useState<string>(EXPENSE_CATEGORIES[0])
  const [txTitle, setTxTitle] = useState('')
  const [txNote, setTxNote] = useState('')
  const [txDate, setTxDate] = useState(todayIso)
  const [txRecurring, setTxRecurring] = useState<RecurrenceRule>('none')
  const [txAccountId, setTxAccountId] = useState<string>('')
  const [txToAccountId, setTxToAccountId] = useState<string>('')

  // Account Modal
  const [accModal, setAccModal] = useState(false)
  const [accName, setAccName] = useState('')
  const [accType, setAccType] = useState<LiquidAccountType>('bank')
  const [accInst, setAccInst] = useState('')
  const [accBalStr, setAccBalStr] = useState('')

  // Liability Modal
  const [liabModal, setLiabModal] = useState(false)
  const [liabName, setLiabName] = useState('')
  const [liabCat, setLiabCat] = useState<LiabilityCategory>('loan')
  const [liabPrinStr, setLiabPrinStr] = useState('')
  const [liabRemStr, setLiabRemStr] = useState('')
  const [liabRateStr, setLiabRateStr] = useState('8.5')

  // Investment Modal
  const [invModal, setInvModal] = useState(false)
  const [editInvId, setEditInvId] = useState<string | undefined>(undefined)
  const [invName, setInvName] = useState('')
  const [invSymbol, setInvSymbol] = useState('')
  const [invClass, setInvClass] = useState<InvestmentAssetClass>('mutual_fund')
  const [invQtyStr, setInvQtyStr] = useState('1')
  const [invBuyStr, setInvBuyStr] = useState('')
  const [invInvestedStr, setInvInvestedStr] = useState('')
  const [invCurrentStr, setInvCurrentStr] = useState('')
  const [invNotes, setInvNotes] = useState('')

  // Bill Modal
  const [billModal, setBillModal] = useState(false)
  const [billTitle, setBillTitle] = useState('')
  const [billCat, setBillCat] = useState<BillCategory>('Rent')
  const [billAmtStr, setBillAmtStr] = useState('')
  const [billDue, setBillDue] = useState(todayIso)
  const [billRec, setBillRec] = useState<RecurrenceRule>('monthly')
  const [billAutoLog, setBillAutoLog] = useState(true)

  // Budget & Savings Modals
  const currentBudgetCfg = db.budgets[selectedMonth] ?? {
    monthKey: selectedMonth,
    masterLimitMinor: 0,
    categoryLimitsMinor: {},
    rolloverEnabled: true,
  }
  const [budgetModal, setBudgetModal] = useState(false)
  const [masterBudgetStr, setMasterBudgetStr] = useState('')
  const [rolloverEnabled, setRolloverEnabled] = useState(true)
  const [catLimitInputs, setCatLimitInputs] = useState<Record<string, string>>({})

  const [savModal, setSavModal] = useState(false)
  const [savName, setSavName] = useState('')
  const [savEmergency, setSavEmergency] = useState(false)
  const [savTargetStr, setSavTargetStr] = useState('')
  const [savCurrentStr, setSavCurrentStr] = useState('')
  const [savDeadline, setSavDeadline] = useState('')

  const [ledgerGoal, setLedgerGoal] = useState<SavingsGoal | null>(null)
  const [ledgerDeltaStr, setLedgerDeltaStr] = useState('')
  const [ledgerMode, setLedgerMode] = useState<'deposit' | 'withdraw'>('deposit')
  const [ledgerNote, setLedgerNote] = useState('')

  const monthSummary = useMemo(
    () => computeMonthFinanceSummary(db.transactions, db.budgets, selectedMonth),
    [db.transactions, db.budgets, selectedMonth]
  )
  const wealth = useMemo(() => computeWealthSummary(db, todayIso), [db, todayIso])
  const finIntel = useMemo(
    () => analyzeFinancialIntelligence(db, todayIso, selectedMonth),
    [db, todayIso, selectedMonth]
  )

  const sixMonthBars = useMemo(() => {
    const keys: string[] = []
    let cur = selectedMonth
    for (let i = 0; i < 6; i++) {
      keys.unshift(cur)
      cur = previousMonthKey(cur)
    }
    const factor = 10 ** CURRENCIES[currency].decimals
    return keys.map(mk => {
      const s = computeMonthFinanceSummary(db.transactions, db.budgets, mk)
      return {
        label: mk.slice(5),
        value: Math.round(s.incomeMinor / factor),
        secondary: Math.round(s.expenseMinor / factor),
      }
    })
  }, [db.transactions, db.budgets, selectedMonth, currency])

  const hasCashflowData = sixMonthBars.some(b => b.value > 0 || (b.secondary ?? 0) > 0)

  const netWorthPoints = useMemo(() => {
    const factor = 10 ** CURRENCIES[currency].decimals
    return db.wealth.netWorthHistory.slice(-14).map(h => ({
      label: h.date.slice(5),
      value: Math.round(h.netWorthMinor / factor),
    }))
  }, [db.wealth.netWorthHistory, currency])

  const filteredTransactions = useMemo(() => {
    const weekStart = isoDateOffset(todayIso, -6)
    return db.transactions.filter(tx => {
      if (txKindFilter !== 'all' && tx.kind !== txKindFilter) return false
      if (txPeriod === 'daily') return tx.date === todayIso
      if (txPeriod === 'weekly') return tx.date >= weekStart && tx.date <= todayIso
      if (txPeriod === 'monthly') return tx.date.slice(0, 7) === selectedMonth
      return true
    })
  }, [db.transactions, txKindFilter, txPeriod, todayIso, selectedMonth])

  const openNewTx = (kind: 'income' | 'expense' | 'transfer' = 'expense') => {
    setEditTxId(undefined)
    setTxKind(kind)
    setTxCategory(kind === 'income' ? INCOME_CATEGORIES[0] : kind === 'transfer' ? 'Account Transfer' : EXPENSE_CATEGORIES[0])
    setTxAmount('')
    setTxTitle(kind === 'transfer' ? 'Account Transfer' : '')
    setTxNote('')
    setTxDate(todayIso)
    setTxRecurring('none')
    setTxAccountId(db.wealth.accounts[0]?.id ?? '')
    setTxToAccountId(db.wealth.accounts[1]?.id ?? '')
    setTxModal(true)
  }

  const openEditTx = (tx: FinanceTransaction) => {
    setEditTxId(tx.id)
    setTxKind(tx.kind)
    setTxCategory(tx.category)
    setTxAmount(minorToMajorString(tx.amountMinor, currency))
    setTxTitle(tx.title)
    setTxNote(tx.note)
    setTxDate(tx.date)
    setTxRecurring(tx.recurring)
    setTxAccountId(tx.accountId ?? '')
    setTxToAccountId(tx.toAccountId ?? '')
    setTxModal(true)
  }

  const handleSaveTx = () => {
    const minor = Math.abs(parseMajorToMinor(txAmount, currency))
    if (minor <= 0 || !txTitle.trim()) return
    saveTransaction({
      id: editTxId,
      kind: txKind,
      amountMinor: minor,
      category: txKind === 'transfer' ? 'Transfer' : txCategory,
      title: txTitle.trim(),
      note: txNote.trim(),
      date: txDate,
      recurring: txRecurring,
      accountId: txAccountId || null,
      toAccountId: txKind === 'transfer' ? (txToAccountId || null) : null,
    })
    setTxModal(false)
  }

  return (
    <div className="ae-page">
      {/* SCREEN 5 HEADER */}
      <AetherPageHeader
        eyebrow="CAPITAL, CASHFLOW & PORTFOLIO"
        title="Finance & Capital"
        subtitle="Liquid balances, net worth, monthly cashflow, recurring bills, and holdings."
        backTo="/aether/home"
        actions={
          <div style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
            <select
              className="ae-select"
              aria-label="Currency selector"
              style={{ width: 'auto', padding: '6px 10px', fontSize: '0.8rem' }}
              value={currency}
              onChange={e => updateProfile({ currency: e.target.value as CurrencyCode })}
            >
              {Object.values(CURRENCIES).map(c => (
                <option key={c.code} value={c.code}>
                  {c.code} ({c.symbol.trim()})
                </option>
              ))}
            </select>
            <button type="button" className="ae-btn ae-btn-primary" onClick={() => openNewTx('expense')}>
              + Log Transaction
            </button>
          </div>
        }
      />

      {/* UNIFIED 4-COLUMN CAPITAL LEDGER STRIP */}
      <div className="ae-ledger-strip" style={{ marginBottom: 16 }}>
        <div className="ae-ledger-cell">
          <div className="ae-mono" style={{ fontSize: '0.69rem', color: 'var(--ae-ink-2)' }}>Liquid Balance</div>
          <div className="ae-num" style={{ fontSize: '1.38rem', fontWeight: 700, marginTop: 2 }}>
            {formatMinor(wealth.currentBalanceMinor, currency)}
          </div>
          <div style={{ fontSize: '0.71rem', color: 'var(--ae-ink-3)' }}>
            {wealth.hasConfiguredAccounts ? `${db.wealth.accounts.length} active account(s)` : 'Add bank or cash account'}
          </div>
        </div>

        <div className="ae-ledger-cell">
          <div className="ae-mono" style={{ fontSize: '0.69rem', color: 'var(--ae-ink-2)' }}>Net Worth</div>
          <div className="ae-num" style={{ fontSize: '1.38rem', fontWeight: 700, marginTop: 2 }}>
            {formatMinor(wealth.netWorthMinor, currency)}
          </div>
          <div
            className="ae-mono"
            style={{
              fontSize: '0.69rem',
              fontWeight: 600,
              color: (finIntel.netWorthMonthDeltaMinor ?? 0) >= 0 ? 'var(--ae-green)' : 'var(--ae-red)',
            }}
          >
            {finIntel.netWorthMonthDeltaPct !== null
              ? `${finIntel.netWorthMonthDeltaPct >= 0 ? '+' : ''}${finIntel.netWorthMonthDeltaPct}% this month`
              : `Assets ${formatMinor(wealth.totalAssetsMinor, currency)}`}
          </div>
        </div>

        <div className="ae-ledger-cell">
          <div className="ae-mono" style={{ fontSize: '0.69rem', color: 'var(--ae-ink-2)' }}>Monthly Cashflow</div>
          <div
            className="ae-num"
            style={{
              fontSize: '1.38rem',
              fontWeight: 700,
              marginTop: 2,
              color: monthSummary.netMinor >= 0 ? 'var(--ae-green)' : 'var(--ae-amber)',
            }}
          >
            {formatMinor(monthSummary.netMinor, currency, { signed: true })}
          </div>
          <div className="ae-mono" style={{ fontSize: '0.69rem', color: 'var(--ae-ink-3)' }}>
            Savings rate {monthSummary.savingsRatePct}%
          </div>
        </div>

        <div className="ae-ledger-cell">
          <div className="ae-mono" style={{ fontSize: '0.69rem', color: 'var(--ae-ink-2)' }}>Portfolio</div>
          <div className="ae-num" style={{ fontSize: '1.38rem', fontWeight: 700, marginTop: 2 }}>
            {formatMinor(wealth.investmentsCurrentMinor, currency)}
          </div>
          <div
            className="ae-mono"
            style={{
              fontSize: '0.69rem',
              fontWeight: 600,
              color: wealth.investmentsReturnMinor >= 0 ? 'var(--ae-green)' : 'var(--ae-red)',
            }}
          >
            {wealth.investmentsReturnPct >= 0 ? '+' : ''}
            {wealth.investmentsReturnPct}% ({formatMinor(wealth.investmentsReturnMinor, currency, { signed: true })})
          </div>
        </div>
      </div>

      {/* SCREEN 5 — SEGMENTED SECTIONS */}
      <div className="ae-seg-bar">
        {(
          [
            ['overview', 'Overview'],
            ['accounts', 'Accounts & Debt'],
            ['investments', 'Portfolio'],
            ['bills', `Bills (${wealth.upcomingBills.length})`],
            ['transactions', 'Transactions'],
            ['budget', 'Budget & Savings'],
          ] as const
        ).map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            className={`ae-seg-pill ${tab === k ? 'active' : ''}`}
            onClick={() => setTab(k)}
          >
            {lbl}
          </button>
        ))}
      </div>

      {/* OVERVIEW TAB */}
      {tab === 'overview' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* Centralized Financial Intelligence Insights */}
          {finIntel.insights.length > 0 && (
            <div className="ae-card">
              <div className="ae-card-head">
                <h3 className="ae-card-title">
                  <AetherIcon name="sparkles" size={16} style={{ color: 'var(--ae-acc-2)' }} />
                  <span>Financial Intelligence</span>
                </h3>
                <span className="ae-badge">Burn: {formatMinor(finIntel.dailyBurnMinor, currency)}/day</span>
              </div>
              <div className="ae-grid-2" style={{ gap: 8 }}>
                {finIntel.insights.map(ins => (
                  <div
                    key={ins.id}
                    className="ae-card-soft"
                    style={{
                      padding: '10px 12px',
                      borderLeft: `3px solid ${
                        ins.severity === 'critical'
                          ? 'var(--ae-red)'
                          : ins.severity === 'warning'
                            ? 'var(--ae-amber)'
                            : ins.severity === 'positive'
                              ? 'var(--ae-green)'
                              : 'var(--ae-acc)'
                      }`,
                    }}
                  >
                    <div style={{ fontSize: '0.83rem', fontWeight: 650 }}>{ins.title}</div>
                    <div style={{ fontSize: '0.73rem', color: 'var(--ae-ink-2)', marginTop: 2 }}>{ins.detail}</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {!wealth.hasConfiguredAccounts && db.transactions.length === 0 && db.wealth.investments.length === 0 && (
            <div className="ae-card ae-card-hero">
              <h3 className="ae-card-title" style={{ marginBottom: 6 }}>Initialize Your Sovereign Treasury</h3>
              <p style={{ fontSize: '0.81rem', color: 'var(--ae-ink-2)', margin: '0 0 12px' }}>
                Add your bank/cash accounts, recurring monthly bills, or manual-valuation investments. Zero cloud sync—100% private on device.
              </p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button type="button" className="ae-btn ae-btn-primary" onClick={() => setAccModal(true)}>
                  + Add Bank / Cash Account
                </button>
                <button type="button" className="ae-btn" onClick={() => setBillModal(true)}>
                  + Add Recurring Bill
                </button>
                <button type="button" className="ae-btn" onClick={() => setInvModal(true)}>
                  + Add Investment
                </button>
              </div>
            </div>
          )}

          {/* Expense Breakdown Donut (Exact Screen 5 Reference Match!) + Monthly Cashflow */}
          <div className="ae-grid-2">
            <div className="ae-card">
              <div className="ae-card-head">
                <h3 className="ae-card-title">Expense Breakdown ({selectedMonth})</h3>
                <input
                  type="month"
                  className="ae-input"
                  style={{ width: 'auto', padding: '4px 8px', fontSize: '0.76rem' }}
                  value={selectedMonth}
                  onChange={e => setSelectedMonth(e.target.value)}
                />
              </div>
              {monthSummary.categoryBreakdown.length === 0 ? (
                <div className="ae-empty">No expenses logged for {selectedMonth}.</div>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: 18, flexWrap: 'wrap' }}>
                  <AetherDonutChart
                    size={138}
                    segments={monthSummary.categoryBreakdown.map((c, idx) => ({
                      label: c.category,
                      value: c.spentMinor,
                      color: DONUT_COLORS[idx % DONUT_COLORS.length]!,
                    }))}
                    centerContent={
                      <div>
                        <div style={{ fontSize: '0.84rem', fontWeight: 750 }}>
                          {formatMinor(monthSummary.expenseMinor, currency)}
                        </div>
                        <div style={{ fontSize: '0.68rem', color: 'var(--ae-ink-2)' }}>Total</div>
                      </div>
                    }
                  />
                  <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
                    {monthSummary.categoryBreakdown.slice(0, 5).map((c, idx) => (
                      <div key={c.category} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.79rem' }}>
                        <span>
                          <span
                            style={{
                              display: 'inline-block',
                              width: 8,
                              height: 8,
                              borderRadius: '50%',
                              background: DONUT_COLORS[idx % DONUT_COLORS.length],
                              marginRight: 7,
                            }}
                          />
                          {c.category}
                        </span>
                        <strong>{Math.round(c.sharePct)}%</strong>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="ae-card">
              <div className="ae-card-head">
                <h3 className="ae-card-title">6-Month Income vs Expense</h3>
                <span className="ae-badge">Auto-scaled</span>
              </div>
              {hasCashflowData ? (
                <AetherBarChart data={sixMonthBars} height={136} color="var(--ae-acc)" />
              ) : (
                <div className="ae-empty">Log income or expenses to view your 6-month cashflow bars.</div>
              )}
            </div>
          </div>

          <div className="ae-grid-2">
            <div className="ae-card">
              <div className="ae-card-head">
                <h3 className="ae-card-title">Net Worth Trajectory</h3>
                <span style={{ fontSize: '0.73rem', color: 'var(--ae-ink-2)' }}>
                  Milestone: {formatMinor(wealth.nextWealthMilestoneMinor, currency)} ({wealth.wealthMilestonePct}%)
                </span>
              </div>
              {netWorthPoints.length > 0 ? (
                <AetherAreaChart points={netWorthPoints} height={130} color="var(--ae-acc-2)" />
              ) : (
                <div className="ae-empty">Add accounts, savings, or holdings to plot Net Worth snapshots.</div>
              )}
            </div>

            <div className="ae-card">
              <div className="ae-card-head">
                <h3 className="ae-card-title">Upcoming Bills (30d)</h3>
                <strong>{formatMinor(wealth.dueNext30DaysMinor, currency)}</strong>
              </div>
              {wealth.upcomingBills.length === 0 ? (
                <div className="ae-empty">No unpaid bills due.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {wealth.upcomingBills.slice(0, 4).map(b => (
                    <div key={b.id} className="ae-card-soft" style={{ padding: '8px 10px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div>
                        <div style={{ fontSize: '0.84rem', fontWeight: 650 }}>{b.title}</div>
                        <div style={{ fontSize: '0.7rem', color: b.isOverdue ? 'var(--ae-red)' : 'var(--ae-ink-2)' }}>
                          {b.category} · Due {b.dueDate} {b.isOverdue ? '(OVERDUE)' : ''}
                        </div>
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <strong style={{ fontSize: '0.84rem' }}>{formatMinor(b.amountMinor, currency)}</strong>
                        <button type="button" className="ae-btn ae-btn-primary ae-btn-sm" onClick={() => markBillPaid(b.id)}>
                          Pay
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* ACCOUNTS & DEBT TAB */}
      {tab === 'accounts' && (
        <div className="ae-grid-2">
          <div className="ae-card">
            <div className="ae-card-head">
              <div>
                <h3 className="ae-card-title">Bank &amp; Cash Accounts</h3>
                <div style={{ fontSize: '0.74rem', color: 'var(--ae-ink-2)' }}>
                  Liquid Total: {formatMinor(wealth.currentBalanceMinor, currency)}
                </div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                {db.wealth.accounts.length >= 2 && (
                  <button type="button" className="ae-btn ae-btn-sm" onClick={() => openNewTx('transfer')}>
                    ⇄ Transfer
                  </button>
                )}
                <button type="button" className="ae-btn ae-btn-primary ae-btn-sm" onClick={() => setAccModal(true)}>
                  + Account
                </button>
              </div>
            </div>
            {db.wealth.accounts.length === 0 ? (
              <div className="ae-empty">Add your bank accounts, UPI wallets, and physical cash.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {db.wealth.accounts.map(a => (
                  <div key={a.id} className="ae-card-soft" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontWeight: 650, fontSize: '0.88rem' }}>{a.name}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--ae-ink-2)' }}>
                        {a.accountType.toUpperCase()} {a.institution ? `· ${a.institution}` : ''}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <strong>{formatMinor(a.balanceMinor, currency)}</strong>
                      <button type="button" className="ae-btn ae-btn-sm" onClick={() => deleteLiquidAccount(a.id)}>
                        ✕
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="ae-card">
            <div className="ae-card-head">
              <div>
                <h3 className="ae-card-title">Liabilities &amp; Debt</h3>
                <div style={{ fontSize: '0.74rem', color: 'var(--ae-ink-2)' }}>
                  Debt Total: {formatMinor(wealth.totalLiabilitiesMinor, currency)}
                </div>
              </div>
              <button type="button" className="ae-btn ae-btn-sm" onClick={() => setLiabModal(true)}>
                + Liability
              </button>
            </div>
            {db.wealth.liabilities.length === 0 ? (
              <div className="ae-empty">Zero debt liabilities recorded.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {db.wealth.liabilities.map(l => (
                  <div key={l.id} className="ae-card-soft" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <div>
                      <div style={{ fontWeight: 650, fontSize: '0.88rem' }}>{l.name}</div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--ae-ink-2)' }}>
                        {l.category.toUpperCase()} · {l.interestRatePct}% APR
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <strong style={{ color: 'var(--ae-red)' }}>-{formatMinor(l.remainingMinor, currency)}</strong>
                      <button type="button" className="ae-btn ae-btn-sm" onClick={() => deleteLiability(l.id)}>
                        ✕
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* PORTFOLIO TAB */}
      {tab === 'investments' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {finIntel.allocation.length > 0 && (
            <div className="ae-card">
              <h3 className="ae-card-title" style={{ marginBottom: 10 }}>Asset Allocation</h3>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {finIntel.allocation.map(al => (
                  <div key={al.assetClass} className="ae-card-soft" style={{ flex: '1 1 140px' }}>
                    <div style={{ fontSize: '0.72rem', color: 'var(--ae-ink-2)' }}>{al.label}</div>
                    <div style={{ fontSize: '1.05rem', fontWeight: 700, marginTop: 2 }}>
                      {formatMinor(al.valueMinor, currency)}
                    </div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--ae-silver)' }}>{al.sharePct}% share</div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <div className="ae-card">
            <div className="ae-card-head">
              <div>
                <h3 className="ae-card-title">Portfolio Holdings</h3>
                <div style={{ fontSize: '0.75rem', color: 'var(--ae-ink-2)' }}>
                  Invested {formatMinor(wealth.investmentsInvestedMinor, currency)} → Value {formatMinor(wealth.investmentsCurrentMinor, currency)}
                </div>
              </div>
              <button
                type="button"
                className="ae-btn ae-btn-primary ae-btn-sm"
                onClick={() => {
                  setEditInvId(undefined)
                  setInvName('')
                  setInvSymbol('')
                  setInvQtyStr('1')
                  setInvBuyStr('')
                  setInvInvestedStr('')
                  setInvCurrentStr('')
                  setInvNotes('')
                  setInvModal(true)
                }}
              >
                + Add Holding
              </button>
            </div>

            {wealth.holdings.length === 0 ? (
              <div className="ae-empty">No holdings recorded yet. Track Stocks, Mutual Funds, ETFs, or Fixed Deposits with manual valuations.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                {wealth.holdings.map(h => (
                  <div key={h.id} className="ae-card-soft" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                    <div>
                      <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                        <span className="ae-badge">{h.assetClass.replace('_', ' ').toUpperCase()}</span>
                        <strong>{h.name}</strong>
                        {h.symbol && <span style={{ fontSize: '0.75rem', color: 'var(--ae-ink-2)' }}>({h.symbol})</span>}
                      </div>
                      <div style={{ fontSize: '0.73rem', color: 'var(--ae-ink-2)', marginTop: 2 }}>
                        Qty {h.quantity} · Invested {formatMinor(h.investedMinor, currency)}
                      </div>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                      <div style={{ textAlign: 'right' }}>
                        <div style={{ fontWeight: 700 }}>{formatMinor(h.currentValueMinor, currency)}</div>
                        <div style={{ fontSize: '0.72rem', color: h.returnMinor >= 0 ? 'var(--ae-green)' : 'var(--ae-red)' }}>
                          {formatMinor(h.returnMinor, currency, { signed: true })} ({h.returnPct >= 0 ? '+' : ''}{h.returnPct}%)
                        </div>
                      </div>
                      <button
                        type="button"
                        className="ae-btn ae-btn-sm"
                        onClick={() => {
                          setEditInvId(h.id)
                          setInvName(h.name)
                          setInvSymbol(h.symbol)
                          setInvClass(h.assetClass)
                          setInvQtyStr(String(h.quantity))
                          setInvBuyStr(minorToMajorString(h.buyPriceMinor, currency))
                          setInvInvestedStr(minorToMajorString(h.investedMinor, currency))
                          setInvCurrentStr(minorToMajorString(h.currentValueMinor, currency))
                          setInvNotes(h.notes)
                          setInvModal(true)
                        }}
                      >
                        Edit
                      </button>
                      <button type="button" className="ae-btn ae-btn-sm" onClick={() => deleteInvestment(h.id)}>
                        ✕
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* BILLS TAB */}
      {tab === 'bills' && (
        <div className="ae-card">
          <div className="ae-card-head">
            <h3 className="ae-card-title">Recurring Bills &amp; Obligations</h3>
            <button type="button" className="ae-btn ae-btn-primary ae-btn-sm" onClick={() => setBillModal(true)}>
              + Add Bill
            </button>
          </div>
          {db.wealth.bills.length === 0 ? (
            <div className="ae-empty">No recurring bills configured yet.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {db.wealth.bills.map(b => (
                <div key={b.id} className="ae-card-soft" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
                  <div>
                    <div style={{ fontWeight: 650, fontSize: '0.88rem' }}>
                      {b.title} <span className="ae-badge">{b.category}</span>
                    </div>
                    <div style={{ fontSize: '0.73rem', color: 'var(--ae-ink-2)' }}>
                      Due {b.dueDate} · {b.recurrence}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
                    <strong>{formatMinor(b.amountMinor, currency)}</strong>
                    {!b.paid && (
                      <button type="button" className="ae-btn ae-btn-primary ae-btn-sm" onClick={() => markBillPaid(b.id)}>
                        Mark Paid
                      </button>
                    )}
                    <button type="button" className="ae-btn ae-btn-sm" onClick={() => deleteBill(b.id)}>
                      ✕
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* TRANSACTIONS TAB */}
      {tab === 'transactions' && (
        <div className="ae-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
            <div style={{ display: 'flex', gap: 6 }}>
              {(['daily', 'weekly', 'monthly', 'all'] as const).map(p => (
                <button key={p} type="button" className={`ae-chip ${txPeriod === p ? 'active' : ''}`} onClick={() => setTxPeriod(p)}>
                  {p.toUpperCase()}
                </button>
              ))}
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              {(['all', 'income', 'expense', 'transfer'] as const).map(k => (
                <button key={k} type="button" className={`ae-chip ${txKindFilter === k ? 'active' : ''}`} onClick={() => setTxKindFilter(k)}>
                  {k.toUpperCase()}
                </button>
              ))}
            </div>
          </div>

          {filteredTransactions.length === 0 ? (
            <div className="ae-empty">No transactions match the selected period/type.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {filteredTransactions.map(tx => (
                <div key={tx.id} className="ae-card-soft" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                  <div onClick={() => openEditTx(tx)} style={{ cursor: 'pointer', flex: 1 }}>
                    <div style={{ fontWeight: 650, fontSize: '0.88rem' }}>{tx.title}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--ae-ink-2)' }}>
                      {tx.date} · {tx.category} {tx.kind === 'transfer' ? '· Transfer' : ''}
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <strong
                      style={{
                        color:
                          tx.kind === 'income'
                            ? 'var(--ae-green)'
                            : tx.kind === 'transfer'
                              ? 'var(--ae-silver)'
                              : 'var(--ae-ink)',
                      }}
                    >
                      {tx.kind === 'income' ? '+' : tx.kind === 'transfer' ? '⇄ ' : '-'}
                      {formatMinor(tx.amountMinor, currency)}
                    </strong>
                    <button type="button" className="ae-btn ae-btn-sm" onClick={() => deleteTransaction(tx.id)}>
                      ✕
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* BUDGET & SAVINGS TAB */}
      {tab === 'budget' && (
        <div className="ae-grid-2">
          <div className="ae-card">
            <div className="ae-card-head">
              <h3 className="ae-card-title">Monthly Budget ({selectedMonth})</h3>
              <button
                type="button"
                className="ae-btn ae-btn-sm"
                onClick={() => {
                  setMasterBudgetStr(
                    currentBudgetCfg.masterLimitMinor > 0
                      ? minorToMajorString(currentBudgetCfg.masterLimitMinor, currency)
                      : ''
                  )
                  setRolloverEnabled(currentBudgetCfg.rolloverEnabled)
                  const initCats: Record<string, string> = {}
                  for (const [k, v] of Object.entries(currentBudgetCfg.categoryLimitsMinor)) {
                    if (v > 0) initCats[k] = minorToMajorString(v, currency)
                  }
                  setCatLimitInputs(initCats)
                  setBudgetModal(true)
                }}
              >
                Configure
              </button>
            </div>
            {monthSummary.effectiveBudgetMinor > 0 ? (
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.82rem', marginBottom: 6 }}>
                  <span>Spent: {formatMinor(monthSummary.expenseMinor, currency)}</span>
                  <span>Limit: {formatMinor(monthSummary.effectiveBudgetMinor, currency)} ({monthSummary.budgetUtilizationPct}%)</span>
                </div>
                <div className="ae-progress-track">
                  <div
                    className="ae-progress-fill"
                    style={{
                      width: `${Math.min(100, monthSummary.budgetUtilizationPct)}%`,
                      background:
                        monthSummary.budgetUtilizationPct > 100
                          ? 'var(--ae-red)'
                          : monthSummary.budgetUtilizationPct >= 80
                            ? 'var(--ae-amber)'
                            : 'var(--ae-green)',
                    }}
                  />
                </div>
              </div>
            ) : (
              <div className="ae-empty">Configure a monthly spending budget to unlock burn-rate alerts &amp; rollover.</div>
            )}
          </div>

          <div className="ae-card">
            <div className="ae-card-head">
              <h3 className="ae-card-title">Savings Goals ({db.savings.length})</h3>
              <button type="button" className="ae-btn ae-btn-primary ae-btn-sm" onClick={() => setSavModal(true)}>
                + Savings Goal
              </button>
            </div>
            {db.savings.length === 0 ? (
              <div className="ae-empty">Create savings reserves or target funds to earn +WLT XP.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                {db.savings.map(sg => {
                  const pct = sg.targetMinor > 0 ? Math.min(100, Math.round((sg.currentMinor * 100) / sg.targetMinor)) : 0
                  const rem = Math.max(0, sg.targetMinor - sg.currentMinor)
                  return (
                    <div key={sg.id} className="ae-card-soft">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <strong>{sg.name} {sg.isEmergencyFund ? '🛡' : ''}</strong>
                        <span style={{ fontSize: '0.78rem' }}>{pct}%</span>
                      </div>
                      <div className="ae-progress-track" style={{ margin: '6px 0' }}>
                        <div className="ae-progress-fill" style={{ width: `${pct}%` }} />
                      </div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.73rem', color: 'var(--ae-ink-2)' }}>
                        <span>{formatMinor(sg.currentMinor, currency)} / {formatMinor(sg.targetMinor, currency)}</span>
                        <span>Left: {formatMinor(rem, currency)}</span>
                      </div>
                      <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
                        <button
                          type="button"
                          className="ae-btn ae-btn-primary ae-btn-sm"
                          onClick={() => {
                            setLedgerGoal(sg)
                            setLedgerMode('deposit')
                            setLedgerDeltaStr('')
                            setLedgerNote('')
                          }}
                        >
                          + Deposit
                        </button>
                        <button type="button" className="ae-btn ae-btn-sm" onClick={() => deleteSavingsGoal(sg.id)}>
                          Delete
                        </button>
                      </div>
                    </div>
                  )
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* TRANSACTION MODAL (EXPENSE | INCOME | TRANSFER) */}
      <AetherModal open={txModal} title={editTxId ? 'Edit Transaction' : 'Log Transaction'} onClose={() => setTxModal(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="ae-seg-bar" style={{ marginBottom: 4 }}>
            {(['expense', 'income', 'transfer'] as const).map(k => (
              <button
                key={k}
                type="button"
                className={`ae-seg-pill ${txKind === k ? 'active' : ''}`}
                onClick={() => {
                  setTxKind(k)
                  setTxCategory(
                    k === 'income' ? INCOME_CATEGORIES[0] : k === 'transfer' ? 'Transfer' : EXPENSE_CATEGORIES[0]
                  )
                  if (k === 'transfer' && !txTitle) setTxTitle('Account Transfer')
                }}
              >
                {k.toUpperCase()}
              </button>
            ))}
          </div>

          <label className="ae-field">
            <span>Title</span>
            <input className="ae-input" placeholder="Description" value={txTitle} onChange={e => setTxTitle(e.target.value)} />
          </label>

          <div className="ae-grid-2" style={{ gap: 10 }}>
            <label className="ae-field">
              <span>Amount ({currency})</span>
              <input className="ae-input" inputMode="decimal" placeholder="0.00" value={txAmount} onChange={e => setTxAmount(e.target.value)} />
            </label>
            {txKind !== 'transfer' ? (
              <label className="ae-field">
                <span>Category</span>
                <select className="ae-select" value={txCategory} onChange={e => setTxCategory(e.target.value)}>
                  {(txKind === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map(c => (
                    <option key={c} value={c}>
                      {c}
                    </option>
                  ))}
                </select>
              </label>
            ) : (
              <label className="ae-field">
                <span>Date</span>
                <input type="date" className="ae-input" value={txDate} onChange={e => setTxDate(e.target.value)} />
              </label>
            )}
          </div>

          {db.wealth.accounts.length > 0 && (
            <div className="ae-grid-2" style={{ gap: 10 }}>
              <label className="ae-field">
                <span>{txKind === 'transfer' ? 'From Account' : 'Linked Account (Auto-Updates Balance)'}</span>
                <select className="ae-select" value={txAccountId} onChange={e => setTxAccountId(e.target.value)}>
                  <option value="">None (Cashflow ledger only)</option>
                  {db.wealth.accounts.map(a => (
                    <option key={a.id} value={a.id}>
                      {a.name} ({formatMinor(a.balanceMinor, currency)})
                    </option>
                  ))}
                </select>
              </label>

              {txKind === 'transfer' && (
                <label className="ae-field">
                  <span>To Account</span>
                  <select className="ae-select" value={txToAccountId} onChange={e => setTxToAccountId(e.target.value)}>
                    <option value="">Select destination</option>
                    {db.wealth.accounts
                      .filter(a => a.id !== txAccountId)
                      .map(a => (
                        <option key={a.id} value={a.id}>
                          {a.name} ({formatMinor(a.balanceMinor, currency)})
                        </option>
                      ))}
                  </select>
                </label>
              )}
            </div>
          )}

          {txKind !== 'transfer' && (
            <div className="ae-grid-2" style={{ gap: 10 }}>
              <label className="ae-field">
                <span>Date</span>
                <input type="date" className="ae-input" value={txDate} onChange={e => setTxDate(e.target.value)} />
              </label>
              <label className="ae-field">
                <span>Recurrence</span>
                <select className="ae-select" value={txRecurring} onChange={e => setTxRecurring(e.target.value as RecurrenceRule)}>
                  <option value="none">One-Time</option>
                  <option value="daily">Daily</option>
                  <option value="weekly">Weekly</option>
                  <option value="monthly">Monthly</option>
                </select>
              </label>
            </div>
          )}

          <button type="button" className="ae-btn ae-btn-primary" onClick={handleSaveTx}>
            Save Transaction
          </button>
        </div>
      </AetherModal>

      {/* ACCOUNT MODAL */}
      <AetherModal open={accModal} title="Add Bank / Cash Account" onClose={() => setAccModal(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label className="ae-field">
            <span>Account Name</span>
            <input className="ae-input" placeholder="HDFC Bank / Cash Wallet" value={accName} onChange={e => setAccName(e.target.value)} />
          </label>
          <div className="ae-grid-2" style={{ gap: 10 }}>
            <label className="ae-field">
              <span>Type</span>
              <select className="ae-select" value={accType} onChange={e => setAccType(e.target.value as LiquidAccountType)}>
                <option value="bank">Bank Account</option>
                <option value="savings_acct">Savings Account</option>
                <option value="wallet">UPI / Wallet</option>
                <option value="cash">Cash</option>
              </select>
            </label>
            <label className="ae-field">
              <span>Current Balance ({currency})</span>
              <input className="ae-input" inputMode="decimal" value={accBalStr} onChange={e => setAccBalStr(e.target.value)} />
            </label>
          </div>
          <label className="ae-field">
            <span>Institution (Optional)</span>
            <input className="ae-input" value={accInst} onChange={e => setAccInst(e.target.value)} />
          </label>
          <button
            type="button"
            className="ae-btn ae-btn-primary"
            onClick={() => {
              if (!accName.trim()) return
              saveLiquidAccount({
                name: accName,
                accountType: accType,
                institution: accInst,
                balanceMinor: parseMajorToMinor(accBalStr, currency),
              })
              setAccName('')
              setAccBalStr('')
              setAccModal(false)
            }}
          >
            Save Account
          </button>
        </div>
      </AetherModal>

      {/* LIABILITY MODAL */}
      <AetherModal open={liabModal} title="Add Liability / Debt" onClose={() => setLiabModal(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label className="ae-field">
            <span>Liability Name</span>
            <input className="ae-input" value={liabName} onChange={e => setLiabName(e.target.value)} />
          </label>
          <div className="ae-grid-2" style={{ gap: 10 }}>
            <label className="ae-field">
              <span>Category</span>
              <select className="ae-select" value={liabCat} onChange={e => setLiabCat(e.target.value as LiabilityCategory)}>
                <option value="loan">Loan</option>
                <option value="credit_card">Credit Card</option>
                <option value="mortgage">Mortgage</option>
                <option value="personal">Personal</option>
                <option value="other">Other</option>
              </select>
            </label>
            <label className="ae-field">
              <span>Interest Rate (% APR)</span>
              <input className="ae-input" type="number" step="0.1" value={liabRateStr} onChange={e => setLiabRateStr(e.target.value)} />
            </label>
            <label className="ae-field">
              <span>Principal ({currency})</span>
              <input className="ae-input" inputMode="decimal" value={liabPrinStr} onChange={e => setLiabPrinStr(e.target.value)} />
            </label>
            <label className="ae-field">
              <span>Remaining Balance ({currency})</span>
              <input className="ae-input" inputMode="decimal" value={liabRemStr} onChange={e => setLiabRemStr(e.target.value)} />
            </label>
          </div>
          <button
            type="button"
            className="ae-btn ae-btn-primary"
            onClick={() => {
              if (!liabName.trim()) return
              const rem = Math.abs(parseMajorToMinor(liabRemStr, currency))
              const prin = Math.max(rem, Math.abs(parseMajorToMinor(liabPrinStr, currency)))
              saveLiability({
                name: liabName,
                category: liabCat,
                principalMinor: prin,
                remainingMinor: rem,
                interestRatePct: Number(liabRateStr) || 0,
                dueDay: null,
              })
              setLiabName('')
              setLiabRemStr('')
              setLiabModal(false)
            }}
          >
            Save Liability
          </button>
        </div>
      </AetherModal>

      {/* INVESTMENT MODAL */}
      <AetherModal open={invModal} title={editInvId ? 'Update Holding' : 'Add Holding'} onClose={() => setInvModal(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="ae-grid-2" style={{ gap: 10 }}>
            <label className="ae-field">
              <span>Asset Name</span>
              <input className="ae-input" value={invName} onChange={e => setInvName(e.target.value)} />
            </label>
            <label className="ae-field">
              <span>Asset Class</span>
              <select className="ae-select" value={invClass} onChange={e => setInvClass(e.target.value as InvestmentAssetClass)}>
                <option value="stock">Stocks</option>
                <option value="mutual_fund">Mutual Fund</option>
                <option value="etf">ETF</option>
                <option value="fd">Fixed Deposit</option>
                <option value="other">Other</option>
              </select>
            </label>
            <label className="ae-field">
              <span>Symbol</span>
              <input className="ae-input" value={invSymbol} onChange={e => setInvSymbol(e.target.value)} />
            </label>
            <label className="ae-field">
              <span>Quantity</span>
              <input className="ae-input" type="number" step="0.01" value={invQtyStr} onChange={e => setInvQtyStr(e.target.value)} />
            </label>
            <label className="ae-field">
              <span>Invested Capital ({currency})</span>
              <input className="ae-input" inputMode="decimal" value={invInvestedStr} onChange={e => setInvInvestedStr(e.target.value)} />
            </label>
            <label className="ae-field">
              <span>Current Valuation ({currency})</span>
              <input className="ae-input" inputMode="decimal" value={invCurrentStr} onChange={e => setInvCurrentStr(e.target.value)} />
            </label>
          </div>
          <button
            type="button"
            className="ae-btn ae-btn-primary"
            onClick={() => {
              if (!invName.trim()) return
              const qty = Math.max(0.0001, Number(invQtyStr) || 1)
              const invMinor = Math.abs(parseMajorToMinor(invInvestedStr, currency))
              const curMinor = Math.abs(parseMajorToMinor(invCurrentStr || invInvestedStr, currency))
              const buyMinor = invBuyStr ? Math.abs(parseMajorToMinor(invBuyStr, currency)) : Math.round(invMinor / qty)
              saveInvestment({
                id: editInvId,
                name: invName,
                symbol: invSymbol,
                assetClass: invClass,
                quantity: qty,
                buyPriceMinor: buyMinor,
                investedMinor: invMinor,
                currentValueMinor: curMinor,
                notes: invNotes,
              })
              setInvModal(false)
            }}
          >
            Save Holding
          </button>
        </div>
      </AetherModal>

      {/* BILL MODAL */}
      <AetherModal open={billModal} title="Add Recurring Bill" onClose={() => setBillModal(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label className="ae-field">
            <span>Bill Name</span>
            <input className="ae-input" value={billTitle} onChange={e => setBillTitle(e.target.value)} />
          </label>
          <div className="ae-grid-2" style={{ gap: 10 }}>
            <label className="ae-field">
              <span>Category</span>
              <select className="ae-select" value={billCat} onChange={e => setBillCat(e.target.value as BillCategory)}>
                {BILL_CATEGORIES.map(c => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
              </select>
            </label>
            <label className="ae-field">
              <span>Amount ({currency})</span>
              <input className="ae-input" inputMode="decimal" value={billAmtStr} onChange={e => setBillAmtStr(e.target.value)} />
            </label>
            <label className="ae-field">
              <span>Due Date</span>
              <input type="date" className="ae-input" value={billDue} onChange={e => setBillDue(e.target.value)} />
            </label>
            <label className="ae-field">
              <span>Recurrence</span>
              <select className="ae-select" value={billRec} onChange={e => setBillRec(e.target.value as RecurrenceRule)}>
                <option value="monthly">Monthly</option>
                <option value="weekly">Weekly</option>
                <option value="daily">Daily</option>
                <option value="none">One-Time</option>
              </select>
            </label>
          </div>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem' }}>
            <input type="checkbox" checked={billAutoLog} onChange={e => setBillAutoLog(e.target.checked)} />
            <span>Auto-log expense transaction when paid</span>
          </label>
          <button
            type="button"
            className="ae-btn ae-btn-primary"
            onClick={() => {
              if (!billTitle.trim()) return
              saveBill({
                title: billTitle,
                category: billCat,
                amountMinor: Math.abs(parseMajorToMinor(billAmtStr, currency)),
                dueDate: billDue,
                recurrence: billRec,
                paid: false,
                lastPaidDate: null,
                autoLogExpense: billAutoLog,
              })
              setBillTitle('')
              setBillAmtStr('')
              setBillModal(false)
            }}
          >
            Save Bill
          </button>
        </div>
      </AetherModal>

      {/* BUDGET MODAL */}
      <AetherModal open={budgetModal} title={`Budget (${selectedMonth})`} onClose={() => setBudgetModal(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label className="ae-field">
            <span>Master Monthly Limit ({currency})</span>
            <input className="ae-input" inputMode="decimal" value={masterBudgetStr} onChange={e => setMasterBudgetStr(e.target.value)} />
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem' }}>
            <input type="checkbox" checked={rolloverEnabled} onChange={e => setRolloverEnabled(e.target.checked)} />
            <span>Enable unused budget rollover</span>
          </label>
          <button
            type="button"
            className="ae-btn ae-btn-primary"
            onClick={() => {
              const catMinor: Record<string, number> = {}
              for (const [k, v] of Object.entries(catLimitInputs)) {
                const m = Math.abs(parseMajorToMinor(v, currency))
                if (m > 0) catMinor[k] = m
              }
              saveMonthlyBudget({
                monthKey: selectedMonth,
                masterLimitMinor: Math.abs(parseMajorToMinor(masterBudgetStr, currency)),
                categoryLimitsMinor: catMinor,
                rolloverEnabled,
              })
              setBudgetModal(false)
            }}
          >
            Save Budget
          </button>
        </div>
      </AetherModal>

      {/* SAVINGS MODAL */}
      <AetherModal open={savModal} title="Create Savings Goal" onClose={() => setSavModal(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label className="ae-field">
            <span>Goal Name</span>
            <input className="ae-input" value={savName} onChange={e => setSavName(e.target.value)} />
          </label>
          <div className="ae-grid-2" style={{ gap: 10 }}>
            <label className="ae-field">
              <span>Target ({currency})</span>
              <input className="ae-input" inputMode="decimal" value={savTargetStr} onChange={e => setSavTargetStr(e.target.value)} />
            </label>
            <label className="ae-field">
              <span>Current Saved ({currency})</span>
              <input className="ae-input" inputMode="decimal" value={savCurrentStr} onChange={e => setSavCurrentStr(e.target.value)} />
            </label>
          </div>
          <label className="ae-field">
            <span>Deadline (Optional)</span>
            <input type="date" className="ae-input" value={savDeadline} onChange={e => setSavDeadline(e.target.value)} />
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem' }}>
            <input type="checkbox" checked={savEmergency} onChange={e => setSavEmergency(e.target.checked)} />
            <span>Emergency Fund</span>
          </label>
          <button
            type="button"
            className="ae-btn ae-btn-primary"
            onClick={() => {
              if (!savName.trim()) return
              saveSavingsGoal({
                name: savName,
                isEmergencyFund: savEmergency,
                targetMinor: Math.abs(parseMajorToMinor(savTargetStr, currency)),
                currentMinor: Math.abs(parseMajorToMinor(savCurrentStr, currency)),
                deadline: savDeadline || null,
              })
              setSavName('')
              setSavTargetStr('')
              setSavCurrentStr('')
              setSavModal(false)
            }}
          >
            Save Savings Goal
          </button>
        </div>
      </AetherModal>

      {/* DEPOSIT / WITHDRAW SAVINGS MODAL */}
      <AetherModal open={Boolean(ledgerGoal)} title={ledgerGoal ? `Adjust ${ledgerGoal.name}` : 'Savings'} onClose={() => setLedgerGoal(null)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="ae-seg-bar" style={{ marginBottom: 4 }}>
            {(['deposit', 'withdraw'] as const).map(m => (
              <button key={m} type="button" className={`ae-seg-pill ${ledgerMode === m ? 'active' : ''}`} onClick={() => setLedgerMode(m)}>
                {m.toUpperCase()}
              </button>
            ))}
          </div>
          <label className="ae-field">
            <span>Amount ({currency})</span>
            <input className="ae-input" inputMode="decimal" value={ledgerDeltaStr} onChange={e => setLedgerDeltaStr(e.target.value)} />
          </label>
          <label className="ae-field">
            <span>Note</span>
            <input className="ae-input" value={ledgerNote} onChange={e => setLedgerNote(e.target.value)} />
          </label>
          <button
            type="button"
            className="ae-btn ae-btn-primary"
            onClick={() => {
              if (!ledgerGoal) return
              const minor = Math.abs(parseMajorToMinor(ledgerDeltaStr, currency))
              if (minor <= 0) return
              adjustSavingsGoal(ledgerGoal.id, ledgerMode === 'deposit' ? minor : -minor, ledgerNote)
              setLedgerGoal(null)
            }}
          >
            Confirm
          </button>
        </div>
      </AetherModal>
    </div>
  )
}
