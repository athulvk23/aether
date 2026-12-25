import { useEffect, useMemo, useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { useAetherStore, genId } from '../database/useAetherStore.ts'
import { useStore } from '../store/useStore.js'
import { BIOMETRIC_BOUNDS, calibrateCharacterPhysique, computeBmi, computeSmoothedWeightKg } from '../database/physiqueEngine.ts'
import { getTodayIso, type GymWorkoutSummary } from '../database/lifeScoreEngine.ts'
import {
  compressImageFile,
  deleteMemoryPhoto,
  exportTextFile,
  loadMemoryPhoto,
  saveMemoryPhoto,
} from '../database/storage.ts'
import { AetherAreaChart } from './AetherCharts.tsx'
import { AetherModal, AetherPageHeader } from './AetherUI.tsx'

export default function BodyProgressView() {
  const nav = useNavigate()
  const db = useAetherStore(s => s.db)
  const saveBodyLog = useAetherStore(s => s.saveBodyLog)
  const deleteBodyLog = useAetherStore(s => s.deleteBodyLog)
  const approveStartingWeight = useAetherStore(s => s.approveStartingWeight)
  const exportCsvReport = useAetherStore(s => s.exportCsvReport)

  const gymWorkouts: GymWorkoutSummary[] = useStore(
    (s: { S?: { workouts?: GymWorkoutSummary[] } }) => s.S?.workouts ?? []
  )
  const todayIso = getTodayIso()

  const [modalOpen, setModalOpen] = useState(false)
  const [date, setDate] = useState(todayIso)
  const [weightKg, setWeightKg] = useState(String(db.character.weightKg || 74))
  const [bodyFatPct, setBodyFatPct] = useState(db.character.bodyFatPct ? String(db.character.bodyFatPct) : '')
  const [waistCm, setWaistCm] = useState(db.character.measurements.waistCm ? String(db.character.measurements.waistCm) : '')
  const [chestCm, setChestCm] = useState(db.character.measurements.chestCm ? String(db.character.measurements.chestCm) : '')
  const [armCm, setArmCm] = useState(db.character.measurements.armCm ? String(db.character.measurements.armCm) : '')
  const [thighCm, setThighCm] = useState(db.character.measurements.thighCm ? String(db.character.measurements.thighCm) : '')
  const [sleepHours, setSleepHours] = useState('7.5')
  const [notes, setNotes] = useState('')
  const [frontPhotoId, setFrontPhotoId] = useState<string | null>(null)
  const [sidePhotoId, setSidePhotoId] = useState<string | null>(null)
  const [backPhotoId, setBackPhotoId] = useState<string | null>(null)

  const [photoMap, setPhotoMap] = useState<Record<string, string>>({})
  const [comparePose, setComparePose] = useState<'front' | 'side' | 'back'>('front')
  const [sliderPct, setSliderPct] = useState(50)

  const sortedLogs = useMemo(() => [...db.bodyLogs].sort((a, b) => a.date.localeCompare(b.date)), [db.bodyLogs])

  useEffect(() => {
    let mounted = true
    const loadAll = async () => {
      const ids = sortedLogs
        .flatMap(l => [l.frontPhotoId, l.sidePhotoId, l.backPhotoId])
        .filter((x): x is string => Boolean(x))
      const out: Record<string, string> = {}
      for (const id of ids) {
        const d = await loadMemoryPhoto(id)
        if (d) out[id] = d
      }
      if (mounted) setPhotoMap(out)
    }
    void loadAll()
    return () => {
      mounted = false
    }
  }, [sortedLogs])

  const smoothedWeight = useMemo(
    () => computeSmoothedWeightKg(db.character.weightKg, sortedLogs),
    [db.character.weightKg, sortedLogs]
  )
  const bmi = computeBmi(smoothedWeight, db.character.heightCm)
  const morph = useMemo(
    () => calibrateCharacterPhysique(db.character, sortedLogs, gymWorkouts, 1, 0),
    [db.character, sortedLogs, gymWorkouts]
  )

  const weightTrendPoints = useMemo(() => {
    if (sortedLogs.length > 0) {
      return sortedLogs.slice(-14).map(l => ({ label: l.date.slice(5), value: l.weightKg }))
    }
    return db.weightLogs.slice(-14).map(w => ({ label: w.date.slice(5), value: w.weightKg }))
  }, [sortedLogs, db.weightLogs])

  const waistTrendPoints = useMemo(
    () =>
      sortedLogs
        .filter(l => l.waistCm !== null)
        .slice(-14)
        .map(l => ({ label: l.date.slice(5), value: l.waistCm! })),
    [sortedLogs]
  )

  const poseLogs = useMemo(() => {
    const key = `${comparePose}PhotoId` as const
    return sortedLogs.filter(l => Boolean(l[key] && photoMap[l[key]!]))
  }, [sortedLogs, comparePose, photoMap])

  const beforeEntry = poseLogs.length >= 2 ? poseLogs[0] : undefined
  const afterEntry = poseLogs.length >= 2 ? poseLogs[poseLogs.length - 1] : undefined

  const handleUploadModalPhoto = async (slot: 'front' | 'side' | 'back', file: File | undefined) => {
    if (!file) return
    const dataUrl = await compressImageFile(file, 1080, 0.82)
    const pid = genId(`prog_${slot}`)
    await saveMemoryPhoto(pid, dataUrl)
    setPhotoMap(prev => ({ ...prev, [pid]: dataUrl }))
    if (slot === 'front') setFrontPhotoId(pid)
    else if (slot === 'side') setSidePhotoId(pid)
    else setBackPhotoId(pid)
  }

  const handleSaveEntry = () => {
    const w = Number(weightKg)
    if (!Number.isFinite(w) || w < BIOMETRIC_BOUNDS.minWeightKg || w > BIOMETRIC_BOUNDS.maxWeightKg) return
    saveBodyLog({
      date,
      weightKg: w,
      bodyFatPct: bodyFatPct === '' ? null : Number(bodyFatPct),
      waistCm: waistCm === '' ? null : Number(waistCm),
      chestCm: chestCm === '' ? null : Number(chestCm),
      armCm: armCm === '' ? null : Number(armCm),
      thighCm: thighCm === '' ? null : Number(thighCm),
      shoulderCm: db.character.measurements.shoulderCm,
      sleepHours: sleepHours === '' ? null : Number(sleepHours),
      frontPhotoId,
      sidePhotoId,
      backPhotoId,
      notes: notes.trim(),
    })
    setFrontPhotoId(null)
    setSidePhotoId(null)
    setBackPhotoId(null)
    setNotes('')
    setModalOpen(false)
  }

  const startW = db.character.startingWeightKg
  const deltaFromStart = startW ? Math.round((smoothedWeight - startW) * 100) / 100 : null

  return (
    <div className="ae-page">
      <AetherPageHeader
        eyebrow="BODY TRANSFORMATION VAULT"
        title="Body Progress Tracker"
        subtitle="Smoothed weight trends, circumferences, local before/after comparison slider, and avatar evolution."
        backTo="/aether/life"
        actions={
          <>
            <button type="button" className="ae-btn ae-btn-ghost" onClick={() => void exportCsvReport('body')}>
              Export CSV
            </button>
            <button type="button" className="ae-btn ae-btn-primary" onClick={() => setModalOpen(true)}>
              + Log Check-In
            </button>
          </>
        }
      />

      {/* Biometric Summary Cards */}
      <div className="ae-grid-4" style={{ marginBottom: 14 }}>
        <div className="ae-card" style={{ padding: 12 }}>
          <div style={{ fontSize: '0.7rem', color: 'var(--ae-ink-2)' }}>Smoothed Weight</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 700 }}>{smoothedWeight} kg</div>
          <div style={{ fontSize: '0.7rem', color: 'var(--ae-ink-3)' }}>
            {deltaFromStart !== null
              ? `${deltaFromStart > 0 ? '+' : ''}${deltaFromStart} kg vs ${startW} kg start`
              : 'Approve baseline below'}
          </div>
        </div>
        <div className="ae-card" style={{ padding: 12 }}>
          <div style={{ fontSize: '0.7rem', color: 'var(--ae-ink-2)' }}>BMI & Height</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 700 }}>{bmi}</div>
          <div style={{ fontSize: '0.7rem', color: 'var(--ae-ink-3)' }}>{db.character.heightCm} cm · FFMI {morph.ffmiEstimate}</div>
        </div>
        <div className="ae-card" style={{ padding: 12 }}>
          <div style={{ fontSize: '0.7rem', color: 'var(--ae-ink-2)' }}>Est. Body Fat</div>
          <div style={{ fontSize: '1.35rem', fontWeight: 700 }}>{morph.estimatedBodyFatPct}%</div>
          <div style={{ fontSize: '0.7rem', color: 'var(--ae-ink-3)' }}>{morph.categoryLabel}</div>
        </div>
        <div className="ae-card" style={{ padding: 12 }}>
          <div style={{ fontSize: '0.7rem', color: 'var(--ae-ink-2)' }}>Avatar Sync</div>
          <button
            type="button"
            className="ae-btn ae-btn-ghost"
            style={{ marginTop: 4, width: '100%', fontSize: '0.75rem' }}
            onClick={() => nav('/aether/character')}
          >
            View 3D Avatar →
          </button>
        </div>
      </div>

      {!startW && (
        <div className="ae-card" style={{ marginBottom: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10 }}>
          <span style={{ fontSize: '0.82rem' }}>
            Approve <strong>{smoothedWeight} kg</strong> as your official starting weight to unlock weight-delta milestones (e.g. -5 kg treat meal)?
          </span>
          <button type="button" className="ae-btn ae-btn-primary" onClick={() => approveStartingWeight(smoothedWeight)}>
            Approve Starting Weight
          </button>
        </div>
      )}

      {/* Weight & Waist Trend Charts */}
      <div className="ae-grid-2" style={{ marginBottom: 16 }}>
        <div className="ae-card">
          <h3 className="ae-card-title" style={{ marginBottom: 8 }}>Weight Trajectory (kg)</h3>
          <AetherAreaChart points={weightTrendPoints} height={135} color="var(--ae-acc)" />
        </div>
        <div className="ae-card">
          <h3 className="ae-card-title" style={{ marginBottom: 8 }}>Waist Circumference Trend (cm)</h3>
          <AetherAreaChart points={waistTrendPoints} height={135} color="var(--ae-green)" />
        </div>
      </div>

      {/* Interactive Before / After Photo Comparison Slider */}
      <div className="ae-card" style={{ marginBottom: 16 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, marginBottom: 10, flexWrap: 'wrap' }}>
          <div>
            <h3 className="ae-card-title" style={{ margin: 0 }}>Before / After Photo Comparison</h3>
            <div style={{ fontSize: '0.75rem', color: 'var(--ae-ink-2)' }}>
              Stored strictly offline in your local device photo vault.
            </div>
          </div>
          <div style={{ display: 'flex', gap: 6 }}>
            {(['front', 'side', 'back'] as const).map(p => (
              <button
                key={p}
                type="button"
                className={`ae-chip ${comparePose === p ? 'active' : ''}`}
                onClick={() => setComparePose(p)}
              >
                {p.toUpperCase()}
              </button>
            ))}
          </div>
        </div>

        {beforeEntry && afterEntry ? (
          <div>
            <div
              style={{
                position: 'relative',
                width: '100%',
                maxWidth: 460,
                height: 300,
                margin: '0 auto',
                borderRadius: 14,
                overflow: 'hidden',
                border: '1px solid var(--ae-border-strong)',
              }}
            >
              <img
                src={photoMap[afterEntry[`${comparePose}PhotoId` as const]!]!}
                alt="After progress"
                style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
              />
              <img
                src={photoMap[beforeEntry[`${comparePose}PhotoId` as const]!]!}
                alt="Before progress"
                style={{
                  position: 'absolute',
                  inset: 0,
                  width: '100%',
                  height: '100%',
                  objectFit: 'cover',
                  clipPath: `inset(0 ${100 - sliderPct}% 0 0)`,
                }}
              />
              <div
                style={{
                  position: 'absolute',
                  top: 0,
                  bottom: 0,
                  left: `${sliderPct}%`,
                  width: 2,
                  background: 'var(--ae-acc)',
                }}
              />
              <span className="ae-badge" style={{ position: 'absolute', top: 8, left: 8 }}>
                BEFORE · {beforeEntry.date} ({beforeEntry.weightKg} kg)
              </span>
              <span className="ae-badge" style={{ position: 'absolute', top: 8, right: 8 }}>
                AFTER · {afterEntry.date} ({afterEntry.weightKg} kg)
              </span>
            </div>
            <div style={{ maxWidth: 460, margin: '10px auto 0' }}>
              <input
                type="range"
                min={0}
                max={100}
                value={sliderPct}
                aria-label="Before and after comparison slider"
                onChange={e => setSliderPct(Number(e.target.value))}
                style={{ width: '100%' }}
              />
            </div>
          </div>
        ) : (
          <div className="ae-empty">
            Log at least 2 check-ins with {comparePose} photos to unlock the interactive Before/After split slider.
          </div>
        )}
      </div>

      {/* Check-in & Avatar Evolution Timeline */}
      <div className="ae-card">
        <h3 className="ae-card-title" style={{ marginBottom: 10 }}>Progress & Avatar Evolution Timeline ({sortedLogs.length})</h3>
        {sortedLogs.length === 0 ? (
          <div className="ae-empty">No body progress entries logged yet. Click "+ Log Check-In" to begin tracking.</div>
        ) : (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            {[...sortedLogs].reverse().map(entry => {
              const snapMorph = calibrateCharacterPhysique(db.character, [entry], gymWorkouts, 1, 0)
              return (
                <div
                  key={entry.id}
                  className="ae-card-soft"
                  style={{
                    padding: '10px 12px',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    gap: 10,
                    flexWrap: 'wrap',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 650, fontSize: '0.88rem' }}>
                      {entry.date} · {entry.weightKg} kg
                      {entry.waistCm ? ` · Waist ${entry.waistCm} cm` : ''}
                      {entry.bodyFatPct ? ` · BF ${entry.bodyFatPct}%` : ''}
                    </div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--ae-ink-2)', marginTop: 2 }}>
                      Avatar State: <strong>{snapMorph.categoryLabel}</strong> (Taper {snapMorph.torsoTaper.toFixed(2)}x)
                      {entry.notes ? ` · "${entry.notes}"` : ''}
                    </div>
                  </div>
                  <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    {(['frontPhotoId', 'sidePhotoId', 'backPhotoId'] as const).map(pk => {
                      const pid = entry[pk]
                      const url = pid ? photoMap[pid] : undefined
                      if (!pid || !url) return null
                      return (
                        <div key={pid} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                          <img src={url} alt={pk} style={{ width: 34, height: 34, borderRadius: 6, objectFit: 'cover' }} />
                          <button
                            type="button"
                            className="ae-btn ae-btn-ghost"
                            style={{ padding: '2px 6px', fontSize: '0.68rem' }}
                            onClick={() => void exportTextFile(`aether-${entry.date}-${pk}.txt`, url, 'text/plain')}
                            title="Export local photo data"
                          >
                            ⇩
                          </button>
                          <button
                            type="button"
                            className="ae-btn ae-btn-ghost"
                            style={{ padding: '2px 6px', fontSize: '0.68rem' }}
                            onClick={async () => {
                              await deleteMemoryPhoto(pid)
                              saveBodyLog({ ...entry, [pk]: null })
                            }}
                            title="Delete local photo"
                          >
                            🗑
                          </button>
                        </div>
                      )
                    })}
                    <button
                      type="button"
                      className="ae-btn ae-btn-ghost"
                      style={{ padding: '4px 8px', fontSize: '0.72rem' }}
                      onClick={() => void deleteBodyLog(entry.id)}
                    >
                      Delete
                    </button>
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>

      <AetherModal open={modalOpen} title="Log Body Progress Check-In" onClose={() => setModalOpen(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="ae-grid-2" style={{ gap: 10 }}>
            <label className="ae-field">
              <span>Date</span>
              <input type="date" className="ae-input" value={date} onChange={e => setDate(e.target.value)} />
            </label>
            <label className="ae-field">
              <span>Weight (kg)</span>
              <input
                type="number"
                step="0.1"
                min={BIOMETRIC_BOUNDS.minWeightKg}
                max={BIOMETRIC_BOUNDS.maxWeightKg}
                className="ae-input"
                value={weightKg}
                onChange={e => setWeightKg(e.target.value)}
              />
            </label>
            <label className="ae-field">
              <span>Body Fat % (optional)</span>
              <input type="number" step="0.5" className="ae-input" value={bodyFatPct} onChange={e => setBodyFatPct(e.target.value)} />
            </label>
            <label className="ae-field">
              <span>Sleep Duration (hours)</span>
              <input type="number" step="0.5" className="ae-input" value={sleepHours} onChange={e => setSleepHours(e.target.value)} />
            </label>
          </div>

          <div className="ae-grid-4" style={{ gap: 8 }}>
            <label className="ae-field">
              <span>Waist (cm)</span>
              <input type="number" step="0.5" className="ae-input" value={waistCm} onChange={e => setWaistCm(e.target.value)} />
            </label>
            <label className="ae-field">
              <span>Chest (cm)</span>
              <input type="number" step="0.5" className="ae-input" value={chestCm} onChange={e => setChestCm(e.target.value)} />
            </label>
            <label className="ae-field">
              <span>Arm (cm)</span>
              <input type="number" step="0.5" className="ae-input" value={armCm} onChange={e => setArmCm(e.target.value)} />
            </label>
            <label className="ae-field">
              <span>Thigh (cm)</span>
              <input type="number" step="0.5" className="ae-input" value={thighCm} onChange={e => setThighCm(e.target.value)} />
            </label>
          </div>

          <div className="ae-grid-3" style={{ gap: 8 }}>
            {(['front', 'side', 'back'] as const).map(slot => {
              const pid = slot === 'front' ? frontPhotoId : slot === 'side' ? sidePhotoId : backPhotoId
              return (
                <label key={slot} className="ae-card-soft" style={{ padding: 8, textAlign: 'center', cursor: 'pointer', fontSize: '0.75rem' }}>
                  <div>{pid ? `✓ ${slot.toUpperCase()} Ready` : `+ ${slot.toUpperCase()} Photo`}</div>
                  <input
                    type="file"
                    accept="image/*"
                    style={{ display: 'none' }}
                    onChange={e => void handleUploadModalPhoto(slot, e.target.files?.[0])}
                  />
                </label>
              )
            })}
          </div>

          <label className="ae-field">
            <span>Notes</span>
            <input
              className="ae-input"
              placeholder="Morning fasted check-in, post-cut week 3..."
              value={notes}
              onChange={e => setNotes(e.target.value)}
            />
          </label>

          <button type="button" className="ae-btn ae-btn-primary" onClick={handleSaveEntry}>
            Save Body Check-In (+VIT XP)
          </button>
        </div>
      </AetherModal>
    </div>
  )
}
