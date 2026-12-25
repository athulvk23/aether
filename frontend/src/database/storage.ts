import type { AetherDatabaseState, CharacterProfile, RpgState, WealthState } from './types.ts'
import { getTodayIso } from './lifeScoreEngine.ts'
import {
  clampHeightCm,
  clampOptionalBodyFatPct,
  clampOptionalMeasureCm,
  clampWeightKg,
} from './physiqueEngine.ts'
import { defaultAchievements, defaultRewards, defaultXpConfig } from './rpgEngine.ts'

export const AETHER_STORAGE_KEY = 'aether_life_os_v1'
export const AETHER_NATIVE_FILE = 'aether-life-state.json'
const IDB_NAME = 'AetherLifeVault'
const IDB_VERSION = 1
const STORE_STATE = 'kv'
const STORE_PHOTOS = 'photos'

export function createDefaultCharacter(displayName = 'Commander'): CharacterProfile {
  return {
    displayName,
    heightCm: 175,
    weightKg: 74,
    startingWeightKg: null,
    targetWeightKg: null,
    bodyFatPct: null,
    experienceLevel: 'intermediate',
    workoutFreqTarget: 4,
    strengthStats: {
      benchKg: 0,
      squatKg: 0,
      deadliftKg: 0,
      ohpKg: 0,
    },
    measurements: {
      waistCm: null,
      chestCm: null,
      armCm: null,
      thighCm: null,
      shoulderCm: null,
    },
    appearance: {
      skinTone: '#c6865c',
      hairStyle: 'fade',
      hairColor: '#1a1822',
      faceStyle: 'sharp',
      outfit: 'athletic',
      accessory: 'none',
      auraColor: '#f0643b',
      aestheticMode: 'realistic',
      rpgClass: 'initiate',
      showHelmet: true,
      showWeapon: true,
      showShield: true,
      showCloak: true,
    },
    photoCalibration: {
      frontPhotoId: null,
      sidePhotoId: null,
      backPhotoId: null,
      silhouetteMetrics: null,
      estimatedCategory: null,
      manualOverrideCategory: null,
      approved: false,
      externalAnalysisConsent: false,
    },
    unlockedCosmetics: ['athletic', 'streetwear'],
    onboardingCompleted: false,
  }
}

export function createDefaultRpgState(): RpgState {
  return {
    xpLedger: [],
    xpConfig: defaultXpConfig(),
    attributeHistory: [],
    achievements: defaultAchievements(),
    quests: [],
    streakConfig: {
      policy: 'gentle',
      freezesAvailable: 2,
      freezesUsedDates: [],
      excusedDates: [],
    },
    rewards: defaultRewards(),
    lastSyncedGymIds: [],
  }
}

export function createDefaultWealthState(): WealthState {
  return {
    accounts: [],
    liabilities: [],
    investments: [],
    bills: [],
    netWorthHistory: [],
  }
}

export function createInitialAetherState(): AetherDatabaseState {
  const monthKey = getTodayIso().slice(0, 7)
  return {
    version: 2,
    updatedAt: 0,
    profile: {
      name: 'Commander',
      tagline: 'Build your life. Elevate your aura.',
      currency: 'INR',
      auraAccent: 'violet',
      customAccentHex: null,
      pinHash: null,
      lockEnabled: false,
      notificationsEnabled: true,
      dailyBriefingTime: '07:00',
      hydrationReminder: true,
      lifeScoreWeights: {
        habits: 20,
        tasks: 20,
        fitness: 20,
        learning: 15,
        finance: 15,
        goals: 10,
      },
      enabledModules: {
        nutrition: true,
        learning: true,
        network: true,
        memories: true,
        finance: true,
        rpg: true,
      },
    },
    character: createDefaultCharacter('Commander'),
    bodyLogs: [],
    rpg: createDefaultRpgState(),
    wealth: createDefaultWealthState(),
    habits: [],
    tasks: [],
    goals: [],
    transactions: [],
    budgets: {
      [monthKey]: {
        monthKey,
        masterLimitMinor: 0,
        categoryLimitsMinor: {},
        rolloverEnabled: true,
      },
    },
    savings: [],
    customFoods: [],
    savedMeals: [],
    mealLogs: [],
    groceryList: [],
    waterLogs: {},
    nutritionTargets: {
      calories: 2400,
      proteinG: 160,
      carbsG: 250,
      fatG: 75,
      waterMl: 3000,
    },
    weightLogs: [],
    subjects: [],
    courses: [],
    studySessions: [],
    studyNotes: [],
    learningResources: [],
    studyDailyGoalMin: 60,
    journalEntries: [],
    memories: [],
    contacts: [],
    networkGroups: [],
    reminders: [],
    dailyFocus: {},
  }
}

export function hydrateStateWithDefaults(raw: Partial<AetherDatabaseState> | null | undefined): AetherDatabaseState {
  const base = createInitialAetherState()
  if (!raw || typeof raw !== 'object') return base

  const rawProfileName = raw.profile?.name ?? base.profile.name
  const rawWeightLogs = Array.isArray(raw.weightLogs)
    ? raw.weightLogs.map(w => ({ ...w, weightKg: clampWeightKg(w.weightKg) }))
    : []
  const rawBodyLogs = Array.isArray(raw.bodyLogs)
    ? raw.bodyLogs.map(b => ({
        ...b,
        weightKg: clampWeightKg(b.weightKg),
        bodyFatPct: clampOptionalBodyFatPct(b.bodyFatPct),
        waistCm: clampOptionalMeasureCm(b.waistCm),
        chestCm: clampOptionalMeasureCm(b.chestCm),
        armCm: clampOptionalMeasureCm(b.armCm),
        thighCm: clampOptionalMeasureCm(b.thighCm),
        shoulderCm: clampOptionalMeasureCm(b.shoulderCm),
      }))
    : []
  const latestV1Weight = rawWeightLogs.length > 0 ? rawWeightLogs[rawWeightLogs.length - 1]?.weightKg : undefined

  const defaultChar = createDefaultCharacter(rawProfileName)
  if (typeof latestV1Weight === 'number' && Number.isFinite(latestV1Weight)) {
    defaultChar.weightKg = clampWeightKg(latestV1Weight, defaultChar.weightKg)
  }

  const rawChar = (raw.character ?? {}) as Partial<CharacterProfile>
  const mergedMeasures = {
    ...defaultChar.measurements,
    ...(rawChar.measurements ?? {}),
  }
  const character: CharacterProfile = {
    ...defaultChar,
    ...rawChar,
    displayName: rawChar.displayName || rawProfileName,
    heightCm:
      rawChar.heightCm !== undefined ? clampHeightCm(rawChar.heightCm, defaultChar.heightCm) : defaultChar.heightCm,
    weightKg:
      rawChar.weightKg !== undefined ? clampWeightKg(rawChar.weightKg, defaultChar.weightKg) : defaultChar.weightKg,
    startingWeightKg:
      rawChar.startingWeightKg !== undefined && rawChar.startingWeightKg !== null
        ? clampWeightKg(rawChar.startingWeightKg)
        : null,
    targetWeightKg:
      rawChar.targetWeightKg !== undefined && rawChar.targetWeightKg !== null
        ? clampWeightKg(rawChar.targetWeightKg)
        : null,
    bodyFatPct:
      rawChar.bodyFatPct !== undefined ? clampOptionalBodyFatPct(rawChar.bodyFatPct) : defaultChar.bodyFatPct,
    strengthStats: {
      ...defaultChar.strengthStats,
      ...(rawChar.strengthStats ?? {}),
    },
    measurements: {
      waistCm: clampOptionalMeasureCm(mergedMeasures.waistCm),
      chestCm: clampOptionalMeasureCm(mergedMeasures.chestCm),
      armCm: clampOptionalMeasureCm(mergedMeasures.armCm),
      thighCm: clampOptionalMeasureCm(mergedMeasures.thighCm),
      shoulderCm: clampOptionalMeasureCm(mergedMeasures.shoulderCm),
    },
    appearance: {
      ...defaultChar.appearance,
      ...(rawChar.appearance ?? {}),
    },
    photoCalibration: {
      ...defaultChar.photoCalibration,
      ...(rawChar.photoCalibration ?? {}),
    },
    unlockedCosmetics: Array.isArray(rawChar.unlockedCosmetics)
      ? rawChar.unlockedCosmetics
      : defaultChar.unlockedCosmetics,
  }

  const rawRpg = (raw.rpg ?? {}) as Partial<RpgState>
  const mergedAchievements = defaultAchievements().map(defAch => {
    const existing = Array.isArray(rawRpg.achievements)
      ? rawRpg.achievements.find(a => a.code === defAch.code)
      : undefined
    return existing ? { ...defAch, ...existing } : defAch
  })

  const rpg: RpgState = {
    xpLedger: Array.isArray(rawRpg.xpLedger) ? rawRpg.xpLedger : [],
    xpConfig: {
      ...base.rpg.xpConfig,
      ...(rawRpg.xpConfig ?? {}),
    },
    attributeHistory: Array.isArray(rawRpg.attributeHistory) ? rawRpg.attributeHistory : [],
    achievements: mergedAchievements,
    quests: Array.isArray(rawRpg.quests) ? rawRpg.quests : [],
    streakConfig: {
      ...base.rpg.streakConfig,
      ...(rawRpg.streakConfig ?? {}),
      freezesUsedDates: Array.isArray(rawRpg.streakConfig?.freezesUsedDates)
        ? rawRpg.streakConfig.freezesUsedDates
        : [],
      excusedDates: Array.isArray(rawRpg.streakConfig?.excusedDates)
        ? rawRpg.streakConfig.excusedDates
        : [],
    },
    rewards: Array.isArray(rawRpg.rewards) && rawRpg.rewards.length > 0 ? rawRpg.rewards : base.rpg.rewards,
    lastSyncedGymIds: Array.isArray(rawRpg.lastSyncedGymIds) ? rawRpg.lastSyncedGymIds : [],
    battleHistory: Array.isArray(rawRpg.battleHistory) ? rawRpg.battleHistory : [],
  }

  const rawWealth = (raw.wealth ?? {}) as Partial<WealthState>
  const wealth: WealthState = {
    accounts: Array.isArray(rawWealth.accounts) ? rawWealth.accounts : [],
    liabilities: Array.isArray(rawWealth.liabilities) ? rawWealth.liabilities : [],
    investments: Array.isArray(rawWealth.investments) ? rawWealth.investments : [],
    bills: Array.isArray(rawWealth.bills) ? rawWealth.bills : [],
    netWorthHistory: Array.isArray(rawWealth.netWorthHistory) ? rawWealth.netWorthHistory : [],
  }

  return {
    ...base,
    ...raw,
    version: 2,
    profile: {
      ...base.profile,
      ...(raw.profile ?? {}),
      lifeScoreWeights: {
        ...base.profile.lifeScoreWeights,
        ...(raw.profile?.lifeScoreWeights ?? {}),
      },
      enabledModules: {
        ...(base.profile.enabledModules ?? {}),
        ...(raw.profile?.enabledModules ?? {}),
      },
    },
    character,
    bodyLogs: rawBodyLogs,
    rpg,
    wealth,
    nutritionTargets: {
      ...base.nutritionTargets,
      ...(raw.nutritionTargets ?? {}),
    },
    habits: Array.isArray(raw.habits) ? raw.habits : [],
    tasks: Array.isArray(raw.tasks) ? raw.tasks : [],
    goals: Array.isArray(raw.goals) ? raw.goals : [],
    transactions: Array.isArray(raw.transactions) ? raw.transactions : [],
    budgets: raw.budgets && typeof raw.budgets === 'object' ? raw.budgets : base.budgets,
    savings: Array.isArray(raw.savings) ? raw.savings : [],
    customFoods: Array.isArray(raw.customFoods) ? raw.customFoods : [],
    savedMeals: Array.isArray(raw.savedMeals) ? raw.savedMeals : [],
    mealLogs: Array.isArray(raw.mealLogs) ? raw.mealLogs : [],
    groceryList: Array.isArray(raw.groceryList) ? raw.groceryList : [],
    waterLogs: raw.waterLogs && typeof raw.waterLogs === 'object' ? raw.waterLogs : {},
    weightLogs: rawWeightLogs,
    subjects: Array.isArray(raw.subjects) ? raw.subjects : [],
    courses: Array.isArray(raw.courses) ? raw.courses : [],
    studySessions: Array.isArray(raw.studySessions) ? raw.studySessions : [],
    studyNotes: Array.isArray(raw.studyNotes) ? raw.studyNotes : [],
    learningResources: Array.isArray(raw.learningResources) ? raw.learningResources : [],
    journalEntries: Array.isArray(raw.journalEntries) ? raw.journalEntries : [],
    memories: Array.isArray(raw.memories) ? raw.memories : [],
    contacts: Array.isArray(raw.contacts) ? raw.contacts : [],
    networkGroups: Array.isArray(raw.networkGroups) ? raw.networkGroups : [],
    reminders: Array.isArray(raw.reminders) ? raw.reminders : [],
    dailyFocus: raw.dailyFocus && typeof raw.dailyFocus === 'object' ? raw.dailyFocus : {},
  }
}

/* ---------------- LocalStorage synchronous layer ---------------- */

export function loadLocalSync(): AetherDatabaseState {
  try {
    const raw = localStorage.getItem(AETHER_STORAGE_KEY)
    if (!raw) return createInitialAetherState()
    return hydrateStateWithDefaults(JSON.parse(raw) as Partial<AetherDatabaseState>)
  } catch {
    return createInitialAetherState()
  }
}

export function saveLocalSync(state: AetherDatabaseState): void {
  try {
    localStorage.setItem(AETHER_STORAGE_KEY, JSON.stringify(state))
  } catch {
    // IndexedDB + Capacitor file mirror still persist large states
  }
}

/* ---------------- IndexedDB durable vault ---------------- */

function openVault(): Promise<IDBDatabase | null> {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null)
  return new Promise(resolve => {
    try {
      const req = indexedDB.open(IDB_NAME, IDB_VERSION)
      req.onupgradeneeded = () => {
        const db = req.result
        if (!db.objectStoreNames.contains(STORE_STATE)) db.createObjectStore(STORE_STATE)
        if (!db.objectStoreNames.contains(STORE_PHOTOS)) db.createObjectStore(STORE_PHOTOS)
      }
      req.onsuccess = () => resolve(req.result)
      req.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

export async function loadIdbState(): Promise<AetherDatabaseState | null> {
  const db = await openVault()
  if (!db) return null
  return new Promise(resolve => {
    try {
      const tx = db.transaction(STORE_STATE, 'readonly')
      const req = tx.objectStore(STORE_STATE).get('main')
      req.onsuccess = () => {
        if (req.result && typeof req.result === 'object') {
          resolve(hydrateStateWithDefaults(req.result as Partial<AetherDatabaseState>))
        } else {
          resolve(null)
        }
      }
      req.onerror = () => resolve(null)
    } catch {
      resolve(null)
    }
  })
}

export async function saveIdbState(state: AetherDatabaseState): Promise<void> {
  const db = await openVault()
  if (!db) return
  return new Promise(resolve => {
    try {
      const tx = db.transaction(STORE_STATE, 'readwrite')
      tx.objectStore(STORE_STATE).put(state, 'main')
      tx.oncomplete = () => resolve()
      tx.onerror = () => resolve()
    } catch {
      resolve()
    }
  })
}

/* ---------------- Photo Vault (IndexedDB + Capacitor Filesystem) ---------------- */

const memoryPhotoFallback = new Map<string, string>()

export async function saveMemoryPhoto(photoId: string, dataUrl: string): Promise<void> {
  memoryPhotoFallback.set(photoId, dataUrl)
  const db = await openVault()
  if (db) {
    await new Promise<void>(resolve => {
      try {
        const tx = db.transaction(STORE_PHOTOS, 'readwrite')
        tx.objectStore(STORE_PHOTOS).put(dataUrl, photoId)
        tx.oncomplete = () => resolve()
        tx.onerror = () => resolve()
      } catch {
        resolve()
      }
    })
  }
  try {
    if (import.meta.env.VITE_MOBILE === '1') {
      const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem')
      await Filesystem.writeFile({
        path: `aether-photos/${photoId}.dat`,
        directory: Directory.Data,
        data: dataUrl,
        encoding: Encoding.UTF8,
        recursive: true,
      })
    }
  } catch {
    // Non-Capacitor environment
  }
}

export async function loadMemoryPhoto(photoId: string): Promise<string | null> {
  if (memoryPhotoFallback.has(photoId)) return memoryPhotoFallback.get(photoId) ?? null
  const db = await openVault()
  if (db) {
    const fromIdb = await new Promise<string | null>(resolve => {
      try {
        const tx = db.transaction(STORE_PHOTOS, 'readonly')
        const req = tx.objectStore(STORE_PHOTOS).get(photoId)
        req.onsuccess = () => resolve(typeof req.result === 'string' ? req.result : null)
        req.onerror = () => resolve(null)
      } catch {
        resolve(null)
      }
    })
    if (fromIdb) {
      memoryPhotoFallback.set(photoId, fromIdb)
      return fromIdb
    }
  }
  try {
    if (import.meta.env.VITE_MOBILE === '1') {
      const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem')
      const res = await Filesystem.readFile({
        path: `aether-photos/${photoId}.dat`,
        directory: Directory.Data,
        encoding: Encoding.UTF8,
      })
      if (typeof res.data === 'string') {
        memoryPhotoFallback.set(photoId, res.data)
        return res.data
      }
    }
  } catch {
    // Missing photo
  }
  return null
}

export async function deleteMemoryPhoto(photoId: string): Promise<void> {
  memoryPhotoFallback.delete(photoId)
  const db = await openVault()
  if (db) {
    await new Promise<void>(resolve => {
      try {
        const tx = db.transaction(STORE_PHOTOS, 'readwrite')
        tx.objectStore(STORE_PHOTOS).delete(photoId)
        tx.oncomplete = () => resolve()
        tx.onerror = () => resolve()
      } catch {
        resolve()
      }
    })
  }
  try {
    if (import.meta.env.VITE_MOBILE === '1') {
      const { Filesystem, Directory } = await import('@capacitor/filesystem')
      await Filesystem.deleteFile({ path: `aether-photos/${photoId}.dat`, directory: Directory.Data })
    }
  } catch {
    // Ignore
  }
}

export async function exportAllPhotos(photoIds: string[]): Promise<Record<string, string>> {
  const uniqueIds = [...new Set(photoIds.filter(Boolean))]
  const out: Record<string, string> = {}
  for (const id of uniqueIds) {
    const data = await loadMemoryPhoto(id)
    if (data) out[id] = data
  }
  return out
}

/* ---------------- Capacitor Native File Mirror ---------------- */

export async function loadNativeAetherFile(): Promise<AetherDatabaseState | null> {
  if (import.meta.env.VITE_MOBILE !== '1') return null
  try {
    const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem')
    const r = await Filesystem.readFile({
      path: AETHER_NATIVE_FILE,
      directory: Directory.Data,
      encoding: Encoding.UTF8,
    })
    if (typeof r.data === 'string') {
      return hydrateStateWithDefaults(JSON.parse(r.data) as Partial<AetherDatabaseState>)
    }
    return null
  } catch {
    return null
  }
}

export async function saveNativeAetherFile(state: AetherDatabaseState): Promise<void> {
  if (import.meta.env.VITE_MOBILE !== '1') return
  try {
    const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem')
    const nextPath = AETHER_NATIVE_FILE + '.next'
    const payload = JSON.stringify(state)
    await Filesystem.writeFile({
      path: nextPath,
      directory: Directory.Data,
      data: payload,
      encoding: Encoding.UTF8,
    })
    await Filesystem.rename({
      from: nextPath,
      to: AETHER_NATIVE_FILE,
      directory: Directory.Data,
      toDirectory: Directory.Data,
    })
  } catch {
    try {
      const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem')
      await Filesystem.writeFile({
        path: AETHER_NATIVE_FILE,
        directory: Directory.Data,
        data: JSON.stringify(state),
        encoding: Encoding.UTF8,
      })
    } catch {
      // Fallback already in localStorage + IndexedDB
    }
  }
}

/* ---------------- Security / PIN Hashing ---------------- */

export async function hashPinCode(pin: string): Promise<string> {
  const clean = pin.trim()
  const salted = `aether-aura-v1::${clean}`
  if (typeof crypto !== 'undefined' && crypto.subtle) {
    const buf = new TextEncoder().encode(salted)
    const digest = await crypto.subtle.digest('SHA-256', buf)
    return Array.from(new Uint8Array(digest))
      .map(b => b.toString(16).padStart(2, '0'))
      .join('')
  }
  let h = 2166136261
  for (let i = 0; i < salted.length; i++) {
    h ^= salted.charCodeAt(i)
    h = Math.imul(h, 16777619)
  }
  return 'fnv1a-' + (h >>> 0).toString(16)
}

/* ---------------- Image Compression Helper ---------------- */

export function compressImageFile(file: File, maxDim = 1280, quality = 0.82): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('Could not read image file'))
    reader.onload = () => {
      const dataUrl = String(reader.result || '')
      if (typeof Image === 'undefined' || typeof document === 'undefined') {
        resolve(dataUrl)
        return
      }
      const img = new Image()
      img.onerror = () => resolve(dataUrl)
      img.onload = () => {
        const w = img.naturalWidth || img.width
        const h = img.naturalHeight || img.height
        if (!w || !h) {
          resolve(dataUrl)
          return
        }
        const scale = Math.min(1, maxDim / Math.max(w, h))
        const cw = Math.round(w * scale)
        const ch = Math.round(h * scale)
        const canvas = document.createElement('canvas')
        canvas.width = cw
        canvas.height = ch
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          resolve(dataUrl)
          return
        }
        ctx.drawImage(img, 0, 0, cw, ch)
        resolve(canvas.toDataURL('image/jpeg', quality))
      }
      img.src = dataUrl
    }
    reader.readAsDataURL(file)
  })
}

/* ---------------- File Download / Native Share Export ---------------- */

export async function exportTextFile(filename: string, content: string, mimeType = 'application/json'): Promise<void> {
  if (import.meta.env.VITE_MOBILE === '1') {
    try {
      const { Filesystem, Directory, Encoding } = await import('@capacitor/filesystem')
      const { Share } = await import('@capacitor/share')
      const res = await Filesystem.writeFile({
        path: filename,
        directory: Directory.Cache,
        data: content,
        encoding: Encoding.UTF8,
      })
      await Share.share({
        title: filename,
        url: res.uri,
        dialogTitle: 'Export AETHER Data',
      })
      return
    } catch {
      // Fall through to browser blob download
    }
  }
  const blob = new Blob([content], { type: mimeType })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 3000)
}

function csvCell(val: unknown): string {
  const s = String(val ?? '')
  if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`
  return s
}

export function buildCsv(headers: string[], rows: Array<Array<unknown>>): string {
  const lines = [headers.map(csvCell).join(',')]
  for (const r of rows) lines.push(r.map(csvCell).join(','))
  return lines.join('\n')
}
