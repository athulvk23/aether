import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAetherStore, genId } from '../database/useAetherStore.ts'
import { useStore } from '../store/useStore.js'
import {
  analyzePhotoSilhouetteLocal,
  BIOMETRIC_BOUNDS,
  calibrateCharacterPhysique,
  clampHeightCm,
  clampWeightKg,
  PHYSIQUE_CATEGORY_LABELS,
} from '../database/physiqueEngine.ts'
import {
  computeRpgSummary,
  deriveCommanderSkillsAndPerks,
  RPG_ATTRIBUTES,
} from '../database/rpgEngine.ts'
import {
  computeRpgGearProgression,
  isRpgClassUnlocked,
  RPG_CHARACTER_CLASSES,
  UNLOCKABLE_AURA_COSMETICS,
} from '../database/rpgLoadoutEngine.ts'
import { computeAllStreaks } from '../database/streakEngine.ts'
import { computeLifeScore, getTodayIso, type GymWorkoutSummary } from '../database/lifeScoreEngine.ts'
import { compressImageFile, loadMemoryPhoto, saveMemoryPhoto } from '../database/storage.ts'
import type {
  ExperienceLevel,
  PhysiqueCategory,
  RpgCharacterClass,
} from '../database/types.ts'
import { AetherIcon, AetherLogoMark } from './AetherIcons.tsx'
import { AetherPageHeader } from './AetherUI.tsx'
import { Avatar3DCanvas } from './Avatar3DCanvas.tsx'
import { AttributeRadarChart } from './AttributeRadarChart.tsx'
import { EvolutionFormPortrait } from './EvolutionFormPortrait.tsx'

export default function CharacterHubView({ embedded = false }: { embedded?: boolean } = {}) {
  const nav = useNavigate()
  const db = useAetherStore(s => s.db)
  const updateCharacter = useAetherStore(s => s.updateCharacter)
  const approveStartingWeight = useAetherStore(s => s.approveStartingWeight)
  const syncRpgWithGym = useAetherStore(s => s.syncRpgWithGym)
  const toggleExcusedDate = useAetherStore(s => s.toggleExcusedDate)
  const logSelfReportedPenalty = useAetherStore(s => s.logSelfReportedPenalty)

  const gymWorkouts: GymWorkoutSummary[] = useStore(
    (s: { S?: { workouts?: GymWorkoutSummary[] } }) => s.S?.workouts ?? []
  )
  const todayIso = getTodayIso()

  const [panel, setPanel] = useState<'gear' | 'stats' | 'skills' | 'perks' | 'physique'>('gear')
  const [previewClassId, setPreviewClassId] = useState<RpgCharacterClass | null>(null)
  const [pulseCount, setPulseCount] = useState(0)
  const [slipNote, setSlipNote] = useState('')
  const [photoThumbs, setPhotoThumbs] = useState<Record<string, string>>({})
  const [statusMsg, setStatusMsg] = useState<string | null>(null)
  const [heightDraft, setHeightDraft] = useState(String(db.character.heightCm))
  const [weightDraft, setWeightDraft] = useState(String(db.character.weightKg))

  useEffect(() => {
    setHeightDraft(String(db.character.heightCm))
  }, [db.character.heightCm])

  useEffect(() => {
    setWeightDraft(String(db.character.weightKg))
  }, [db.character.weightKg])

  useEffect(() => {
    syncRpgWithGym(gymWorkouts)
  }, [gymWorkouts.length, syncRpgWithGym])

  const cal = db.character.photoCalibration
  useEffect(() => {
    let active = true
    const load = async () => {
      const ids = [cal.frontPhotoId, cal.sidePhotoId, cal.backPhotoId].filter((x): x is string => Boolean(x))
      const next: Record<string, string> = {}
      for (const id of ids) {
        const data = await loadMemoryPhoto(id)
        if (data) next[id] = data
      }
      if (active) setPhotoThumbs(next)
    }
    void load()
    return () => {
      active = false
    }
  }, [cal.frontPhotoId, cal.sidePhotoId, cal.backPhotoId])

  const streaks = useMemo(() => computeAllStreaks(db, gymWorkouts, todayIso), [db, gymWorkouts, todayIso])
  const lifeScore = useMemo(() => computeLifeScore(db, gymWorkouts, todayIso), [db, gymWorkouts, todayIso])
  const rpg = useMemo(
    () => computeRpgSummary(db, lifeScore.totalScore, streaks.overallDiscipline.current),
    [db, lifeScore.totalScore, streaks.overallDiscipline.current]
  )
  const commanderMeta = useMemo(
    () => deriveCommanderSkillsAndPerks(rpg, streaks.overallDiscipline.current),
    [rpg, streaks.overallDiscipline.current]
  )
  const morph = useMemo(
    () =>
      calibrateCharacterPhysique(
        db.character,
        db.bodyLogs,
        gymWorkouts,
        rpg.levelInfo.level,
        streaks.overallDiscipline.current
      ),
    [db.character, db.bodyLogs, gymWorkouts, rpg.levelInfo.level, streaks.overallDiscipline.current]
  )
  const gear = useMemo(
    () =>
      computeRpgGearProgression(
        db,
        gymWorkouts,
        streaks.overallDiscipline.current,
        rpg.levelInfo.level
      ),
    [db, gymWorkouts, streaks.overallDiscipline.current, rpg.levelInfo.level]
  )

  const handlePhotoUpload = async (slot: 'front' | 'side' | 'back', file: File | undefined) => {
    if (!file) return
    const compressed = await compressImageFile(file, 960, 0.8)
    const pid = genId(`cal_${slot}`)
    await saveMemoryPhoto(pid, compressed)
    const sil = slot === 'front' ? await analyzePhotoSilhouetteLocal(compressed) : cal.silhouetteMetrics
    updateCharacter({
      photoCalibration: {
        ...cal,
        [`${slot}PhotoId`]: pid,
        silhouetteMetrics: sil ?? cal.silhouetteMetrics,
        approved: true,
      },
    })
    setStatusMsg(`Saved ${slot} calibration photo locally on device (zero external upload).`)
  }

  const isRestToday = db.rpg.streakConfig.excusedDates.includes(todayIso)

  return (
    <div className={embedded ? '' : 'ae-page'}>
      {!embedded && (
        <AetherPageHeader
          eyebrow="3D RPG CLASS, ARMORY & PROGRESSION"
          title="RPG Armory & Studio"
          subtitle={`${gear.classMeta.name} · ${commanderMeta.silverRankDivision} · Total Power ${rpg.levelInfo.powerScore + gear.totalGearPower}`}
          backTo="/aether/battle"
          actions={
            <>
              <button type="button" className="ae-btn ae-btn-sm" onClick={() => nav('/aether/battle')}>
                1v1 Battle Arena
              </button>
              <button type="button" className="ae-btn ae-btn-sm" onClick={() => nav('/aether/rewards')}>
                Rewards ({rpg.levelInfo.availableXp} XP)
              </button>
              <button type="button" className="ae-btn ae-btn-primary ae-btn-sm" onClick={() => setPulseCount(c => c + 1)}>
                Weapon Strike
              </button>
            </>
          }
        />
      )}

      {/* SCREEN 2 — CENTRAL 3D COMMANDER STAGE WITH LEFT MODE RAIL & RIGHT EQUIPMENT SLOTS */}
      <div
        className="ae-card ae-card-hero"
        style={{
          padding: 14,
          marginBottom: 14,
        }}
      >
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: '64px minmax(0, 1fr) 64px',
            gap: 10,
            alignItems: 'center',
          }}
        >
          {/* Left Rail: Stats | Skills | Perks | Quests */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {(
              [
                { id: 'stats', label: 'Stats', icon: 'shield' },
                { id: 'skills', label: 'Skills', icon: 'focus' },
                { id: 'perks', label: 'Perks', icon: 'trophy' },
              ] as const
            ).map(item => (
              <button
                key={item.id}
                type="button"
                className="ae-quick-tile"
                style={{
                  padding: '9px 4px',
                  borderColor: panel === item.id ? 'var(--ae-acc-border)' : undefined,
                  background: panel === item.id ? 'var(--ae-acc-soft)' : undefined,
                }}
                onClick={() => setPanel(item.id)}
              >
                <AetherIcon name={item.icon} size={16} />
                <span style={{ fontSize: '0.68rem' }}>{item.label}</span>
              </button>
            ))}
            <button
              type="button"
              className="ae-quick-tile"
              style={{ padding: '9px 4px' }}
              onClick={() => nav('/aether/quests')}
            >
              <AetherIcon name="sparkles" size={16} />
              <span style={{ fontSize: '0.68rem' }}>Quests</span>
            </button>
          </div>

          {/* Center Full-Body Skinned 3D RPG Hero */}
          <Avatar3DCanvas
            appearance={db.character.appearance}
            morph={morph}
            level={rpg.levelInfo.level}
            rankTier={rpg.levelInfo.rank.tier}
            gear={gear}
            height={365}
            hideClassPills
            previewFormId={previewClassId}
            celebrateTrigger={pulseCount}
            onSelectClass={(cls: RpgCharacterClass) => {
              setPreviewClassId(null)
              updateCharacter({ appearance: { ...db.character.appearance, rpgClass: cls } })
            }}
          />

          {/* Right Rail: Equipment & Physique Slots (Vector SVG icons, zero emojis) */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <button
              type="button"
              className="ae-quick-tile"
              style={{
                padding: '9px 4px',
                borderColor: panel === 'gear' ? 'var(--ae-acc-border)' : undefined,
                background: panel === 'gear' ? 'var(--ae-acc-soft)' : undefined,
              }}
              title="Headgear & Hair"
              onClick={() => setPanel('gear')}
            >
              <AetherIcon name="helm" size={16} />
              <span style={{ fontSize: '0.65rem' }}>Helm</span>
            </button>
            <button
              type="button"
              className="ae-quick-tile"
              style={{ padding: '9px 4px' }}
              title="Armor & Outfit"
              onClick={() => setPanel('gear')}
            >
              <AetherIcon name="armor" size={16} />
              <span style={{ fontSize: '0.65rem' }}>Armor</span>
            </button>
            <button
              type="button"
              className="ae-quick-tile"
              style={{ padding: '9px 4px' }}
              title="Accessory"
              onClick={() => setPanel('gear')}
            >
              <AetherIcon name="bolt" size={16} />
              <span style={{ fontSize: '0.65rem' }}>Gear</span>
            </button>
            <button
              type="button"
              className="ae-quick-tile"
              style={{
                padding: '9px 4px',
                borderColor: panel === 'physique' ? 'var(--ae-acc-border)' : undefined,
                background: panel === 'physique' ? 'var(--ae-acc-soft)' : undefined,
              }}
              title="Body Calibration"
              onClick={() => setPanel('physique')}
            >
              <AetherIcon name="scale" size={16} />
              <span style={{ fontSize: '0.65rem' }}>Body</span>
            </button>
          </div>
        </div>

        {/* Commander Silver Cosmic Level Bar */}
        <div
          style={{
            marginTop: 12,
            paddingTop: 12,
            borderTop: '1px solid var(--ae-border)',
            display: 'flex',
            alignItems: 'center',
            gap: 12,
          }}
        >
          <AetherLogoMark size={38} />
          <div style={{ flex: 1 }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <div>
                <strong style={{ fontSize: '1.05rem' }}>{db.character.displayName || db.profile.name}</strong>
                <span style={{ fontSize: '0.78rem', color: 'var(--ae-ink-2)', marginLeft: 8 }}>
                  {commanderMeta.silverRankDivision}
                </span>
              </div>
              <strong style={{ fontSize: '0.96rem' }}>Lv. {rpg.levelInfo.level}</strong>
            </div>
            <div className="ae-progress-track" style={{ marginTop: 6, height: 7 }}>
              <div className="ae-progress-fill" style={{ width: `${rpg.levelInfo.levelProgressPct}%` }} />
            </div>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--ae-ink-2)', marginTop: 4 }}>
              <span>
                XP {rpg.levelInfo.totalNetXp} ({rpg.levelInfo.currentLevelXp} / {rpg.levelInfo.nextLevelSpanXp} in level)
              </span>
              <span>Power {rpg.levelInfo.powerScore + gear.totalGearPower}</span>
            </div>
          </div>
        </div>
      </div>

      {/* Mode Switcher Bar */}
      <div className="ae-seg-bar">
        {(
          [
            ['gear', 'Class & Armory Forge'],
            ['stats', 'Attributes & Ledger'],
            ['skills', 'Skills'],
            ['perks', 'Perks & Achievements'],
            ['physique', 'Physique Calibration'],
          ] as const
        ).map(([k, lbl]) => (
          <button
            key={k}
            type="button"
            className={`ae-seg-pill ${panel === k ? 'active' : ''}`}
            onClick={() => setPanel(k)}
          >
            {lbl}
          </button>
        ))}
      </div>

      {statusMsg && (
        <div className="ae-card" style={{ marginBottom: 12, borderColor: 'var(--ae-acc-border)', padding: '10px 14px', fontSize: '0.82rem' }}>
          {statusMsg}
        </div>
      )}

      {/* PANEL 1 — STATS (6 ATTRIBUTE CARDS + RADAR + LEDGER) */}
      {panel === 'stats' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="ae-grid-3">
            {RPG_ATTRIBUTES.map(meta => {
              const det = rpg.attributes[meta.key]
              return (
                <div key={meta.key} className="ae-card" style={{ padding: '12px 14px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span style={{ fontSize: '0.75rem', fontWeight: 700, color: meta.color }}>{meta.key}</span>
                    <span style={{ fontSize: '0.7rem', color: 'var(--ae-ink-2)' }}>{meta.label}</span>
                  </div>
                  <div style={{ fontSize: '1.45rem', fontWeight: 750, marginTop: 4 }}>{det.statValue}</div>
                  <div className="ae-progress-track" style={{ marginTop: 6, height: 5 }}>
                    <div className="ae-progress-fill" style={{ width: `${det.progressToNextStatPct}%`, background: meta.color }} />
                  </div>
                  <div style={{ fontSize: '0.68rem', color: 'var(--ae-ink-3)', marginTop: 4 }}>
                    {det.rawXp} XP · {det.progressToNextStatPct}% to +1
                  </div>
                </div>
              )
            })}
          </div>

          <div className="ae-grid-2">
            <div className="ae-card">
              <h3 className="ae-card-title" style={{ marginBottom: 8 }}>Attribute Balance Radar</h3>
              <AttributeRadarChart points={rpg.radarPoints} size={235} />
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div className="ae-card">
                <h3 className="ae-card-title" style={{ marginBottom: 6 }}>Discipline Guard &amp; Accountability</h3>
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 10 }}>
                  <button
                    type="button"
                    className={`ae-btn ae-btn-sm ${isRestToday ? 'ae-btn-primary' : ''}`}
                    onClick={() => toggleExcusedDate(todayIso)}
                  >
                    {isRestToday ? '✓ Recovery / Rest Day Active' : 'Mark Today Rest / Illness Day'}
                  </button>
                </div>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    className="ae-input"
                    placeholder="Unplanned junk/sugar note"
                    value={slipNote}
                    onChange={e => setSlipNote(e.target.value)}
                  />
                  <button
                    type="button"
                    className="ae-btn ae-btn-sm"
                    onClick={() => {
                      logSelfReportedPenalty('junk_food', slipNote)
                      setSlipNote('')
                      setStatusMsg(`Recorded discipline slip (${db.rpg.xpConfig.junkFoodPenaltyXp} XP).`)
                    }}
                  >
                    Log Slip ({db.rpg.xpConfig.junkFoodPenaltyXp} XP)
                  </button>
                </div>
              </div>

              <div className="ae-card">
                <h3 className="ae-card-title" style={{ marginBottom: 8 }}>Audited XP Ledger</h3>
                {db.rpg.xpLedger.length === 0 ? (
                  <div className="ae-empty">Complete tasks, habits, workouts, meals, or study sessions to earn verified XP.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 185, overflowY: 'auto' }}>
                    {db.rpg.xpLedger.slice(0, 12).map(ev => (
                      <div
                        key={ev.id}
                        style={{
                          display: 'flex',
                          justifyContent: 'space-between',
                          fontSize: '0.77rem',
                          paddingBottom: 5,
                          borderBottom: '1px solid var(--ae-border)',
                        }}
                      >
                        <span>
                          <strong>[{ev.attribute}]</strong> {ev.reason}
                        </span>
                        <span style={{ fontWeight: 700, color: ev.deltaXp >= 0 ? 'var(--ae-green)' : 'var(--ae-red)' }}>
                          {ev.deltaXp >= 0 ? `+${ev.deltaXp}` : ev.deltaXp} XP
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PANEL 2 — SKILLS */}
      {panel === 'skills' && (
        <div className="ae-grid-2">
          {commanderMeta.skills.map(sk => (
            <div key={sk.id} className="ae-card">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 6 }}>
                <span className="ae-badge ae-badge-acc">{sk.attribute} · Tier {sk.tier}</span>
                <span className={`ae-badge ${sk.unlocked ? 'ae-badge-green' : ''}`}>
                  {sk.unlocked ? 'Active' : 'Base Tier'}
                </span>
              </div>
              <h3 className="ae-card-title" style={{ marginBottom: 4 }}>{sk.name}</h3>
              <p style={{ margin: '0 0 8px', fontSize: '0.79rem', color: 'var(--ae-ink-2)' }}>{sk.description}</p>
              <div className="ae-progress-track">
                <div className="ae-progress-fill" style={{ width: `${sk.progressPct}%` }} />
              </div>
            </div>
          ))}
        </div>
      )}

      {/* PANEL 3 — PERKS & ACHIEVEMENTS */}
      {panel === 'perks' && (
        <div className="ae-grid-2">
          <div className="ae-card">
            <h3 className="ae-card-title" style={{ marginBottom: 10 }}>Commander Perks</h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {commanderMeta.perks.map(pk => (
                <div key={pk.id} className="ae-card-soft" style={{ opacity: pk.active ? 1 : 0.6 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <strong style={{ fontSize: '0.86rem' }}>{pk.name}</strong>
                    <span className={`ae-badge ${pk.active ? 'ae-badge-green' : ''}`}>
                      {pk.active ? 'Unlocked' : pk.requirement}
                    </span>
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--ae-ink-2)', marginTop: 4 }}>{pk.effect}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="ae-card">
            <h3 className="ae-card-title" style={{ marginBottom: 10 }}>
              Achievements ({db.rpg.achievements.filter(a => a.unlockedAt).length}/{db.rpg.achievements.length})
            </h3>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
              {db.rpg.achievements.map(ach => (
                <div
                  key={ach.id}
                  className="ae-card-soft"
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', opacity: ach.unlockedAt ? 1 : 0.58 }}
                >
                  <div>
                    <div style={{ fontSize: '0.84rem', fontWeight: 650 }}>{ach.title}</div>
                    <div style={{ fontSize: '0.72rem', color: 'var(--ae-ink-2)' }}>{ach.description}</div>
                  </div>
                  <span className={`ae-badge ${ach.unlockedAt ? 'ae-badge-green' : ''}`}>
                    {ach.unlockedAt ? `+${ach.xpReward} XP` : 'Locked'}
                  </span>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* PANEL 4 — RPG CLASS SELECTOR & TASK-DRIVEN 6-SLOT ARMORY FORGE */}
      {panel === 'gear' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {/* 5 Earned Skinned 3D RPG Character Classes (Starts Bronze / E-Rank Normal Human) */}
          <div className="ae-card">
            <div className="ae-card-head">
              <div>
                <h3 className="ae-card-title">Earned Hunter Evolutions</h3>
                <div style={{ fontSize: '0.76rem', color: 'var(--ae-ink-2)', marginTop: 2 }}>
                  Everyone begins at Level 1 (Bronze / E-Rank) as a Normal Human. Level up through daily consistency to unlock higher classes &amp; Battle Power.
                </div>
              </div>
              <span className="ae-badge ae-badge-acc">
                Lv.{rpg.levelInfo.level} · +{gear.totalGearPower} Gear PWR
              </span>
            </div>

            <div className="ae-grid-2">
              {RPG_CHARACTER_CLASSES.map(cls => {
                const unlocked = isRpgClassUnlocked(cls.id, rpg.levelInfo.level)
                const active = gear.rpgClass === cls.id
                const isPreviewing = previewClassId === cls.id
                return (
                  <button
                    key={cls.id}
                    type="button"
                    className="ae-menu-row"
                    style={{
                      alignItems: 'flex-start',
                      flexDirection: 'column',
                      gap: 8,
                      opacity: unlocked || isPreviewing ? 1 : 0.72,
                      cursor: 'pointer',
                      borderColor: active
                        ? 'var(--ae-acc-border)'
                        : isPreviewing
                          ? 'rgba(168, 85, 247, 0.55)'
                          : undefined,
                      background: active ? 'var(--ae-acc-soft)' : undefined,
                    }}
                    onClick={() => {
                      if (unlocked) {
                        setPreviewClassId(null)
                        updateCharacter({
                          appearance: { ...db.character.appearance, rpgClass: cls.id },
                        })
                      } else {
                        setPreviewClassId(prev => (prev === cls.id ? null : cls.id))
                      }
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', alignItems: 'center', gap: 10 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                        <EvolutionFormPortrait formId={cls.id} size={42} locked={!unlocked} />
                        <div>
                          <strong style={{ fontSize: '0.92rem' }}>{cls.name}</strong>
                          <div className="ae-mono" style={{ fontSize: '0.68rem', color: 'var(--ae-acc-ink)' }}>
                            {cls.requiredRank}-Rank · Lv.{cls.minLevel} · {cls.baseBattlePower} Base PWR
                          </div>
                        </div>
                      </div>
                      <span className={`ae-badge ${active ? 'ae-badge-acc' : unlocked ? 'ae-badge-green' : ''}`}>
                        {active ? 'Equipped' : unlocked ? 'Equip' : isPreviewing ? 'Previewing 3D' : `Preview · Lv.${cls.minLevel}`}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--ae-ink-2)', lineHeight: 1.4 }}>
                      {cls.description}
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          {/* 6 Task-Driven Equipment Slots */}
          <div className="ae-card">
            <div className="ae-card-head">
              <div>
                <h3 className="ae-card-title">Task-Forged Equipment Loadout</h3>
                <div style={{ fontSize: '0.76rem', color: 'var(--ae-ink-2)', marginTop: 2 }}>
                  Every weapon, shield, plate tier, helm, and arcane orbital upgrades automatically as you complete real tasks, habits, workouts, and study sessions.
                </div>
              </div>
            </div>

            <div className="ae-grid-2">
              {gear.slotList.map(slot => (
                <div key={slot.slot} className="ae-card-soft" style={{ display: 'flex', flexDirection: 'column', gap: 7 }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <span className="ae-mono" style={{ fontSize: '0.68rem', color: 'var(--ae-ink-2)' }}>
                      {slot.slotLabel.toUpperCase()} · {slot.attribute}
                    </span>
                    <span className={`ae-badge ${slot.tier >= 3 ? 'ae-badge-acc' : slot.tier >= 1 ? 'ae-badge-green' : ''}`}>
                      T{slot.tier} · {slot.rarity} (+{slot.gearPowerBonus} PWR)
                    </span>
                  </div>

                  <div style={{ fontSize: '0.92rem', fontWeight: 700 }}>{slot.itemName}</div>

                  <div className="ae-progress-track">
                    <div className="ae-progress-fill" style={{ width: `${slot.progressPct}%` }} />
                  </div>

                  <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8, fontSize: '0.72rem', color: 'var(--ae-ink-2)' }}>
                    <span>{slot.sourceSummary}</span>
                    <span className="ae-mono">{slot.progressPct}%</span>
                  </div>

                  <div style={{ fontSize: '0.72rem', color: 'var(--ae-acc-ink)' }}>
                    {slot.nextRequirementText}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Equipment Visibility Toggles & Enchantment Aura */}
          <div className="ae-card">
            <h3 className="ae-card-title" style={{ marginBottom: 12 }}>Gear Visibility &amp; Enchantment Aura</h3>
            <div className="ae-grid-4" style={{ marginBottom: 14 }}>
              {(
                [
                  { key: 'showWeapon', label: 'Weapon' },
                  { key: 'showShield', label: 'Offhand / Shield' },
                  { key: 'showHelmet', label: 'Helm / Visor' },
                  { key: 'showCloak', label: 'Cape / Cloak' },
                ] as const
              ).map(t => {
                const isOn = db.character.appearance[t.key] !== false
                return (
                  <button
                    key={t.key}
                    type="button"
                    className={`ae-btn ae-btn-sm ${isOn ? 'ae-btn-soft' : ''}`}
                    onClick={() =>
                      updateCharacter({
                        appearance: { ...db.character.appearance, [t.key]: !isOn },
                      })
                    }
                  >
                    <span>{t.label}:</span>
                    <strong>{isOn ? 'ON' : 'HIDDEN'}</strong>
                  </button>
                )
              })}
            </div>

            <div>
              <div className="ae-field-label" style={{ marginBottom: 6 }}>Earned Runic Enchantment &amp; Rim Light Cosmetics</div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                {UNLOCKABLE_AURA_COSMETICS.map(cos => {
                  const unlocked = rpg.levelInfo.level >= cos.minLevel
                  return (
                    <button
                      key={cos.hex}
                      type="button"
                      disabled={!unlocked}
                      title={unlocked ? cos.name : `${cos.name} — unlocks at Lv.${cos.minLevel}`}
                      aria-label={`Set aura color ${cos.name}`}
                      onClick={() => {
                        if (!unlocked) return
                        updateCharacter({ appearance: { ...db.character.appearance, auraColor: cos.hex } })
                      }}
                      style={{
                        width: 34,
                        height: 34,
                        borderRadius: '50%',
                        background: cos.hex,
                        opacity: unlocked ? 1 : 0.3,
                        border: db.character.appearance.auraColor === cos.hex ? '2.5px solid #fff' : '1px solid var(--ae-border-strong)',
                        cursor: unlocked ? 'pointer' : 'not-allowed',
                        fontSize: '0.58rem',
                        color: '#fff',
                        fontWeight: 700,
                      }}
                    >
                      {!unlocked ? `L${cos.minLevel}` : ''}
                    </button>
                  )
                })}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* PANEL 5 — PHYSIQUE CALIBRATION */}
      {panel === 'physique' && (
        <div className="ae-grid-2">
          <div className="ae-card">
            <h3 className="ae-card-title" style={{ marginBottom: 12 }}>Biometrics &amp; Strength Calibration</h3>
            <div className="ae-grid-2" style={{ gap: 10 }}>
              <label className="ae-field">
                <span>Commander Name</span>
                <input
                  className="ae-input"
                  value={db.character.displayName}
                  onChange={e => updateCharacter({ displayName: e.target.value })}
                />
              </label>
              <label className="ae-field">
                <span>Training Experience</span>
                <select
                  className="ae-select"
                  value={db.character.experienceLevel}
                  onChange={e => updateCharacter({ experienceLevel: e.target.value as ExperienceLevel })}
                >
                  <option value="beginner">Beginner (&lt;1 yr)</option>
                  <option value="intermediate">Intermediate (1–3 yrs)</option>
                  <option value="advanced">Advanced (3–6 yrs)</option>
                  <option value="elite">Elite (6+ yrs)</option>
                </select>
              </label>
              <label className="ae-field">
                <span>Height (cm) · {BIOMETRIC_BOUNDS.minHeightCm}–{BIOMETRIC_BOUNDS.maxHeightCm}</span>
                <input
                  type="number"
                  min={BIOMETRIC_BOUNDS.minHeightCm}
                  max={BIOMETRIC_BOUNDS.maxHeightCm}
                  className="ae-input"
                  value={heightDraft}
                  onChange={e => {
                    const raw = e.target.value
                    setHeightDraft(raw)
                    const n = Number(raw)
                    if (raw !== '' && Number.isFinite(n) && n >= BIOMETRIC_BOUNDS.minHeightCm) {
                      const clamped = clampHeightCm(n, db.character.heightCm)
                      updateCharacter({ heightCm: clamped })
                      if (n > BIOMETRIC_BOUNDS.maxHeightCm) setHeightDraft(String(clamped))
                    }
                  }}
                  onBlur={e => {
                    const raw = e.currentTarget.value.trim()
                    const clamped =
                      raw === ''
                        ? db.character.heightCm
                        : clampHeightCm(Number(raw), db.character.heightCm)
                    updateCharacter({ heightCm: clamped })
                    setHeightDraft(String(clamped))
                  }}
                />
              </label>
              <label className="ae-field">
                <span>Current Weight (kg) · {BIOMETRIC_BOUNDS.minWeightKg}–{BIOMETRIC_BOUNDS.maxWeightKg}</span>
                <input
                  type="number"
                  step="0.1"
                  min={BIOMETRIC_BOUNDS.minWeightKg}
                  max={BIOMETRIC_BOUNDS.maxWeightKg}
                  className="ae-input"
                  value={weightDraft}
                  onChange={e => {
                    const raw = e.target.value
                    setWeightDraft(raw)
                    const n = Number(raw)
                    if (raw !== '' && Number.isFinite(n) && n >= BIOMETRIC_BOUNDS.minWeightKg) {
                      const clamped = clampWeightKg(n, db.character.weightKg)
                      updateCharacter({ weightKg: clamped })
                      if (n > BIOMETRIC_BOUNDS.maxWeightKg) setWeightDraft(String(clamped))
                    }
                  }}
                  onBlur={e => {
                    const raw = e.currentTarget.value.trim()
                    const clamped =
                      raw === ''
                        ? db.character.weightKg
                        : clampWeightKg(Number(raw), db.character.weightKg)
                    updateCharacter({ weightKg: clamped })
                    setWeightDraft(String(clamped))
                  }}
                />
              </label>
              <label className="ae-field">
                <span>Body Fat %</span>
                <input
                  type="number"
                  step="0.5"
                  placeholder={`Est: ${morph.estimatedBodyFatPct}%`}
                  className="ae-input"
                  value={db.character.bodyFatPct ?? ''}
                  onChange={e =>
                    updateCharacter({
                      bodyFatPct: e.target.value === '' ? null : Number(e.target.value),
                    })
                  }
                />
              </label>
              <label className="ae-field">
                <span>Workouts / Week</span>
                <input
                  type="number"
                  min={1}
                  max={7}
                  className="ae-input"
                  value={db.character.workoutFreqTarget}
                  onChange={e => updateCharacter({ workoutFreqTarget: Math.max(1, Math.min(7, Number(e.target.value) || 4)) })}
                />
              </label>
            </div>

            <div className="ae-grid-4" style={{ gap: 8, marginTop: 8 }}>
              {(['waistCm', 'chestCm', 'armCm', 'thighCm'] as const).map(field => (
                <label key={field} className="ae-field">
                  <span>{field.replace('Cm', '').toUpperCase()} (cm)</span>
                  <input
                    type="number"
                    step="0.5"
                    className="ae-input"
                    value={db.character.measurements[field] ?? ''}
                    onChange={e =>
                      updateCharacter({
                        measurements: {
                          ...db.character.measurements,
                          [field]: e.target.value === '' ? null : Number(e.target.value),
                        },
                      })
                    }
                  />
                </label>
              ))}
            </div>

            <div style={{ marginTop: 10, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
              <span style={{ fontSize: '0.78rem', color: 'var(--ae-ink-2)' }}>
                Baseline: <strong>{db.character.startingWeightKg ? `${db.character.startingWeightKg} kg` : 'Unapproved'}</strong>
              </span>
              <button
                type="button"
                className="ae-btn ae-btn-sm"
                onClick={() => {
                  approveStartingWeight(db.character.weightKg)
                  setStatusMsg(`Approved ${db.character.weightKg} kg baseline for milestone rewards.`)
                }}
              >
                Approve {db.character.weightKg} kg Baseline
              </button>
            </div>
          </div>

          <div className="ae-card">
            <h3 className="ae-card-title" style={{ marginBottom: 6 }}>Local Silhouette Calibration</h3>
            <p style={{ fontSize: '0.78rem', color: 'var(--ae-ink-2)', marginTop: 0 }}>
              Stored 100% offline in your device photo vault (`AetherLifeVault`).
            </p>
            <div className="ae-grid-3" style={{ gap: 8, marginBottom: 12 }}>
              {(['front', 'side', 'back'] as const).map(slot => {
                const pid = cal[`${slot}PhotoId` as const]
                const thumb = pid ? photoThumbs[pid] : undefined
                return (
                  <label key={slot} className="ae-card-soft" style={{ padding: 8, textAlign: 'center', cursor: 'pointer' }}>
                    <div style={{ fontSize: '0.7rem', fontWeight: 650, textTransform: 'uppercase', marginBottom: 6 }}>{slot}</div>
                    {thumb ? (
                      <img src={thumb} alt={slot} style={{ width: '100%', height: 84, objectFit: 'cover', borderRadius: 8 }} />
                    ) : (
                      <div style={{ height: 84, display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '0.72rem', color: 'var(--ae-ink-3)' }}>
                        + Upload
                      </div>
                    )}
                    <input
                      type="file"
                      accept="image/*"
                      style={{ display: 'none' }}
                      onChange={e => void handlePhotoUpload(slot, e.target.files?.[0])}
                    />
                  </label>
                )
              })}
            </div>

            <label className="ae-field">
              <span>Physique Classification Override</span>
              <select
                className="ae-select"
                value={cal.manualOverrideCategory ?? ''}
                onChange={e =>
                  updateCharacter({
                    photoCalibration: {
                      ...cal,
                      manualOverrideCategory:
                        e.target.value === '' ? null : (e.target.value as PhysiqueCategory),
                    },
                  })
                }
              >
                <option value="">Auto ({PHYSIQUE_CATEGORY_LABELS[morph.category]})</option>
                {(Object.keys(PHYSIQUE_CATEGORY_LABELS) as PhysiqueCategory[]).map(k => (
                  <option key={k} value={k}>
                    {PHYSIQUE_CATEGORY_LABELS[k]}
                  </option>
                ))}
              </select>
            </label>
          </div>
        </div>
      )}
    </div>
  )
}
