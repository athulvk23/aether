import type {
  BodyMeasurementLog,
  CharacterProfile,
  PhysiqueCategory,
  SilhouetteMetrics,
} from './types.ts'
import type { GymWorkoutSummary } from './lifeScoreEngine.ts'

export interface PhysiqueMorphParams {
  bmi: number
  ffmiEstimate: number
  estimatedBodyFatPct: number
  muscularityIndex: number
  category: PhysiqueCategory
  categoryLabel: string
  explanation: string
  shoulderWidth: number
  chestDepth: number
  waistWidth: number
  bellyProminence: number
  torsoTaper: number
  armMass: number
  legMass: number
  muscleTone: number
  postureScore: number
  auraIntensity: number
}

export const BIOMETRIC_BOUNDS = {
  minWeightKg: 25,
  maxWeightKg: 350,
  minHeightCm: 100,
  maxHeightCm: 250,
  minBodyFatPct: 3,
  maxBodyFatPct: 65,
  minMeasureCm: 15,
  maxMeasureCm: 250,
} as const

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v))
}

export function clampWeightKg(v: number, fallback = 74): number {
  if (!Number.isFinite(v)) return fallback
  return Math.round(clamp(v, BIOMETRIC_BOUNDS.minWeightKg, BIOMETRIC_BOUNDS.maxWeightKg) * 100) / 100
}

export function clampHeightCm(v: number, fallback = 175): number {
  if (!Number.isFinite(v)) return fallback
  return Math.round(clamp(v, BIOMETRIC_BOUNDS.minHeightCm, BIOMETRIC_BOUNDS.maxHeightCm) * 10) / 10
}

export function clampOptionalBodyFatPct(v: number | null | undefined): number | null {
  if (v === null || v === undefined || !Number.isFinite(v)) return null
  return Math.round(clamp(v, BIOMETRIC_BOUNDS.minBodyFatPct, BIOMETRIC_BOUNDS.maxBodyFatPct) * 10) / 10
}

export function clampOptionalMeasureCm(v: number | null | undefined): number | null {
  if (v === null || v === undefined || !Number.isFinite(v)) return null
  return Math.round(clamp(v, BIOMETRIC_BOUNDS.minMeasureCm, BIOMETRIC_BOUNDS.maxMeasureCm) * 10) / 10
}

export const PHYSIQUE_CATEGORY_LABELS: Record<PhysiqueCategory, string> = {
  underweight_lean: 'Underweight / Slender Frame',
  lean: 'Lean & Defined',
  athletic: 'Athletic Proportion',
  muscular: 'Muscular & Conditioned',
  higher_bf: 'Higher Body Fat / Soft Frame',
  muscular_higher_bf: 'Powerbuild (Muscular + Higher BF)',
  balanced: 'Balanced Everyday Build',
}

export function computeBmi(weightKg: number, heightCm: number): number {
  const hM = clampHeightCm(heightCm) / 100
  const w = clampWeightKg(weightKg)
  return Math.round((w / (hM * hM)) * 10) / 10
}

/**
 * Computes smoothed weight from recent logs to prevent noisy 1-day water-weight swings
 * from distorting avatar proportions.
 */
export function computeSmoothedWeightKg(profileWeightKg: number, bodyLogs: BodyMeasurementLog[]): number {
  if (bodyLogs.length === 0) return clampWeightKg(profileWeightKg || 72, 72)
  const sorted = [...bodyLogs].sort((a, b) => a.date.localeCompare(b.date))
  const recent = sorted.slice(-7)
  let weightedSum = 0
  let weightTotal = 0
  recent.forEach((entry, idx) => {
    const w = idx + 1
    weightedSum += clampWeightKg(entry.weightKg) * w
    weightTotal += w
  })
  return weightTotal > 0 ? clampWeightKg(weightedSum / weightTotal) : clampWeightKg(profileWeightKg)
}

/**
 * Multi-factor physique calibration engine:
 * Combines height, trend-smoothed weight, BMI, body fat %, chest/waist/arm/thigh ratios,
 * OpenGym workout consistency & strength-to-bodyweight ratios, and optional local silhouette metrics.
 * Never treats BMI alone as body composition.
 */
export function calibrateCharacterPhysique(
  character: CharacterProfile,
  bodyLogs: BodyMeasurementLog[],
  gymWorkouts: GymWorkoutSummary[],
  level = 1,
  disciplineStreak = 0
): PhysiqueMorphParams {
  const heightCm = clampHeightCm(character.heightCm || 175, 175)
  const latestLog = bodyLogs.length > 0 ? [...bodyLogs].sort((a, b) => b.date.localeCompare(a.date))[0] : undefined
  const effectiveWeight = computeSmoothedWeightKg(latestLog?.weightKg ?? character.weightKg ?? 72, bodyLogs)
  const bmi = computeBmi(effectiveWeight, heightCm)

  const waistCm = latestLog?.waistCm ?? character.measurements.waistCm
  const chestCm = latestLog?.chestCm ?? character.measurements.chestCm
  const armCm = latestLog?.armCm ?? character.measurements.armCm
  const thighCm = latestLog?.thighCm ?? character.measurements.thighCm
  const shoulderCm = latestLog?.shoulderCm ?? character.measurements.shoulderCm

  // Strength-to-bodyweight composite (Bench 1.0x, Squat 1.4x, Deadlift 1.8x, OHP 0.65x = solid intermediate)
  const { benchKg, squatKg, deadliftKg, ohpKg } = character.strengthStats
  const bw = Math.max(40, effectiveWeight)
  const strengthScoreRaw =
    (benchKg > 0 ? benchKg / (bw * 1.1) : 0) * 0.3 +
    (squatKg > 0 ? squatKg / (bw * 1.45) : 0) * 0.3 +
    (deadliftKg > 0 ? deadliftKg / (bw * 1.8) : 0) * 0.25 +
    (ohpKg > 0 ? ohpKg / (bw * 0.7) : 0) * 0.15

  const expBonus =
    character.experienceLevel === 'elite'
      ? 0.65
      : character.experienceLevel === 'advanced'
        ? 0.48
        : character.experienceLevel === 'intermediate'
          ? 0.28
          : 0.08

  // Recent 28-day OpenGym workout consistency
  const cutoffMs = Date.now() - 28 * 86400_000
  const recentGymCount = gymWorkouts.filter(w => {
    const t = Date.parse(w.d + 'T12:00:00')
    return Number.isFinite(t) && t >= cutoffMs
  }).length
  const gymFreqFactor = clamp(recentGymCount / 16, 0, 1.15)

  // Measurement clues (waist-to-height & chest-to-waist)
  const waistToHeight = waistCm && waistCm > 45 ? waistCm / heightCm : null
  const chestToWaist = chestCm && waistCm && waistCm > 45 ? chestCm / waistCm : null
  const sil = character.photoCalibration.approved ? character.photoCalibration.silhouetteMetrics : null

  // Estimate body fat % if not explicitly provided
  let bfPct = latestLog?.bodyFatPct ?? character.bodyFatPct
  if (bfPct === null || !Number.isFinite(bfPct) || bfPct <= 0) {
    if (waistToHeight !== null) {
      // Navy/WHtR-inspired reasonable non-medical body composition proxy
      bfPct = clamp((waistToHeight - 0.43) * 145 + 13 - gymFreqFactor * 2.2, 6, 42)
    } else {
      const muscleDiscount = clamp(strengthScoreRaw * 4.5 + expBonus * 5 + gymFreqFactor * 2.5, 0, 9)
      bfPct = clamp(15 + (bmi - 22) * 1.35 - muscleDiscount, 7, 42)
    }
    if (sil) {
      // Wide shoulder-to-waist silhouette lowers estimated BF slightly; wide midsection raises it
      bfPct = clamp(bfPct - (sil.shoulderToWaistRatio - 1.28) * 8 + (sil.torsoFillRatio - 0.58) * 10, 6, 42)
    }
  }
  bfPct = Math.round(clamp(bfPct, 5, 48) * 10) / 10

  // Fat-Free Mass Index (FFMI) estimate
  const hM = heightCm / 100
  const leanMassKg = effectiveWeight * (1 - bfPct / 100)
  const ffmiEstimate = Math.round((leanMassKg / (hM * hM) + 6.1 * (1.8 - hM)) * 10) / 10

  // Composite Muscularity Index (0..1.5)
  let muscularityIndex = clamp(
    (ffmiEstimate - 16.5) / 7.5 * 0.55 +
      strengthScoreRaw * 0.25 +
      Math.max(expBonus, gymFreqFactor * 0.5) * 0.2,
    0.05,
    1.45
  )
  if (chestToWaist && chestToWaist > 1.18) {
    muscularityIndex = clamp(muscularityIndex + (chestToWaist - 1.18) * 0.45, 0.05, 1.5)
  }
  if (armCm && armCm > 28) {
    muscularityIndex = clamp(muscularityIndex + ((armCm / heightCm - 0.19) * 2.2), 0.05, 1.5)
  }

  // Classify into multi-factor category (BMI alone never decides!)
  let category: PhysiqueCategory = 'balanced'
  if (character.photoCalibration.manualOverrideCategory) {
    category = character.photoCalibration.manualOverrideCategory
  } else if (bmi < 18.5 && muscularityIndex < 0.42) {
    category = 'underweight_lean'
  } else if (bfPct >= 23 && muscularityIndex >= 0.68) {
    category = 'muscular_higher_bf'
  } else if (bfPct >= 24.5) {
    category = 'higher_bf'
  } else if (muscularityIndex >= 0.78 && bfPct <= 18.5) {
    category = 'muscular'
  } else if (muscularityIndex >= 0.52 && bfPct <= 19.5) {
    category = 'athletic'
  } else if (bfPct <= 14.5) {
    category = 'lean'
  } else {
    category = 'balanced'
  }

  // Morph parameters for 3D character rig
  const shoulderRatio = shoulderCm ? clamp(shoulderCm / (heightCm * 0.265), 0.84, 1.32) : 1
  const shoulderWidth = clamp(
    0.88 + muscularityIndex * 0.34 + (bfPct - 15) * 0.004 + (sil ? (sil.shoulderToWaistRatio - 1.25) * 0.18 : 0),
    0.78,
    1.42
  ) * (shoulderCm ? shoulderRatio * 0.3 + 0.7 : 1)

  const chestDepth = clamp(
    0.86 + muscularityIndex * 0.32 + Math.max(0, bfPct - 16) * 0.009,
    0.76,
    1.42
  )

  const waistWidth = clamp(
    0.76 + (bfPct - 10) * 0.019 + (waistToHeight ? (waistToHeight - 0.46) * 0.9 : 0) + muscularityIndex * 0.06,
    0.7,
    1.45
  )

  const bellyProminence = clamp(
    (bfPct - 15) / 22 + (waistToHeight ? (waistToHeight - 0.49) * 1.4 : 0),
    0,
    0.95
  )

  const torsoTaper = clamp(shoulderWidth / Math.max(0.7, waistWidth), 0.72, 1.48)

  const armBase = armCm ? clamp(armCm / 34, 0.75, 1.38) : 1
  const armMass = clamp(
    (0.8 + muscularityIndex * 0.42 + Math.max(0, bfPct - 18) * 0.008) * (armCm ? armBase * 0.35 + 0.65 : 1),
    0.72,
    1.45
  )

  const legBase = thighCm ? clamp(thighCm / 55, 0.78, 1.38) : 1
  const legMass = clamp(
    (0.84 + muscularityIndex * 0.36 + Math.max(0, bfPct - 18) * 0.01) * (thighCm ? legBase * 0.35 + 0.65 : 1),
    0.76,
    1.45
  )

  const muscleTone = clamp(muscularityIndex * 0.78 - Math.max(0, bfPct - 14) * 0.028 + 0.18, 0.05, 1)
  const postureScore = clamp(0.45 + Math.min(0.35, gymFreqFactor * 0.3) + Math.min(0.2, disciplineStreak * 0.015), 0.35, 1)
  const auraIntensity = clamp(0.15 + Math.min(0.6, (level - 1) * 0.045) + Math.min(0.25, disciplineStreak * 0.012), 0.12, 1)

  const explanationParts = [
    `${effectiveWeight} kg · ${heightCm} cm (BMI ${bmi})`,
    `Est. BF ${bfPct}% · FFMI ${ffmiEstimate}`,
    recentGymCount > 0 ? `${recentGymCount} OpenGym sessions/28d` : `${character.experienceLevel} training baseline`,
  ]
  if (sil) explanationParts.push('local photo silhouette calibrated')

  return {
    bmi,
    ffmiEstimate,
    estimatedBodyFatPct: bfPct,
    muscularityIndex: Math.round(muscularityIndex * 100) / 100,
    category,
    categoryLabel: PHYSIQUE_CATEGORY_LABELS[category],
    explanation: explanationParts.join(' · '),
    shoulderWidth: Math.round(shoulderWidth * 1000) / 1000,
    chestDepth: Math.round(chestDepth * 1000) / 1000,
    waistWidth: Math.round(waistWidth * 1000) / 1000,
    bellyProminence: Math.round(bellyProminence * 1000) / 1000,
    torsoTaper: Math.round(torsoTaper * 1000) / 1000,
    armMass: Math.round(armMass * 1000) / 1000,
    legMass: Math.round(legMass * 1000) / 1000,
    muscleTone: Math.round(muscleTone * 1000) / 1000,
    postureScore: Math.round(postureScore * 1000) / 1000,
    auraIntensity: Math.round(auraIntensity * 1000) / 1000,
  }
}

/**
 * Local-only HTML5 Canvas silhouette analyzer.
 * Estimates shoulder-to-waist width ratio and torso occupancy from a progress photo dataURL
 * strictly on-device without uploading anything externally.
 */
export async function analyzePhotoSilhouetteLocal(dataUrl: string): Promise<SilhouetteMetrics | null> {
  if (typeof Image === 'undefined' || typeof document === 'undefined' || !dataUrl) {
    return null
  }
  return new Promise(resolve => {
    const img = new Image()
    img.onerror = () => resolve(null)
    img.onload = () => {
      try {
        const w = 96
        const h = 128
        const canvas = document.createElement('canvas')
        canvas.width = w
        canvas.height = h
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(null)
          return
        }
        ctx.drawImage(img, 0, 0, w, h)
        const pixels = ctx.getImageData(0, 0, w, h).data

        // Sample border corners to estimate background luminance
        const cornerCoords: Array<[number, number]> = [
          [2, 2],
          [w - 3, 2],
          [2, Math.floor(h * 0.5)],
          [w - 3, Math.floor(h * 0.5)],
        ]
        let bgR = 0
        let bgG = 0
        let bgB = 0
        for (const [cx, cy] of cornerCoords) {
          const idx = (cy * w + cx) * 4
          bgR += pixels[idx] ?? 0
          bgG += pixels[idx + 1] ?? 0
          bgB += pixels[idx + 2] ?? 0
        }
        bgR /= cornerCoords.length
        bgG /= cornerCoords.length
        bgB /= cornerCoords.length

        const rowSpan = (yStart: number, yEnd: number): number => {
          let totalSpan = 0
          let rows = 0
          for (let y = yStart; y <= yEnd; y++) {
            let left = w
            let right = 0
            for (let x = 6; x < w - 6; x++) {
              const idx = (y * w + x) * 4
              const dr = (pixels[idx] ?? 0) - bgR
              const dg = (pixels[idx + 1] ?? 0) - bgG
              const db = (pixels[idx + 2] ?? 0) - bgB
              const dist = Math.sqrt(dr * dr + dg * dg + db * db)
              if (dist > 34) {
                if (x < left) left = x
                if (x > right) right = x
              }
            }
            if (right > left + 8) {
              totalSpan += right - left
              rows++
            }
          }
          return rows > 0 ? totalSpan / rows : w * 0.45
        }

        const shoulderSpan = rowSpan(Math.floor(h * 0.24), Math.floor(h * 0.34))
        const waistSpan = rowSpan(Math.floor(h * 0.48), Math.floor(h * 0.58))
        const shoulderToWaistRatio = Math.round(clamp(shoulderSpan / Math.max(12, waistSpan), 0.92, 1.65) * 100) / 100
        const torsoFillRatio = Math.round(clamp((shoulderSpan + waistSpan) / (2 * w), 0.25, 0.88) * 100) / 100
        const aspectRatio = Math.round(((img.naturalWidth || w) / Math.max(1, img.naturalHeight || h)) * 100) / 100

        resolve({
          shoulderToWaistRatio,
          torsoFillRatio,
          aspectRatio,
          analyzedAt: Date.now(),
        })
      } catch {
        resolve(null)
      }
    }
    img.src = dataUrl
  })
}
