import { useEffect, useMemo, useRef, useState } from 'react'
import { useAetherStore } from '../database/useAetherStore.ts'
import { useStore } from '../store/useStore.js'
import {
  BUILTIN_SPARRING_RIVALS,
  buildPlayerFighterCard,
  createDuelSession,
  decodeFighterQrPayload,
  encodeFighterQrPayload,
  stepDuelTurn,
  type BattleFighterCard,
  type DuelAction,
  type DuelSessionState,
} from '../database/battleEngine.ts'
import {
  EVOLUTION_FORMS,
  EVOLUTION_RANKS,
  computeEvolutionFormStats,
  evaluateFormUnlockRequirements,
  getEvolutionForm,
  isEvolutionFormUnlocked,
} from '../database/evolutionTree.ts'
import { computeLifeScore, getTodayIso, type GymWorkoutSummary } from '../database/lifeScoreEngine.ts'
import { calibrateCharacterPhysique } from '../database/physiqueEngine.ts'
import { computeRpgSummary, xpForLevelStart } from '../database/rpgEngine.ts'
import { computeRpgGearProgression, isRpgClassUnlocked, RPG_CHARACTER_CLASSES } from '../database/rpgLoadoutEngine.ts'
import { computeAllStreaks } from '../database/streakEngine.ts'
import type { RpgCharacterClass } from '../database/types.ts'
import { renderQrToCanvas } from '../lib/qr.js'
import { importCodeFromImage, scanCode, webScanner } from '../lib/scan.js'
import { AetherIcon } from './AetherIcons.tsx'
import { AetherModal, AetherPageHeader } from './AetherUI.tsx'
import { Avatar3DCanvas } from './Avatar3DCanvas.tsx'
import CharacterHubView from './CharacterHubView.tsx'
import { EvolutionFormPortrait, RankHexBadge } from './EvolutionFormPortrait.tsx'

function Fighter2DSprite({
  fighter,
  pose = 'idle',
  mirrored = false,
}: {
  fighter: BattleFighterCard
  pose?: 'idle' | 'attack' | 'dodge' | 'hit'
  mirrored?: boolean
}) {
  const shiftX = pose === 'attack' ? (mirrored ? -16 : 16) : pose === 'dodge' ? (mirrored ? 10 : -10) : 0
  const opacity = pose === 'hit' ? 0.72 : 1

  return (
    <div
      style={{
        transform: `translateX(${shiftX}px) scaleX(${mirrored ? -1 : 1})`,
        opacity,
        transition: 'transform 180ms ease, opacity 150ms ease',
        display: 'flex',
        justifyContent: 'center',
        padding: '8px 0',
      }}
    >
      <EvolutionFormPortrait formId={fighter.rpgClass} size={104} />
    </div>
  )
}

export type BattleCenterpieceSection = 'hub' | 'tree' | 'detail' | 'character' | 'arena'

export default function BattleView({
  initialSection = 'hub',
}: {
  initialSection?: BattleCenterpieceSection
} = {}) {
  const db = useAetherStore(s => s.db)
  const updateCharacter = useAetherStore(s => s.updateCharacter)
  const recordBattleMatch = useAetherStore(s => s.recordBattleMatch)
  const syncRpgWithGym = useAetherStore(s => s.syncRpgWithGym)

  const gymWorkouts: GymWorkoutSummary[] = useStore(
    (s: { S?: { workouts?: GymWorkoutSummary[] } }) => s.S?.workouts ?? []
  )
  const todayIso = getTodayIso()

  useEffect(() => {
    syncRpgWithGym(gymWorkouts)
  }, [gymWorkouts.length, syncRpgWithGym])

  const [section, setSection] = useState<BattleCenterpieceSection>(initialSection)
  useEffect(() => {
    setSection(initialSection)
  }, [initialSection])

  const streaks = useMemo(() => computeAllStreaks(db, gymWorkouts, todayIso), [db, gymWorkouts, todayIso])
  const lifeScore = useMemo(() => computeLifeScore(db, gymWorkouts, todayIso), [db, gymWorkouts, todayIso])
  const rpg = useMemo(
    () => computeRpgSummary(db, lifeScore.totalScore, streaks.overallDiscipline.current),
    [db, lifeScore.totalScore, streaks.overallDiscipline.current]
  )
  const level = rpg.levelInfo.level
  const rankTier = rpg.levelInfo.rank.tier

  const morph = useMemo(
    () =>
      calibrateCharacterPhysique(
        db.character,
        db.bodyLogs,
        gymWorkouts,
        level,
        streaks.overallDiscipline.current
      ),
    [db.character, db.bodyLogs, gymWorkouts, level, streaks.overallDiscipline.current]
  )
  const gear = useMemo(
    () =>
      computeRpgGearProgression(
        db,
        gymWorkouts,
        streaks.overallDiscipline.current,
        level
      ),
    [db, gymWorkouts, streaks.overallDiscipline.current, level]
  )

  // Controlled preview state for Character Hub & Character Detail (allows previewing ANY locked or unlocked form!)
  const [hubPreviewId, setHubPreviewId] = useState<RpgCharacterClass>(gear.rpgClass)
  const [detailFormId, setDetailFormId] = useState<RpgCharacterClass>(gear.rpgClass)
  const [strikePulse, setStrikePulse] = useState(0)

  useEffect(() => {
    setHubPreviewId(gear.rpgClass)
  }, [gear.rpgClass])

  const hubForm = getEvolutionForm(hubPreviewId)
  const hubFormUnlocked = isEvolutionFormUnlocked(hubForm.id, level)
  const hubStats = useMemo(
    () => computeEvolutionFormStats(hubForm, rpg, gear.totalGearPower),
    [hubForm, rpg, gear.totalGearPower]
  )

  const detailForm = getEvolutionForm(detailFormId)
  const detailIndex = EVOLUTION_FORMS.findIndex(f => f.id === detailForm.id)
  const detailStats = useMemo(
    () => computeEvolutionFormStats(detailForm, rpg, gear.totalGearPower),
    [detailForm, rpg, gear.totalGearPower]
  )
  const detailReqs = useMemo(
    () =>
      evaluateFormUnlockRequirements(
        detailForm,
        db,
        level,
        rankTier,
        gymWorkouts,
        streaks.overallDiscipline.current
      ),
    [detailForm, db, level, rankTier, gymWorkouts, streaks.overallDiscipline.current]
  )

  // 1v1 QR Arena State
  const baseCard = useMemo(
    () => buildPlayerFighterCard(db, gymWorkouts, todayIso),
    [db, gymWorkouts, todayIso]
  )
  const [selectedFighterClass, setSelectedFighterClass] = useState<RpgCharacterClass>(baseCard.rpgClass)
  useEffect(() => {
    if (!isRpgClassUnlocked(selectedFighterClass, baseCard.level)) {
      setSelectedFighterClass(baseCard.rpgClass)
    }
  }, [baseCard.level, baseCard.rpgClass, selectedFighterClass])

  const playerCard = useMemo(
    () => buildPlayerFighterCard(db, gymWorkouts, todayIso, selectedFighterClass),
    [db, gymWorkouts, todayIso, selectedFighterClass]
  )
  const qrPayload = useMemo(() => encodeFighterQrPayload(playerCard), [playerCard])
  const qrCanvasRef = useRef<HTMLCanvasElement | null>(null)

  const [opponent, setOpponent] = useState<BattleFighterCard>(BUILTIN_SPARRING_RIVALS[0]!)
  const [duel, setDuel] = useState<DuelSessionState | null>(null)
  const [qrModalOpen, setQrModalOpen] = useState(false)
  const [pasteCode, setPasteCode] = useState('')
  const [scanMsg, setScanMsg] = useState('')

  useEffect(() => {
    if (!qrModalOpen || !qrCanvasRef.current) return
    void renderQrToCanvas(qrCanvasRef.current, qrPayload, { on: '#000000', off: '#ffffff' })
  }, [qrModalOpen, qrPayload])

  const loadChallengerFromPayload = (raw: string) => {
    const parsed = decodeFighterQrPayload(raw)
    if (!parsed) {
      setScanMsg('Invalid QR Fighter code. Scan an AETHER Fighter QR card.')
      return
    }
    setOpponent(parsed)
    setDuel(createDuelSession(playerCard, parsed))
    setSection('arena')
    setScanMsg(`Challenger locked: ${parsed.name} (${parsed.league} · ${parsed.power} PWR)`)
    setQrModalOpen(false)
  }

  const handleCameraQrScan = async () => {
    try {
      const isWeb = await webScanner()
      if (isWeb) {
        setScanMsg('Upload a screenshot/photo of your friend’s QR card or paste their Fighter Code below.')
        return
      }
      const res = await scanCode()
      if (res?.value) loadChallengerFromPayload(res.value)
    } catch {
      setScanMsg('Camera scanner unavailable — upload a QR image or paste Fighter Code below.')
    }
  }

  const handleImageQrUpload = async (file: File | null) => {
    if (!file) return
    try {
      const res = await importCodeFromImage(file)
      if (res?.value) loadChallengerFromPayload(res.value)
      else setScanMsg('No QR code detected in image.')
    } catch {
      setScanMsg('Could not decode QR image.')
    }
  }

  const handleDuelAction = (actType: DuelAction) => {
    if (!duel) return
    const updated = stepDuelTurn(duel, actType)
    setDuel(updated)
    if (duel.status === 'active' && updated.status !== 'active') {
      recordBattleMatch({
        date: todayIso,
        opponentName: updated.opponent.name,
        opponentRank: updated.opponent.rankTier,
        opponentClass: updated.opponent.rpgClass,
        playerPower: updated.player.power,
        opponentPower: updated.opponent.power,
        outcome: updated.status,
        turns: updated.turn,
      })
    }
  }

  const equipUnlockedForm = (formId: RpgCharacterClass) => {
    if (!isEvolutionFormUnlocked(formId, level)) return
    updateCharacter({
      formId,
      appearance: { ...db.character.appearance, rpgClass: formId },
    })
    setHubPreviewId(formId)
  }

  const openFormDetail = (formId: RpgCharacterClass) => {
    setDetailFormId(formId)
    setSection('detail')
  }

  const stepDetailForm = (delta: -1 | 1) => {
    const nextIdx = (detailIndex + delta + EVOLUTION_FORMS.length) % EVOLUTION_FORMS.length
    setDetailFormId(EVOLUTION_FORMS[nextIdx]!.id)
  }

  const history = db.rpg.battleHistory ?? []
  const rankProgressIdx = EVOLUTION_RANKS.findIndex(r => r.tier === rankTier)
  const rankProgressPct = Math.round(((Math.max(0, rankProgressIdx) + 1) / EVOLUTION_RANKS.length) * 100)

  return (
    <div className="ae-page">
      <AetherPageHeader
        eyebrow="CHARACTER EVOLUTION (LV.1–100 · E → EX) & 1V1 ARENA"
        title="Battle & Evolution Center"
        subtitle={`${db.character.displayName || db.profile.name} · ${gear.classMeta.name} (${rankTier}-Rank Lv.${level}) · PWR ${rpg.levelInfo.powerScore + gear.totalGearPower}`}
        actions={
          <button
            type="button"
            className="ae-btn ae-btn-primary ae-btn-sm"
            onClick={() => setQrModalOpen(true)}
          >
            <AetherIcon name="qr" size={15} />
            <span>QR Challenge</span>
          </button>
        }
      />

      {/* DARK COSMIC CENTERPIECE NAVIGATION */}
      <div className="ae-tabs" style={{ marginBottom: 14 }}>
        <button
          type="button"
          className={`ae-tab ${section === 'hub' ? 'active' : ''}`}
          onClick={() => setSection('hub')}
        >
          Character Hub
        </button>
        <button
          type="button"
          className={`ae-tab ${section === 'tree' ? 'active' : ''}`}
          onClick={() => setSection('tree')}
        >
          Evolution Tree (17)
        </button>
        <button
          type="button"
          className={`ae-tab ${section === 'detail' ? 'active' : ''}`}
          onClick={() => setSection('detail')}
        >
          Form Detail
        </button>
        <button
          type="button"
          className={`ae-tab ${section === 'character' ? 'active' : ''}`}
          onClick={() => setSection('character')}
        >
          Armory &amp; Stats
        </button>
        <button
          type="button"
          className={`ae-tab ${section === 'arena' ? 'active' : ''}`}
          onClick={() => setSection('arena')}
        >
          1v1 Tactical Arena
        </button>
      </div>

      {/* =====================================================================
          SCREEN 2 — CHARACTER HUB (CENTERPIECE 3D STAGE + 17 FORM CARDS + CTA)
          ===================================================================== */}
      {section === 'hub' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div
            style={{
              padding: 16,
              borderRadius: 'var(--ae-radius-lg)',
              background: 'linear-gradient(180deg, #080b16 0%, #0d1022 55%, #060811 100%)',
              border: '1px solid rgba(168, 85, 247, 0.36)',
              boxShadow: '0 18px 46px rgba(0, 0, 0, 0.52), inset 0 1px 0 rgba(255, 255, 255, 0.06)',
              color: '#f8fafc',
            }}
          >
            {/* Large Centered 3D Character Stage (Zero floating, Rank-lit Pedestal) */}
            <Avatar3DCanvas
              appearance={db.character.appearance}
              morph={morph}
              level={level}
              rankTier={rankTier}
              gear={gear}
              height={400}
              hideClassPills
              previewFormId={hubPreviewId}
              celebrateTrigger={strikePulse}
              onOpenFullscreen={() => openFormDetail(hubPreviewId)}
            />

            {/* Active / Previewed Form Action Strip */}
            <div
              style={{
                marginTop: 12,
                padding: '10px 14px',
                borderRadius: 12,
                background: 'rgba(13, 18, 34, 0.9)',
                border: `1px solid ${hubFormUnlocked ? 'rgba(168, 85, 247, 0.38)' : 'rgba(251, 191, 36, 0.38)'}`,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: 10,
                flexWrap: 'wrap',
              }}
            >
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                  <strong style={{ fontSize: '1.02rem', color: '#ffffff' }}>{hubForm.name}</strong>
                  <span
                    className="ae-mono"
                    style={{
                      fontSize: '0.68rem',
                      padding: '2px 8px',
                      borderRadius: 999,
                      background: 'rgba(168, 85, 247, 0.22)',
                      border: '1px solid rgba(168, 85, 247, 0.48)',
                      color: '#e9d5ff',
                    }}
                  >
                    {hubForm.requiredRank}-Rank · Lv.{hubForm.minLevel}
                  </span>
                  <span className="ae-mono" style={{ fontSize: '0.74rem', color: '#c4b5fd', fontWeight: 700 }}>
                    PWR {hubStats.power}
                  </span>
                </div>
                <div style={{ fontSize: '0.75rem', color: '#94a3b8', marginTop: 3 }}>
                  {hubForm.title}
                </div>
              </div>

              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="ae-btn ae-btn-sm"
                  onClick={() => setStrikePulse(p => p + 1)}
                >
                  Strike Pose
                </button>
                <button
                  type="button"
                  className="ae-btn ae-btn-sm"
                  onClick={() => openFormDetail(hubForm.id)}
                >
                  Inspect Detail
                </button>
                {hubFormUnlocked ? (
                  gear.rpgClass === hubForm.id ? (
                    <span className="ae-badge ae-badge-green">✓ Equipped</span>
                  ) : (
                    <button
                      type="button"
                      className="ae-btn ae-btn-primary ae-btn-sm"
                      onClick={() => equipUnlockedForm(hubForm.id)}
                    >
                      Equip Form
                    </button>
                  )
                ) : (
                  <button
                    type="button"
                    className="ae-btn ae-btn-sm"
                    onClick={() => setHubPreviewId(gear.rpgClass)}
                  >
                    Locked (Lv.{hubForm.minLevel}) · Reset
                  </button>
                )}
              </div>
            </div>

            {/* 17-FORM CHARACTER EVOLUTION SELECTION STRIP (Blueprint Screen 2) */}
            <div style={{ marginTop: 14 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 8,
                }}
              >
                <span className="ae-mono" style={{ fontSize: '0.7rem', color: '#c4b5fd', fontWeight: 700 }}>
                  EARNED HUNTER EVOLUTIONS · 17 FORMS (TAP ANY FORM TO PREVIEW IN 3D)
                </span>
                <span className="ae-mono" style={{ fontSize: '0.68rem', color: '#94a3b8' }}>
                  {EVOLUTION_FORMS.filter(f => level >= f.minLevel).length} / 17 Unlocked
                </span>
              </div>

              <div
                style={{
                  display: 'flex',
                  gap: 10,
                  overflowX: 'auto',
                  paddingBottom: 6,
                }}
              >
                {EVOLUTION_FORMS.map(form => {
                  const unlocked = isEvolutionFormUnlocked(form.id, level)
                  const equipped = gear.rpgClass === form.id
                  const selected = hubPreviewId === form.id
                  return (
                    <button
                      key={form.id}
                      type="button"
                      data-testid={`hub-form-card-${form.id}`}
                      onClick={() => {
                        setHubPreviewId(form.id)
                        if (unlocked) {
                          equipUnlockedForm(form.id)
                        }
                      }}
                      style={{
                        minWidth: 96,
                        padding: '10px 8px',
                        borderRadius: 14,
                        background: selected
                          ? 'linear-gradient(180deg, rgba(124, 58, 237, 0.34) 0%, rgba(15, 20, 38, 0.96) 100%)'
                          : 'rgba(11, 15, 29, 0.92)',
                        border: selected
                          ? '1.5px solid #a855f7'
                          : equipped
                            ? '1px solid rgba(52, 211, 153, 0.55)'
                            : '1px solid rgba(148, 163, 184, 0.2)',
                        boxShadow: selected ? '0 0 18px rgba(168, 85, 247, 0.36)' : undefined,
                        color: '#f8fafc',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        alignItems: 'center',
                        gap: 6,
                        flexShrink: 0,
                      }}
                    >
                      <EvolutionFormPortrait formId={form.id} size={58} locked={!unlocked} />
                      <div
                        style={{
                          fontSize: '0.76rem',
                          fontWeight: 700,
                          whiteSpace: 'nowrap',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          maxWidth: 84,
                        }}
                      >
                        {form.shortName}
                      </div>
                      <div className="ae-mono" style={{ fontSize: '0.65rem', color: unlocked ? '#c4b5fd' : '#64748b' }}>
                        {unlocked ? (equipped ? '✓ Active' : `Lv.${form.minLevel}`) : `🔒 Lv.${form.minLevel}`}
                      </div>
                    </button>
                  )
                })}
              </div>
            </div>

            {/* FULL-WIDTH NEON PURPLE EVOLUTION TREE CTA (Blueprint Screen 2) */}
            <button
              type="button"
              data-testid="open-evolution-tree-btn"
              onClick={() => setSection('tree')}
              style={{
                marginTop: 12,
                width: '100%',
                padding: '13px 18px',
                borderRadius: 13,
                border: '1px solid rgba(216, 180, 254, 0.55)',
                background: 'linear-gradient(90deg, #6d28d9 0%, #9333ea 50%, #7c3aed 100%)',
                boxShadow: '0 8px 24px rgba(147, 51, 234, 0.42)',
                color: '#ffffff',
                fontSize: '0.92rem',
                fontWeight: 750,
                letterSpacing: '0.01em',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
              }}
            >
              <span>Evolution Tree →</span>
            </button>
          </div>

          {/* RANK & LEVEL SYSTEM OVERVIEW PANEL (Blueprint Bottom-Left Box) */}
          <div
            style={{
              padding: 16,
              borderRadius: 'var(--ae-radius-lg)',
              background: '#090c17',
              border: '1px solid rgba(148, 163, 184, 0.22)',
              color: '#f8fafc',
            }}
          >
            <div style={{ fontSize: '0.88rem', fontWeight: 750, marginBottom: 12 }}>
              Rank &amp; Level System (E → EX · Lv.1–100)
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(9, minmax(52px, 1fr))',
                gap: 6,
                overflowX: 'auto',
                paddingBottom: 6,
              }}
            >
              {EVOLUTION_RANKS.map(r => {
                const reached = level >= r.minLevel
                const current = r.tier === rankTier
                return (
                  <div
                    key={r.tier}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 4,
                      opacity: reached ? 1 : 0.48,
                    }}
                  >
                    <RankHexBadge tier={r.tier} size={36} active={current} />
                    <span className="ae-mono" style={{ fontSize: '0.62rem', color: current ? '#e9d5ff' : '#94a3b8' }}>
                      {r.rangeLabel}
                    </span>
                  </div>
                )
              })}
            </div>

            <div className="ae-grid-2" style={{ marginTop: 12 }}>
              <div>
                <div className="ae-mono" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: '#cbd5e1', marginBottom: 5 }}>
                  <span>Level: {level} / 100 (XP based)</span>
                  <span>{rpg.levelInfo.totalNetXp} Total XP</span>
                </div>
                <div style={{ height: 7, borderRadius: 999, background: '#13192b', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${Math.max(3, level)}%`,
                      height: '100%',
                      background: 'linear-gradient(90deg, #6366f1, #a855f7, #ec4899)',
                    }}
                  />
                </div>
              </div>
              <div>
                <div className="ae-mono" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.7rem', color: '#cbd5e1', marginBottom: 5 }}>
                  <span>Rank: {rankTier} → EX (Milestone based)</span>
                  <span>{rankProgressPct}%</span>
                </div>
                <div style={{ height: 7, borderRadius: 999, background: '#13192b', overflow: 'hidden' }}>
                  <div
                    style={{
                      width: `${rankProgressPct}%`,
                      height: '100%',
                      background: 'linear-gradient(90deg, #38bdf8, #a855f7, #fbbf24)',
                    }}
                  />
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          SCREEN 3 — EVOLUTION TREE (17 MILESTONES + E→EX RANK SPINE)
          ===================================================================== */}
      {section === 'tree' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div
            style={{
              padding: 16,
              borderRadius: 'var(--ae-radius-lg)',
              background: 'linear-gradient(180deg, #070a14 0%, #0d1122 100%)',
              border: '1px solid rgba(168, 85, 247, 0.36)',
              color: '#f8fafc',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 14, flexWrap: 'wrap' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <button type="button" className="ae-btn ae-btn-sm" onClick={() => setSection('hub')}>
                  ← Hub
                </button>
                <div>
                  <h2 style={{ margin: 0, fontSize: '1.12rem', fontWeight: 750 }}>
                    Evolution Tree · From Human to AETHER Ascendant
                  </h2>
                  <div style={{ fontSize: '0.75rem', color: '#94a3b8' }}>
                    Tap any milestone to inspect its 3D model, combat stats, rewards, and unlock requirements.
                  </div>
                </div>
              </div>
              <span className="ae-badge ae-badge-acc">
                Lv.{level} · {rankTier}-Rank
              </span>
            </div>

            {/* Horizontal 17-Milestone Rail (Blueprint Image 1 Bottom-Center) */}
            <div
              style={{
                padding: '12px 14px',
                borderRadius: 12,
                background: 'rgba(11, 15, 29, 0.9)',
                border: '1px solid rgba(148, 163, 184, 0.18)',
                marginBottom: 16,
                overflowX: 'auto',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 6, minWidth: 680 }}>
                {EVOLUTION_FORMS.map((f, idx) => {
                  const reached = level >= f.minLevel
                  const rankMeta = EVOLUTION_RANKS.find(r => r.tier === f.requiredRank)!
                  return (
                    <div key={f.id} style={{ display: 'flex', alignItems: 'center', flex: 1 }}>
                      <button
                        type="button"
                        onClick={() => openFormDetail(f.id)}
                        title={`Lv.${f.minLevel} ${f.name} (${f.requiredRank}-Rank)`}
                        style={{
                          background: 'transparent',
                          border: 'none',
                          padding: 0,
                          cursor: 'pointer',
                          display: 'flex',
                          flexDirection: 'column',
                          alignItems: 'center',
                          gap: 4,
                        }}
                      >
                        <span className="ae-mono" style={{ fontSize: '0.62rem', color: reached ? '#f8fafc' : '#64748b' }}>
                          {f.minLevel}
                        </span>
                        <span
                          style={{
                            width: 12,
                            height: 12,
                            borderRadius: '50%',
                            background: reached ? rankMeta.color : '#1e293b',
                            border: `2px solid ${rankMeta.color}`,
                            boxShadow: reached ? `0 0 8px ${rankMeta.color}` : undefined,
                          }}
                        />
                        <span className="ae-mono" style={{ fontSize: '0.58rem', color: rankMeta.color, fontWeight: 700 }}>
                          {f.requiredRank}
                        </span>
                      </button>
                      {idx < EVOLUTION_FORMS.length - 1 && (
                        <div
                          style={{
                            flex: 1,
                            height: 2,
                            minWidth: 12,
                            background: level >= EVOLUTION_FORMS[idx + 1]!.minLevel ? rankMeta.color : 'rgba(148, 163, 184, 0.22)',
                          }}
                        />
                      )}
                    </div>
                  )
                })}
              </div>
            </div>

            {/* Vertical Scrollable 17-Form Evolution Spine (Blueprint Screen 3) */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              {EVOLUTION_FORMS.map((form, idx) => {
                const unlocked = isEvolutionFormUnlocked(form.id, level)
                const isEquipped = gear.rpgClass === form.id
                const isNextTarget = !unlocked && (idx === 0 || isEvolutionFormUnlocked(EVOLUTION_FORMS[idx - 1]!.id, level))
                const rankMeta = EVOLUTION_RANKS.find(r => r.tier === form.requiredRank)!

                return (
                  <div
                    key={form.id}
                    style={{
                      display: 'grid',
                      gridTemplateColumns: '46px minmax(0, 1fr)',
                      gap: 12,
                      alignItems: 'stretch',
                    }}
                  >
                    {/* Left Rank Spine Node */}
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                      <RankHexBadge tier={form.requiredRank} size={38} active={unlocked || isNextTarget} />
                      {idx < EVOLUTION_FORMS.length - 1 && (
                        <div
                          style={{
                            flex: 1,
                            width: 2,
                            marginTop: 4,
                            background: unlocked
                              ? `linear-gradient(180deg, ${rankMeta.color}, rgba(168, 85, 247, 0.45))`
                              : 'rgba(148, 163, 184, 0.18)',
                          }}
                        />
                      )}
                    </div>

                    {/* Right Milestone Card */}
                    <button
                      type="button"
                      data-testid={`evo-tree-node-${form.id}`}
                      onClick={() => openFormDetail(form.id)}
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        padding: '11px 14px',
                        borderRadius: 14,
                        background: isEquipped
                          ? 'linear-gradient(90deg, rgba(124, 58, 237, 0.28) 0%, rgba(13, 18, 34, 0.96) 100%)'
                          : isNextTarget
                            ? 'rgba(30, 27, 75, 0.55)'
                            : 'rgba(11, 15, 28, 0.9)',
                        border: isEquipped
                          ? '1.5px solid #a855f7'
                          : unlocked
                            ? `1px solid ${rankMeta.glowRgba}`
                            : isNextTarget
                              ? '1px dashed rgba(168, 85, 247, 0.55)'
                              : '1px solid rgba(148, 163, 184, 0.16)',
                        boxShadow: isEquipped ? '0 0 20px rgba(168, 85, 247, 0.28)' : undefined,
                        color: '#f8fafc',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 12,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: 12, minWidth: 0 }}>
                        <EvolutionFormPortrait formId={form.id} size={48} locked={!unlocked} />
                        <div style={{ minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                            <span className="ae-mono" style={{ fontSize: '0.74rem', color: rankMeta.color, fontWeight: 800 }}>
                              Lv.{form.minLevel}
                            </span>
                            <strong style={{ fontSize: '0.96rem', color: '#ffffff' }}>{form.name}</strong>
                            <span
                              className="ae-mono"
                              style={{
                                fontSize: '0.64rem',
                                padding: '1px 7px',
                                borderRadius: 999,
                                border: `1px solid ${rankMeta.color}`,
                                color: rankMeta.color,
                              }}
                            >
                              {form.requiredRank}-Rank
                            </span>
                          </div>
                          <div style={{ fontSize: '0.73rem', color: '#94a3b8', marginTop: 3 }}>
                            {form.rewards.armorSet} · {form.rewards.weapon}
                          </div>
                          <div className="ae-mono" style={{ fontSize: '0.68rem', color: unlocked ? '#34d399' : '#a78bfa', marginTop: 3 }}>
                            {isEquipped
                              ? '✓ Equipped Active Form'
                              : unlocked
                                ? `✓ Unlocked · ${form.baseBattlePower} Base PWR`
                                : isNextTarget
                                  ? `Next Awakening · ${Math.max(0, xpForLevelStart(form.minLevel) - rpg.levelInfo.totalNetXp)} XP remaining`
                                  : `Unlocks at Lv.${form.minLevel} · ${form.baseBattlePower} Base PWR`}
                          </div>
                        </div>
                      </div>

                      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
                        {unlocked ? (
                          <span className="ae-mono" style={{ fontSize: '0.72rem', color: '#34d399', fontWeight: 700 }}>
                            ✓
                          </span>
                        ) : (
                          <AetherIcon name="lock" size={16} style={{ color: '#64748b' }} />
                        )}
                        <AetherIcon name="chevronRight" size={16} style={{ color: '#94a3b8' }} />
                      </div>
                    </button>
                  </div>
                )
              })}
            </div>

            {/* Rewards Per Evolution Legend (Blueprint Image 1 Bottom-Right) */}
            <div
              style={{
                marginTop: 18,
                padding: 14,
                borderRadius: 12,
                background: 'rgba(10, 14, 26, 0.92)',
                border: '1px solid rgba(148, 163, 184, 0.2)',
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(135px, 1fr))',
                gap: 10,
              }}
            >
              {[
                ['Armor Set', 'Visual 3D Tier + DEF/HP'],
                ['Signature Weapon', 'New / Upgraded 3D Blade'],
                ['Rank Aura', 'Volumetric E → EX Corona'],
                ['Hunter Title', 'Sovereign Rank Identity'],
                ['Passive Perk', 'Domain Scaling Bonus'],
              ].map(([title, desc]) => (
                <div key={title} style={{ padding: '6px 8px', borderRadius: 9, background: 'rgba(17, 24, 39, 0.7)' }}>
                  <div style={{ fontSize: '0.76rem', fontWeight: 700, color: '#e9d5ff' }}>{title}</div>
                  <div style={{ fontSize: '0.68rem', color: '#94a3b8', marginTop: 2 }}>{desc}</div>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          SCREEN 4 — CHARACTER DETAIL / FULL-STAGE PREVIEW (PREV / NEXT + STATS)
          ===================================================================== */}
      {section === 'detail' && (
        <div
          data-testid="evolution-detail-screen"
          style={{
            padding: 18,
            borderRadius: 'var(--ae-radius-lg)',
            background: 'linear-gradient(180deg, #070913 0%, #0e1124 54%, #060811 100%)',
            border: '1px solid rgba(168, 85, 247, 0.42)',
            boxShadow: '0 20px 50px rgba(0, 0, 0, 0.58)',
            color: '#f8fafc',
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
          }}
        >
          {/* Header with Back, Form Name, Rank & Level Pills */}
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
            <button type="button" className="ae-btn ae-btn-sm" onClick={() => setSection('tree')}>
              ← Evolution Tree
            </button>
            <div style={{ textAlign: 'center', flex: 1 }}>
              <h2 style={{ margin: 0, fontSize: '1.32rem', fontWeight: 800, letterSpacing: '-0.02em' }}>
                {detailForm.name}
              </h2>
              <div style={{ display: 'inline-flex', gap: 8, marginTop: 6 }}>
                <span
                  className="ae-mono"
                  style={{
                    fontSize: '0.72rem',
                    padding: '3px 11px',
                    borderRadius: 999,
                    background: 'rgba(168, 85, 247, 0.24)',
                    border: '1px solid rgba(168, 85, 247, 0.55)',
                    color: '#f3e8ff',
                    fontWeight: 700,
                  }}
                >
                  {detailForm.requiredRank}-Rank
                </span>
                <span
                  className="ae-mono"
                  style={{
                    fontSize: '0.72rem',
                    padding: '3px 11px',
                    borderRadius: 999,
                    background: 'rgba(15, 23, 42, 0.9)',
                    border: '1px solid rgba(148, 163, 184, 0.3)',
                    color: '#e2e8f0',
                    fontWeight: 700,
                  }}
                >
                  Lv.{detailForm.minLevel}
                </span>
              </div>
            </div>
            <span className="ae-mono" style={{ fontSize: '0.72rem', color: '#94a3b8' }}>
              Form {detailForm.stage} / 17
            </span>
          </div>

          {/* Full-Stage 3D Character Preview with Left/Right Previous/Next Evolution Arrows */}
          <div style={{ position: 'relative' }}>
            <Avatar3DCanvas
              appearance={db.character.appearance}
              morph={morph}
              level={level}
              rankTier={rankTier}
              gear={gear}
              height={415}
              hideClassPills
              previewFormId={detailForm.id}
            />
            <button
              type="button"
              data-testid="evo-detail-prev"
              aria-label="Previous evolution form"
              onClick={() => stepDetailForm(-1)}
              style={{
                position: 'absolute',
                left: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                width: 40,
                height: 40,
                borderRadius: '50%',
                border: '1px solid rgba(196, 181, 253, 0.35)',
                background: 'rgba(8, 11, 22, 0.85)',
                color: '#ffffff',
                fontSize: '1.25rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              ‹
            </button>
            <button
              type="button"
              data-testid="evo-detail-next"
              aria-label="Next evolution form"
              onClick={() => stepDetailForm(1)}
              style={{
                position: 'absolute',
                right: 12,
                top: '50%',
                transform: 'translateY(-50%)',
                width: 40,
                height: 40,
                borderRadius: '50%',
                border: '1px solid rgba(196, 181, 253, 0.35)',
                background: 'rgba(8, 11, 22, 0.85)',
                color: '#ffffff',
                fontSize: '1.25rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              ›
            </button>
          </div>

          {/* PWR + HP / ATK / DEF / AGI Combat Stat Card (Blueprint Screen 4) */}
          <div
            style={{
              padding: 16,
              borderRadius: 14,
              background: 'rgba(11, 15, 29, 0.94)',
              border: '1px solid rgba(148, 163, 184, 0.22)',
            }}
          >
            <div style={{ textAlign: 'center', marginBottom: 12 }}>
              <span className="ae-mono" style={{ fontSize: '0.8rem', color: '#94a3b8', marginRight: 8 }}>
                PWR
              </span>
              <strong className="ae-num" style={{ fontSize: '1.55rem', color: '#fbbf24' }}>
                {detailStats.power} ↑
              </strong>
            </div>

            <div className="ae-grid-4">
              {[
                { label: 'HP', val: `+${detailStats.hpBonus}`, color: '#34d399' },
                { label: 'ATK', val: `+${detailStats.atkBonus}`, color: '#c084fc' },
                { label: 'DEF', val: `+${detailStats.defBonus}`, color: '#38bdf8' },
                { label: 'AGI', val: `+${detailStats.agiBonus}`, color: '#fbbf24' },
              ].map(st => (
                <div
                  key={st.label}
                  style={{
                    padding: '10px 12px',
                    borderRadius: 11,
                    background: 'rgba(17, 24, 39, 0.78)',
                    border: '1px solid rgba(148, 163, 184, 0.14)',
                    textAlign: 'center',
                  }}
                >
                  <div className="ae-mono" style={{ fontSize: '0.7rem', color: '#94a3b8' }}>
                    {st.label}
                  </div>
                  <div className="ae-mono" style={{ fontSize: '1.02rem', fontWeight: 800, color: st.color, marginTop: 3 }}>
                    {st.val}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* Unlock Requirements & Milestone Rewards Grid */}
          <div className="ae-grid-2">
            <div
              style={{
                padding: 15,
                borderRadius: 14,
                background: 'rgba(11, 15, 29, 0.94)',
                border: `1px solid ${detailReqs.unlocked ? 'rgba(52, 211, 153, 0.36)' : 'rgba(168, 85, 247, 0.34)'}`,
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: 12,
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 10 }}>
                  <strong style={{ fontSize: '0.94rem' }}>Unlock Requirement</strong>
                  <AetherIcon
                    name={detailReqs.unlocked ? 'unlock' : 'lock'}
                    size={17}
                    style={{ color: detailReqs.unlocked ? '#34d399' : '#94a3b8' }}
                  />
                </div>
                <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                  {detailReqs.checks.map(chk => (
                    <div
                      key={chk.label}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        fontSize: '0.8rem',
                      }}
                    >
                      <span style={{ color: chk.done ? '#e2e8f0' : '#94a3b8' }}>
                        <strong style={{ color: chk.done ? '#34d399' : '#64748b', marginRight: 8 }}>
                          {chk.done ? '✓' : '○'}
                        </strong>
                        {chk.label}
                      </span>
                      <span className="ae-mono" style={{ fontSize: '0.68rem', color: '#94a3b8' }}>
                        {chk.detail}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {detailReqs.unlocked ? (
                gear.rpgClass === detailForm.id ? (
                  <div className="ae-badge ae-badge-green" style={{ justifyContent: 'center', padding: '9px 12px' }}>
                    ✓ Currently Equipped Form
                  </div>
                ) : (
                  <button
                    type="button"
                    className="ae-btn ae-btn-primary"
                    onClick={() => equipUnlockedForm(detailForm.id)}
                  >
                    Equip {detailForm.name}
                  </button>
                )
              ) : (
                <div
                  className="ae-mono"
                  style={{
                    padding: '9px 12px',
                    borderRadius: 10,
                    background: 'rgba(30, 27, 75, 0.5)',
                    border: '1px solid rgba(168, 85, 247, 0.3)',
                    fontSize: '0.72rem',
                    color: '#c4b5fd',
                    textAlign: 'center',
                  }}
                >
                  Locked Preview · Earn {Math.max(0, xpForLevelStart(detailForm.minLevel) - rpg.levelInfo.totalNetXp)} more XP to unlock at Lv.{detailForm.minLevel}
                </div>
              )}
            </div>

            <div
              style={{
                padding: 15,
                borderRadius: 14,
                background: 'rgba(11, 15, 29, 0.94)',
                border: '1px solid rgba(148, 163, 184, 0.2)',
                display: 'flex',
                flexDirection: 'column',
                gap: 7,
              }}
            >
              <strong style={{ fontSize: '0.94rem', marginBottom: 3 }}>Evolution Milestone Rewards</strong>
              <div style={{ fontSize: '0.78rem', color: '#cbd5e1' }}>
                <strong style={{ color: '#c4b5fd' }}>Armor Set:</strong> {detailForm.rewards.armorSet}
              </div>
              <div style={{ fontSize: '0.78rem', color: '#cbd5e1' }}>
                <strong style={{ color: '#c4b5fd' }}>Weapon:</strong> {detailForm.rewards.weapon}
              </div>
              <div style={{ fontSize: '0.78rem', color: '#cbd5e1' }}>
                <strong style={{ color: '#c4b5fd' }}>Rank Aura:</strong> {detailForm.rewards.auraName}
              </div>
              <div style={{ fontSize: '0.78rem', color: '#cbd5e1' }}>
                <strong style={{ color: '#c4b5fd' }}>Title:</strong> {detailForm.rewards.hunterTitle}
              </div>
              <div style={{ fontSize: '0.78rem', color: '#34d399' }}>
                <strong>Passive Perk:</strong> {detailForm.rewards.passivePerk}
              </div>
              <p style={{ margin: '4px 0 0', fontSize: '0.74rem', color: '#94a3b8', lineHeight: 1.45 }}>
                {detailForm.description}
              </p>
            </div>
          </div>
        </div>
      )}

      {/* =====================================================================
          TAB 4 — FULL ARMORY FORGE, 6 ATTRIBUTES, SKILLS, PERKS & PHYSIQUE
          ===================================================================== */}
      {section === 'character' && <CharacterHubView embedded />}

      {/* =====================================================================
          TAB 5 — OFFLINE QR 1V1 TACTICAL DUEL ARENA
          ===================================================================== */}
      {section === 'arena' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          {scanMsg && (
            <div className="ae-card-soft" style={{ fontSize: '0.78rem', color: 'var(--ae-acc-ink)' }}>
              {scanMsg}
            </div>
          )}

          <div className="ae-card">
            <div className="ae-card-head">
              <div>
                <h2 className="ae-card-title">Your Unlocked Fighter Forms</h2>
                <span className="ae-card-sub">
                  Level 1 starts at 100 Base Power as a Normal Human; higher evolutions scale all the way to Level 100 AETHER Ascendant.
                </span>
              </div>
              <span className="ae-badge ae-badge-acc">{playerCard.power} PWR</span>
            </div>

            <div style={{ display: 'flex', gap: 8, overflowX: 'auto', paddingBottom: 4 }}>
              {RPG_CHARACTER_CLASSES.map(cls => {
                const unlocked = isRpgClassUnlocked(cls.id, playerCard.level)
                const active = playerCard.rpgClass === cls.id
                return (
                  <button
                    key={cls.id}
                    type="button"
                    disabled={!unlocked}
                    onClick={() => {
                      if (!unlocked) return
                      setSelectedFighterClass(cls.id)
                      equipUnlockedForm(cls.id)
                    }}
                    className="ae-card-soft"
                    style={{
                      minWidth: 150,
                      textAlign: 'left',
                      cursor: unlocked ? 'pointer' : 'not-allowed',
                      opacity: unlocked ? 1 : 0.48,
                      border: active ? '1px solid var(--ae-acc)' : undefined,
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 6 }}>
                      <strong style={{ fontSize: '0.8rem' }}>{cls.name}</strong>
                      <span className="ae-mono" style={{ fontSize: '0.66rem' }}>
                        {unlocked ? '✓' : `Lv.${cls.minLevel}`}
                      </span>
                    </div>
                    <div className="ae-mono" style={{ fontSize: '0.68rem', color: 'var(--ae-acc-ink)', marginTop: 4 }}>
                      {cls.requiredRank}-Rank · {cls.baseBattlePower} PWR
                    </div>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="ae-card">
            <div className="ae-card-head">
              <div>
                <h2 className="ae-card-title">1v1 Tactical Arena</h2>
                <span className="ae-card-sub">
                  Scan a friend&apos;s QR card or pick a sparring rival to test Strike, Aura Slash, Dodge &amp; Counter, Guard, or Escape.
                </span>
              </div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                <button type="button" className="ae-btn ae-btn-sm" onClick={() => setQrModalOpen(true)}>
                  <AetherIcon name="qr" size={14} />
                  <span>My QR / Scan</span>
                </button>
                <button
                  type="button"
                  className="ae-btn ae-btn-primary ae-btn-sm"
                  onClick={() => setDuel(createDuelSession(playerCard, opponent))}
                >
                  {duel && duel.status === 'active' ? 'Restart Duel' : 'Start 1v1 Duel'}
                </button>
              </div>
            </div>

            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 12 }}>
              {BUILTIN_SPARRING_RIVALS.map(riv => (
                <button
                  key={riv.name}
                  type="button"
                  className={`ae-tab ${opponent.name === riv.name ? 'active' : ''}`}
                  style={{ fontSize: '0.72rem' }}
                  onClick={() => {
                    setOpponent(riv)
                    setDuel(createDuelSession(playerCard, riv))
                  }}
                >
                  {riv.name} ({riv.rankTier}-Rank · {riv.power} PWR)
                </button>
              ))}
            </div>

            <div
              className="ae-grid-2"
              style={{
                background: 'radial-gradient(120% 90% at 50% 20%, #17142e 0%, #0b0e1a 70%, #060810 100%)',
                borderRadius: 'var(--ae-radius-lg)',
                padding: 16,
                color: '#f8fafc',
                border: '1px solid rgba(168, 85, 247, 0.32)',
                alignItems: 'center',
              }}
            >
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', fontWeight: 700 }}>
                  <span>{playerCard.name} (You)</span>
                  <span className="ae-mono" style={{ color: '#c4b5fd' }}>{playerCard.power} PWR</span>
                </div>
                <div className="ae-mono" style={{ fontSize: '0.69rem', color: '#94a3b8', marginBottom: 6 }}>
                  {playerCard.rankTier}-Rank · Lv.{playerCard.level} · HP {duel ? duel.playerHp : playerCard.maxHp}/{playerCard.maxHp}
                </div>
                <div className="ae-progress-track" style={{ height: 7, marginBottom: 5 }}>
                  <div
                    className="ae-progress-fill"
                    style={{
                      width: `${Math.round(((duel ? duel.playerHp : playerCard.maxHp) / playerCard.maxHp) * 100)}%`,
                      background: '#34d399',
                    }}
                  />
                </div>
                <Fighter2DSprite fighter={playerCard} pose={duel?.playerPose ?? 'idle'} />
              </div>

              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.8rem', fontWeight: 700 }}>
                  <span>{opponent.name}</span>
                  <span className="ae-mono" style={{ color: '#f43f5e' }}>{opponent.power} PWR</span>
                </div>
                <div className="ae-mono" style={{ fontSize: '0.69rem', color: '#94a3b8', marginBottom: 6 }}>
                  {opponent.rankTier}-Rank · Lv.{opponent.level} · HP {duel ? duel.opponentHp : opponent.maxHp}/{opponent.maxHp}
                </div>
                <div className="ae-progress-track" style={{ height: 7, marginBottom: 5 }}>
                  <div
                    className="ae-progress-fill"
                    style={{
                      width: `${Math.round(((duel ? duel.opponentHp : opponent.maxHp) / opponent.maxHp) * 100)}%`,
                      background: '#f43f5e',
                    }}
                  />
                </div>
                <Fighter2DSprite fighter={opponent} pose={duel?.opponentPose ?? 'idle'} mirrored />
              </div>
            </div>

            {duel ? (
              <div style={{ marginTop: 12, display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 8 }}>
                  <span className="ae-mono" style={{ fontSize: '0.75rem' }}>
                    Turn {duel.turn} · Stamina {duel.playerStamina}/100 · Status:{' '}
                    <strong style={{ textTransform: 'uppercase' }}>{duel.status}</strong>
                  </span>
                  {duel.status === 'active' && (
                    <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button type="button" className="ae-btn ae-btn-primary ae-btn-sm" onClick={() => handleDuelAction('strike')}>
                        Strike
                      </button>
                      <button
                        type="button"
                        className="ae-btn ae-btn-sm"
                        disabled={duel.playerStamina < 35}
                        onClick={() => handleDuelAction('power_slash')}
                      >
                        Aura Slash (35 STA)
                      </button>
                      <button
                        type="button"
                        className="ae-btn ae-btn-sm"
                        disabled={duel.playerStamina < 20}
                        onClick={() => handleDuelAction('dodge')}
                      >
                        Dodge &amp; Counter (20 STA)
                      </button>
                      <button type="button" className="ae-btn ae-btn-sm" onClick={() => handleDuelAction('guard')}>
                        Guard (+STA)
                      </button>
                      <button type="button" className="ae-btn ae-btn-ghost ae-btn-sm" onClick={() => handleDuelAction('escape')}>
                        Escape
                      </button>
                    </div>
                  )}
                </div>

                <div className="ae-card-soft" style={{ maxHeight: 130, overflowY: 'auto', fontSize: '0.76rem' }}>
                  {duel.logs.map((line, idx) => (
                    <div key={idx} style={{ padding: '3px 0', opacity: idx === 0 ? 1 : 0.76 }}>
                      {line}
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div style={{ marginTop: 12, fontSize: '0.8rem', color: 'var(--ae-ink-2)' }}>
                Tap <strong>Start 1v1 Duel</strong> or scan a friend&apos;s <strong>QR Challenge Card</strong> to begin turn-based combat.
              </div>
            )}
          </div>

          {history.length > 0 && (
            <div className="ae-card">
              <h3 className="ae-card-title" style={{ marginBottom: 8 }}>Recent 1v1 Match Log</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {history.slice(0, 6).map(m => (
                  <div key={m.id} className="ae-card-soft" style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.78rem' }}>
                    <span>
                      vs <strong>{m.opponentName}</strong> ({m.opponentPower} PWR) · {m.turns} turns
                    </span>
                    <span className="ae-mono" style={{ textTransform: 'uppercase', fontWeight: 700 }}>
                      {m.outcome}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* OFFLINE QR FIGHTER CARD & SCANNER MODAL */}
      <AetherModal open={qrModalOpen} title="1v1 QR Fighter Card & Scanner" onClose={() => setQrModalOpen(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="ae-card-soft" style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, padding: 14 }}>
            <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>
              {playerCard.name} · {playerCard.rankTier}-Rank ({playerCard.power} PWR)
            </div>
            <canvas
              ref={qrCanvasRef}
              style={{
                width: 184,
                height: 184,
                imageRendering: 'pixelated',
                background: '#ffffff',
                padding: 8,
                borderRadius: 10,
              }}
            />
            <div style={{ fontSize: '0.73rem', color: 'var(--ae-ink-2)', textAlign: 'center' }}>
              Have your opponent scan this QR in their AETHER Battle tab for an instant offline 1v1 duel.
            </div>
            <button
              type="button"
              className="ae-btn ae-btn-sm"
              onClick={() => {
                void navigator.clipboard?.writeText(qrPayload)
                setScanMsg('Copied your Fighter Code to clipboard.')
              }}
            >
              Copy My Fighter Code
            </button>
          </div>

          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <button type="button" className="ae-btn ae-btn-primary" onClick={() => void handleCameraQrScan()}>
              <AetherIcon name="qr" size={16} />
              <span>Scan Opponent Camera QR</span>
            </button>
            <label className="ae-btn" style={{ cursor: 'pointer' }}>
              <AetherIcon name="upload" size={16} />
              <span>Import QR Screenshot</span>
              <input
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={e => void handleImageQrUpload(e.target.files?.[0] ?? null)}
              />
            </label>
          </div>

          <label className="ae-field">
            <span>Or Paste Challenger Fighter Code</span>
            <div style={{ display: 'flex', gap: 8 }}>
              <input
                className="ae-input"
                placeholder="AETHER1:..."
                value={pasteCode}
                onChange={e => setPasteCode(e.target.value)}
              />
              <button
                type="button"
                className="ae-btn ae-btn-primary"
                disabled={!pasteCode.trim()}
                onClick={() => loadChallengerFromPayload(pasteCode)}
              >
                Challenge
              </button>
            </div>
          </label>
        </div>
      </AetherModal>
    </div>
  )
}
