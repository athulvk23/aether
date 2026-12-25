import { useMemo, useState } from 'react'
import { useAetherStore } from '../database/useAetherStore.ts'
import { useStore } from '../store/useStore.js'
import { getTodayIso, type GymWorkoutSummary } from '../database/lifeScoreEngine.ts'
import { computeRpgSummary, evaluateRewardUnlock } from '../database/rpgEngine.ts'
import { computeAllStreaks } from '../database/streakEngine.ts'
import { formatMinor, parseMajorToMinor } from '../database/financeEngine.ts'
import type { RewardCategory, RewardUnlockType } from '../database/types.ts'
import { AetherModal, AetherPageHeader } from './AetherUI.tsx'

export default function RewardStoreView() {
  const db = useAetherStore(s => s.db)
  const saveReward = useAetherStore(s => s.saveReward)
  const redeemReward = useAetherStore(s => s.redeemReward)
  const deleteReward = useAetherStore(s => s.deleteReward)
  const approveStartingWeight = useAetherStore(s => s.approveStartingWeight)

  const gymWorkouts: GymWorkoutSummary[] = useStore(
    (s: { S?: { workouts?: GymWorkoutSummary[] } }) => s.S?.workouts ?? []
  )
  const todayIso = getTodayIso()
  const cur = db.profile.currency

  const streaks = useMemo(() => computeAllStreaks(db, gymWorkouts, todayIso), [db, gymWorkouts, todayIso])
  const rpg = useMemo(
    () => computeRpgSummary(db, 0, streaks.overallDiscipline.current),
    [db, streaks.overallDiscipline.current]
  )

  const [catFilter, setCatFilter] = useState<'all' | RewardCategory>('all')
  const [modalOpen, setModalOpen] = useState(false)
  const [title, setTitle] = useState('')
  const [description, setDescription] = useState('')
  const [category, setCategory] = useState<RewardCategory>('food')
  const [unlockType, setUnlockType] = useState<RewardUnlockType>('xp')
  const [xpCost, setXpCost] = useState('250')
  const [weightDelta, setWeightDelta] = useState('-5')
  const [savingsMajor, setSavingsMajor] = useState('25000')
  const [streakDays, setStreakDays] = useState('14')
  const [feedback, setFeedback] = useState<string | null>(null)

  const latestWeight =
    db.bodyLogs.length > 0
      ? [...db.bodyLogs].sort((a, b) => b.date.localeCompare(a.date))[0]!.weightKg
      : db.weightLogs.length > 0
        ? db.weightLogs[db.weightLogs.length - 1]!.weightKg
        : db.character.weightKg

  const filteredRewards = db.rpg.rewards.filter(r => catFilter === 'all' || r.category === catFilter)
  const allRedemptions = db.rpg.rewards
    .flatMap(r => r.redemptions.map(red => ({ ...red, rewardTitle: r.title })))
    .sort((a, b) => b.date.localeCompare(a.date))

  const handleCreateReward = () => {
    if (!title.trim()) return
    saveReward({
      title: title.trim(),
      description: description.trim() || 'Earned personal reward milestone.',
      category,
      unlockType,
      xpCost: Math.max(0, Number(xpCost) || 0),
      targetWeightDeltaKg: unlockType === 'weight_delta' ? Number(weightDelta) || -5 : null,
      approvedStartingWeightKg:
        unlockType === 'weight_delta' ? (db.character.startingWeightKg ?? latestWeight) : null,
      targetSavingsMinor:
        unlockType === 'savings_milestone' ? parseMajorToMinor(savingsMajor, cur) : null,
      targetStreakDays: unlockType === 'streak' ? Math.max(1, Number(streakDays) || 7) : null,
      achievementCode: unlockType === 'achievement' ? 'FIRST_WORKOUT' : null,
      enabled: true,
      guardrailNote:
        category === 'food'
          ? 'Enjoy mindfully as part of sustainable nutrition — never starve or punish afterward.'
          : 'Keep sleep, budget, and recovery aligned.',
    })
    setTitle('')
    setDescription('')
    setModalOpen(false)
    setFeedback('Saved custom reward to your Reward Store.')
  }

  return (
    <div className="ae-page">
      <AetherPageHeader
        eyebrow="EARNED REWARDS & MILESTONES"
        title="Reward Store"
        subtitle="Turn disciplined training, weight milestones, savings, and Life XP into guilt-free real-world rewards."
        backTo="/aether/life"
        actions={
          <button type="button" className="ae-btn ae-btn-primary" onClick={() => setModalOpen(true)}>
            + Custom Reward
          </button>
        }
      />

      {/* Balance & Baseline Banner */}
      <div className="ae-grid-3" style={{ marginBottom: 14 }}>
        <div className="ae-card" style={{ padding: 12 }}>
          <div style={{ fontSize: '0.72rem', color: 'var(--ae-ink-2)' }}>Redeemable Life XP</div>
          <div style={{ fontSize: '1.45rem', fontWeight: 700, color: 'var(--ae-acc)' }}>
            {rpg.levelInfo.availableXp} XP
          </div>
          <div style={{ fontSize: '0.7rem', color: 'var(--ae-ink-3)' }}>
            {rpg.levelInfo.spentRewardXp} XP redeemed all-time
          </div>
        </div>
        <div className="ae-card" style={{ padding: 12 }}>
          <div style={{ fontSize: '0.72rem', color: 'var(--ae-ink-2)' }}>Weight Milestone Baseline</div>
          <div style={{ fontSize: '1.15rem', fontWeight: 700 }}>
            {db.character.startingWeightKg ? `${db.character.startingWeightKg} kg` : 'Unapproved'}{' '}
            <span style={{ fontSize: '0.8rem', color: 'var(--ae-ink-2)' }}>→ Now {latestWeight} kg</span>
          </div>
          {!db.character.startingWeightKg && (
            <button
              type="button"
              className="ae-btn ae-btn-ghost"
              style={{ marginTop: 6, padding: '4px 10px', fontSize: '0.72rem' }}
              onClick={() => {
                approveStartingWeight(latestWeight)
                setFeedback(`Approved ${latestWeight} kg as starting weight for weight-milestone rewards.`)
              }}
            >
              Approve {latestWeight} kg Baseline
            </button>
          )}
        </div>
        <div className="ae-card" style={{ padding: 12 }}>
          <div style={{ fontSize: '0.72rem', color: 'var(--ae-ink-2)' }}>Discipline Streak</div>
          <div style={{ fontSize: '1.45rem', fontWeight: 700 }}>{streaks.overallDiscipline.current} Days</div>
          <div style={{ fontSize: '0.7rem', color: 'var(--ae-ink-3)' }}>Unlocks streak-gated gear & treats</div>
        </div>
      </div>

      {feedback && (
        <div className="ae-card" style={{ marginBottom: 12, padding: '10px 14px', borderColor: 'var(--ae-acc-border)', fontSize: '0.82rem' }}>
          {feedback}
        </div>
      )}

      {/* Category Filter */}
      <div style={{ display: 'flex', gap: 8, marginBottom: 14, flexWrap: 'wrap' }}>
        {(['all', 'food', 'entertainment', 'gaming', 'shopping', 'activity', 'custom'] as const).map(c => (
          <button
            key={c}
            type="button"
            className={`ae-chip ${catFilter === c ? 'active' : ''}`}
            onClick={() => setCatFilter(c)}
          >
            {c === 'all' ? 'All Rewards' : c.charAt(0).toUpperCase() + c.slice(1)}
          </button>
        ))}
      </div>

      {/* Rewards Grid */}
      <div className="ae-grid-2" style={{ marginBottom: 18 }}>
        {filteredRewards.map(r => {
          const ev = evaluateRewardUnlock(r, db, rpg.levelInfo.availableXp, streaks.overallDiscipline.current)
          return (
            <div key={r.id} className="ae-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, marginBottom: 6 }}>
                  <span className="ae-badge">{r.category.toUpperCase()}</span>
                  <span
                    className="ae-badge"
                    style={{
                      color: ev.canRedeemNow ? 'var(--ae-green)' : 'var(--ae-ink-2)',
                      borderColor: ev.canRedeemNow ? 'rgba(34,197,94,0.4)' : undefined,
                    }}
                  >
                    {ev.statusLabel}
                  </span>
                </div>
                <h3 style={{ margin: 0, fontSize: '1rem', fontWeight: 650 }}>{r.title}</h3>
                <p style={{ margin: '4px 0 8px', fontSize: '0.8rem', color: 'var(--ae-ink-2)' }}>{r.description}</p>

                <div className="ae-progress-track" style={{ height: 6 }}>
                  <div
                    className="ae-progress-fill"
                    style={{
                      width: `${ev.progressPct}%`,
                      background: ev.unlocked ? 'var(--ae-green)' : 'var(--ae-acc)',
                    }}
                  />
                </div>
                <div style={{ fontSize: '0.73rem', color: 'var(--ae-ink-2)', marginTop: 4 }}>{ev.missingDetail}</div>
                {r.guardrailNote && (
                  <div style={{ fontSize: '0.7rem', color: 'var(--ae-ink-3)', marginTop: 6, fontStyle: 'italic' }}>
                    Guardrail: {r.guardrailNote}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, paddingTop: 8, borderTop: '1px solid var(--ae-border)' }}>
                <span style={{ fontSize: '0.76rem', color: 'var(--ae-ink-2)' }}>
                  {r.xpCost > 0 ? `Cost: ${r.xpCost} XP` : 'Milestone Unlock (0 XP)'} · Redeemed {r.redemptions.length}x
                </span>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button
                    type="button"
                    className="ae-btn ae-btn-ghost"
                    style={{ padding: '5px 9px', fontSize: '0.74rem' }}
                    onClick={() => saveReward({ ...r, enabled: !r.enabled })}
                  >
                    {r.enabled ? 'Pause' : 'Enable'}
                  </button>
                  <button
                    type="button"
                    className="ae-btn ae-btn-ghost"
                    style={{ padding: '5px 9px', fontSize: '0.74rem' }}
                    onClick={() => deleteReward(r.id)}
                  >
                    ✕
                  </button>
                  <button
                    type="button"
                    disabled={!ev.canRedeemNow}
                    className="ae-btn ae-btn-primary"
                    style={{ opacity: ev.canRedeemNow ? 1 : 0.45 }}
                    onClick={() => {
                      const ok = redeemReward(r.id)
                      if (ok) setFeedback(`Redeemed "${r.title}"! Recorded in your Redemption Ledger.`)
                    }}
                  >
                    Redeem
                  </button>
                </div>
              </div>
            </div>
          )
        })}
      </div>

      {/* Redemption Ledger */}
      <div className="ae-card">
        <h3 className="ae-card-title" style={{ marginBottom: 8 }}>Redemption History ({allRedemptions.length})</h3>
        {allRedemptions.length === 0 ? (
          <div className="ae-empty">No rewards redeemed yet. Hit your milestones and enjoy earned rewards guilt-free!</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            {allRedemptions.map(red => (
              <div
                key={red.id}
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  fontSize: '0.8rem',
                  paddingBottom: 6,
                  borderBottom: '1px solid var(--ae-border)',
                }}
              >
                <span>
                  <strong>{red.rewardTitle}</strong> · {red.date}
                </span>
                <span style={{ color: 'var(--ae-acc)' }}>{red.xpSpent > 0 ? `-${red.xpSpent} XP` : 'Milestone Claimed'}</span>
              </div>
            ))}
          </div>
        )}
      </div>

      <AetherModal open={modalOpen} title="Create Custom Reward" onClose={() => setModalOpen(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <label className="ae-field">
            <span>Reward Title</span>
            <input
              className="ae-input"
              placeholder="e.g., Planned Cheat Burger / New Running Shoes"
              value={title}
              onChange={e => setTitle(e.target.value)}
            />
          </label>
          <label className="ae-field">
            <span>Description</span>
            <input
              className="ae-input"
              placeholder="Criteria and context"
              value={description}
              onChange={e => setDescription(e.target.value)}
            />
          </label>
          <div className="ae-grid-2" style={{ gap: 10 }}>
            <label className="ae-field">
              <span>Category</span>
              <select className="ae-input" value={category} onChange={e => setCategory(e.target.value as RewardCategory)}>
                <option value="food">Food Treats</option>
                <option value="entertainment">Entertainment</option>
                <option value="gaming">Gaming</option>
                <option value="shopping">Shopping</option>
                <option value="activity">Personal Activity</option>
                <option value="custom">Custom</option>
              </select>
            </label>
            <label className="ae-field">
              <span>Unlock Rule</span>
              <select className="ae-input" value={unlockType} onChange={e => setUnlockType(e.target.value as RewardUnlockType)}>
                <option value="xp">Redeemable XP</option>
                <option value="weight_delta">Weight Change Milestone (kg)</option>
                <option value="savings_milestone">Savings Milestone ({formatMinor(100000, cur).replace(/[0-9.,]/g, '')})</option>
                <option value="streak">Discipline Streak Days</option>
              </select>
            </label>
          </div>

          {unlockType === 'weight_delta' && (
            <label className="ae-field">
              <span>Target Weight Change from Baseline (e.g. -5 for losing 5 kg, +3 for lean gain)</span>
              <input
                type="number"
                step="0.5"
                className="ae-input"
                value={weightDelta}
                onChange={e => setWeightDelta(e.target.value)}
              />
            </label>
          )}

          {unlockType === 'savings_milestone' && (
            <label className="ae-field">
              <span>Target Total Savings ({cur})</span>
              <input
                type="number"
                className="ae-input"
                value={savingsMajor}
                onChange={e => setSavingsMajor(e.target.value)}
              />
            </label>
          )}

          {unlockType === 'streak' && (
            <label className="ae-field">
              <span>Target Discipline Streak (Days)</span>
              <input
                type="number"
                className="ae-input"
                value={streakDays}
                onChange={e => setStreakDays(e.target.value)}
              />
            </label>
          )}

          <label className="ae-field">
            <span>XP Cost on Redemption (0 for pure milestone unlock)</span>
            <input type="number" className="ae-input" value={xpCost} onChange={e => setXpCost(e.target.value)} />
          </label>

          <button type="button" className="ae-btn ae-btn-primary" onClick={handleCreateReward}>
            Save Reward
          </button>
        </div>
      </AetherModal>
    </div>
  )
}
