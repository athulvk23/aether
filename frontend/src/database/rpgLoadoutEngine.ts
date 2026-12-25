import type {
  AetherDatabaseState,
  RpgAttributeKey,
  RpgCharacterClass,
} from './types.ts'
import type { GymWorkoutSummary } from './lifeScoreEngine.ts'
import {
  EVOLUTION_FORMS,
  getEvolutionForm,
  getNextEvolutionMilestone,
  highestUnlockedEvolutionForm,
  isEvolutionFormUnlocked,
  resolveEffectiveEvolutionForm,
  type EvolutionFormMeta,
} from './evolutionTree.ts'

export type RpgClassMeta = EvolutionFormMeta

export const RPG_CHARACTER_CLASSES: ReadonlyArray<RpgClassMeta> = EVOLUTION_FORMS

export const UNLOCKABLE_AURA_COSMETICS: ReadonlyArray<{
  hex: string
  name: string
  minLevel: number
}> = [
  { hex: '#94a3b8', name: 'Slate Spark (E-Rank)', minLevel: 1 },
  { hex: '#e59a23', name: 'Hunter Amber (D-Rank)', minLevel: 5 },
  { hex: '#38bdf8', name: 'Arcane Cyan (C-Rank)', minLevel: 10 },
  { hex: '#fbbf24', name: 'Paladin Gold (B-Rank)', minLevel: 18 },
  { hex: '#a855f7', name: 'Shadow Monarch Neon (A-Rank)', minLevel: 22 },
  { hex: '#c084fc', name: 'Abyssal Sovereign (S-Rank)', minLevel: 32 },
  { hex: '#e879f9', name: 'Void Singularity (SS-Rank)', minLevel: 45 },
  { hex: '#f43f5e', name: 'Godslayer Crimson (SSS-Rank)', minLevel: 60 },
  { hex: '#c4b5fd', name: 'AETHER Ascendant (EX-Rank)', minLevel: 80 },
] as const

export function getClassMeta(cls: RpgCharacterClass): RpgClassMeta {
  return getEvolutionForm(cls)
}

export function isRpgClassUnlocked(cls: RpgCharacterClass, level: number): boolean {
  return isEvolutionFormUnlocked(cls, level)
}

export function highestUnlockedRpgClass(level: number): RpgCharacterClass {
  return highestUnlockedEvolutionForm(level).id
}

export function resolveEffectiveRpgClass(
  requested: RpgCharacterClass | undefined,
  level: number
): RpgCharacterClass {
  return resolveEffectiveEvolutionForm(requested, level)
}

export function getNextClassUnlock(level: number): RpgClassMeta | null {
  return getNextEvolutionMilestone(level)
}

export type RpgGearSlotKey = 'weapon' | 'offhand' | 'armor' | 'helm' | 'relic' | 'sanctuary'

export interface RpgEquipmentSlotState {
  slot: RpgGearSlotKey
  slotLabel: string
  attribute: RpgAttributeKey
  tier: 0 | 1 | 2 | 3 | 4
  maxTier: 4
  rarity: 'Starter' | 'Forged' | 'Tempered' | 'Runic' | 'Monarch'
  itemName: string
  unlocked: boolean
  currentCount: number
  nextThreshold: number | null
  progressPct: number
  sourceSummary: string
  nextRequirementText: string
  gearPowerBonus: number
}

export interface RpgGearProgressionSummary {
  rpgClass: RpgCharacterClass
  classMeta: RpgClassMeta
  unlockedClasses: RpgCharacterClass[]
  nextClassUnlock: RpgClassMeta | null
  slots: Record<RpgGearSlotKey, RpgEquipmentSlotState>
  slotList: RpgEquipmentSlotState[]
  totalGearPower: number
  weaponTier: 0 | 1 | 2 | 3 | 4
  shieldTier: 0 | 1 | 2 | 3 | 4
  armorTier: 1 | 2 | 3 | 4
  helmUnlocked: boolean
  cloakUnlocked: boolean
  relicCount: 0 | 1 | 2 | 3
  sanctuaryTier: 1 | 2 | 3 | 4
  nextUpgrade: {
    slotLabel: string
    nextItemName: string
    actionHint: string
    progressPct: number
    route: string
  } | null
}

const RARITY_BY_TIER: Record<0 | 1 | 2 | 3 | 4, RpgEquipmentSlotState['rarity']> = {
  0: 'Starter',
  1: 'Forged',
  2: 'Tempered',
  3: 'Runic',
  4: 'Monarch',
}

function tierFromThresholds(val: number, t1: number, t2: number, t3: number, t4: number): {
  tier: 0 | 1 | 2 | 3 | 4
  next: number | null
  pct: number
} {
  if (val >= t4) return { tier: 4, next: null, pct: 100 }
  if (val >= t3) return { tier: 3, next: t4, pct: Math.min(99, Math.round(((val - t3) * 100) / Math.max(1, t4 - t3))) }
  if (val >= t2) return { tier: 2, next: t3, pct: Math.min(99, Math.round(((val - t2) * 100) / Math.max(1, t3 - t2))) }
  if (val >= t1) return { tier: 1, next: t2, pct: Math.min(99, Math.round(((val - t1) * 100) / Math.max(1, t2 - t1))) }
  return { tier: 0, next: t1, pct: Math.min(99, Math.round((val * 100) / Math.max(1, t1))) }
}

function buildWeaponNames(cls: RpgCharacterClass): [string, string, string, string, string] {
  if (cls === 'initiate') {
    return [
      'Bare Hands (Unarmed Human)',
      'Initiate Training Longsword',
      'Tempered Hunter Steel Blade',
      'Awakened Runic Longsword',
      'Ascendant Gatebreaker Blade',
    ]
  }
  if (cls === 'shadow_rogue') {
    return [
      'Empty Scabbard',
      'Shadow Iron Dirk',
      'Twin Abyssal Runic Fangs',
      'Sovereign Phantom Twin-Blades',
      'Monarch Eclipse Sovereign Fangs',
    ]
  }
  const meta = getEvolutionForm(cls)
  const w = meta.rewards.weapon
  return [
    `Starter ${meta.shortName} Grip`,
    w,
    `Tempered ${w}`,
    `Runic ${w}`,
    `Ascendant ${w}`,
  ]
}

function buildOffhandNames(cls: RpgCharacterClass): [string, string, string, string, string] {
  if (cls === 'initiate') {
    return [
      'Empty Offhand',
      'Leather Wrist Guard',
      'Reinforced Iron Buckler',
      'Awakened Ward Buckler',
      'Hunter Aegis Guard',
    ]
  }
  const meta = getEvolutionForm(cls)
  return [
    'Unshielded Offhand',
    `${meta.shortName} Ward Buckler`,
    `${meta.shortName} Crest Aegis`,
    `Runic ${meta.shortName} Bastion`,
    `Sovereign ${meta.shortName} Aegis`,
  ]
}

function buildArmorNames(cls: RpgCharacterClass): [string, string, string, string, string] {
  const meta = getEvolutionForm(cls)
  const arm = meta.rewards.armorSet
  return [arm, arm, `Tempered ${arm}`, `Runic ${arm}`, `Sovereign ${arm}`]
}

function buildHelmNames(cls: RpgCharacterClass): [string, string, string, string, string] {
  if (cls === 'initiate') {
    return ['Uncovered Head', 'Tactical Training Cap', 'Reinforced Field Cap', 'Hunter Recon Headgear', 'Awakened Crest Cap']
  }
  const meta = getEvolutionForm(cls)
  return [
    'Unhelmed',
    `${meta.shortName} Crest Visor`,
    `Tempered ${meta.shortName} Helm`,
    `Runic ${meta.shortName} Crown`,
    `${meta.requiredRank}-Rank Halo Crown`,
  ]
}

/**
 * Deterministically computes every 3D RPG equipment tier, earned class gate, visible weapon/shield/helm/armor
 * unlock, and floating relic upgrade directly from the user's real AETHER records.
 */
export function computeRpgGearProgression(
  db: AetherDatabaseState,
  gymWorkouts: GymWorkoutSummary[],
  disciplineStreak: number,
  level: number,
  previewMax = false
): RpgGearProgressionSummary {
  const effectiveLevel = Math.max(1, level)
  const rpgClass: RpgCharacterClass = previewMax
    ? (db.character.appearance.rpgClass ?? 'initiate')
    : resolveEffectiveRpgClass(db.character.appearance.rpgClass, effectiveLevel)
  const classMeta = getClassMeta(rpgClass)
  const unlockedClasses = RPG_CHARACTER_CLASSES.filter(c => effectiveLevel >= c.minLevel).map(c => c.id)
  const nextClassUnlock = getNextClassUnlock(effectiveLevel)

  const completedTasks = db.tasks.filter(t => t.completed).length
  const totalHabitCheckins = db.habits.reduce(
    (sum, h) => sum + Object.values(h.logs).filter(v => v === 'done').length,
    0
  )
  const totalWorkouts = gymWorkouts.length
  const totalBodyCheckins = db.bodyLogs.length + db.weightLogs.length
  const totalStudyMinutes = db.studySessions.reduce((s, x) => s + x.durationMinutes, 0)
  const completedResources = db.learningResources.filter(r => r.completed).length
  const totalFocusMinutes = Object.values(db.dailyFocus).reduce((s, f) => s + (f.focusMinutesLogged || 0), 0)
  const completedGoalsOrMilestones =
    db.goals.filter(g => g.status === 'completed').length +
    db.goals.reduce((s, g) => s + g.milestones.filter(m => m.done).length, 0)
  const paidBillsAndSavingsOps =
    db.wealth.bills.filter(b => b.paid || Boolean(b.lastPaidDate)).length +
    db.savings.filter(s => s.currentMinor > 0).length +
    db.wealth.investments.length +
    Math.min(10, db.transactions.length)

  const weaponScore = previewMax ? 50 : completedTasks
  const wTierInfo = tierFromThresholds(weaponScore, 1, 5, 15, 35)
  const weaponNames = buildWeaponNames(rpgClass)

  const shieldScore = previewMax ? 40 : totalHabitCheckins + disciplineStreak
  const sTierInfo = tierFromThresholds(shieldScore, 2, 8, 20, 40)
  const offhandNames = buildOffhandNames(rpgClass)

  const armorScore = previewMax ? 30 : totalWorkouts * 2 + Math.min(4, totalBodyCheckins)
  const rawArmor = tierFromThresholds(armorScore, 0, 2, 10, 26)
  const armorTier = Math.max(1, rawArmor.tier) as 1 | 2 | 3 | 4
  const armorNames = buildArmorNames(rpgClass)

  const helmScore = previewMax
    ? 25
    : Math.floor(totalFocusMinutes / 25) + completedGoalsOrMilestones * 2 + Math.floor(completedTasks / 3)
  const hTierInfo = tierFromThresholds(helmScore, 1, 4, 10, 20)
  const helmNames = buildHelmNames(rpgClass)

  const reflectionUnits = Math.floor((db.journalEntries?.length ?? 0) / 2) + (db.studyNotes?.length ?? 0)
  const studyUnits = previewMax ? 30 : Math.floor(totalStudyMinutes / 30) + completedResources + reflectionUnits
  const rTierInfo = tierFromThresholds(studyUnits, 1, 5, 14, 28)
  const relicNames: [string, string, string, string, string] = [
    'Dormant Arcane Core',
    'Orbiting Focus Prism (×1)',
    'Twin Knowledge Crystals (×2)',
    'Triad Astral Relics (×3)',
    'Sovereign Crown Orbitals (×3)',
  ]

  const sanctScore = previewMax
    ? 35
    : paidBillsAndSavingsOps + Math.floor(db.mealLogs.length / 3) + Math.max(0, effectiveLevel - 1)
  const sanctInfo = tierFromThresholds(sanctScore, 1, 5, 14, 28)
  const sanctThresholdTier = Math.max(1, sanctInfo.tier) as 1 | 2 | 3 | 4
  const sanctNames: [string, string, string, string, string] = [
    'Obsidian Field Plinth',
    'Obsidian Field Plinth',
    'Engraved Chrono-Sigil',
    'Dual Astrolabe Sanctuary & Cloak',
    'Celestial Monarch Throne Ring',
  ]

  const weaponSlot: RpgEquipmentSlotState = {
    slot: 'weapon',
    slotLabel: 'Mainhand Weapon',
    attribute: 'FOC',
    tier: wTierInfo.tier,
    maxTier: 4,
    rarity: RARITY_BY_TIER[wTierInfo.tier],
    itemName: weaponNames[wTierInfo.tier],
    unlocked: wTierInfo.tier >= 1,
    currentCount: weaponScore,
    nextThreshold: wTierInfo.next,
    progressPct: wTierInfo.pct,
    sourceSummary: `${completedTasks} tasks completed`,
    nextRequirementText:
      wTierInfo.next !== null
        ? `Complete ${Math.max(1, wTierInfo.next - weaponScore)} more ${wTierInfo.next - weaponScore === 1 ? 'task' : 'tasks'} to forge ${weaponNames[(wTierInfo.tier + 1) as 1 | 2 | 3 | 4]}`
        : 'Max Monarch armament forged',
    gearPowerBonus: wTierInfo.tier * 28,
  }

  const offhandSlot: RpgEquipmentSlotState = {
    slot: 'offhand',
    slotLabel: 'Offhand Aegis',
    attribute: 'DEX',
    tier: sTierInfo.tier,
    maxTier: 4,
    rarity: RARITY_BY_TIER[sTierInfo.tier],
    itemName: offhandNames[sTierInfo.tier],
    unlocked: sTierInfo.tier >= 1,
    currentCount: shieldScore,
    nextThreshold: sTierInfo.next,
    progressPct: sTierInfo.pct,
    sourceSummary: `${totalHabitCheckins} habits · ${disciplineStreak}d streak`,
    nextRequirementText:
      sTierInfo.next !== null
        ? `Log ${Math.max(1, sTierInfo.next - shieldScore)} more habit check-ins to equip ${offhandNames[(sTierInfo.tier + 1) as 1 | 2 | 3 | 4]}`
        : 'Max Sovereign Aegis equipped',
    gearPowerBonus: sTierInfo.tier * 24,
  }

  const armorSlot: RpgEquipmentSlotState = {
    slot: 'armor',
    slotLabel: 'Armor & Outfit',
    attribute: 'STR',
    tier: armorTier,
    maxTier: 4,
    rarity: RARITY_BY_TIER[armorTier],
    itemName: armorNames[armorTier],
    unlocked: true,
    currentCount: totalWorkouts,
    nextThreshold: rawArmor.next !== null ? Math.ceil(rawArmor.next / 2) : null,
    progressPct: rawArmor.pct,
    sourceSummary: `${totalWorkouts} gym sessions · ${totalBodyCheckins} body logs`,
    nextRequirementText:
      armorTier < 4
        ? `Complete OpenGym workouts or body check-ins to temper ${armorNames[(armorTier + 1) as 2 | 3 | 4]}`
        : 'Max Monarch plate tempered',
    gearPowerBonus: armorTier * 32,
  }

  const helmSlot: RpgEquipmentSlotState = {
    slot: 'helm',
    slotLabel: 'Helm & Headgear',
    attribute: 'FOC',
    tier: hTierInfo.tier,
    maxTier: 4,
    rarity: RARITY_BY_TIER[hTierInfo.tier],
    itemName: helmNames[hTierInfo.tier],
    unlocked: hTierInfo.tier >= 1,
    currentCount: helmScore,
    nextThreshold: hTierInfo.next,
    progressPct: hTierInfo.pct,
    sourceSummary: `${totalFocusMinutes}m focus · ${completedGoalsOrMilestones} milestones`,
    nextRequirementText:
      hTierInfo.next !== null
        ? `Run a Focus Sprint or complete 3 tasks to unlock ${helmNames[(hTierInfo.tier + 1) as 1 | 2 | 3 | 4]}`
        : 'Max Crowned Helm unlocked',
    gearPowerBonus: hTierInfo.tier * 18,
  }

  const relicSlot: RpgEquipmentSlotState = {
    slot: 'relic',
    slotLabel: 'Arcane Relics',
    attribute: 'INT',
    tier: rTierInfo.tier,
    maxTier: 4,
    rarity: RARITY_BY_TIER[rTierInfo.tier],
    itemName: relicNames[rTierInfo.tier],
    unlocked: rTierInfo.tier >= 1,
    currentCount: studyUnits,
    nextThreshold: rTierInfo.next,
    progressPct: rTierInfo.pct,
    sourceSummary: `${totalStudyMinutes}m study · ${completedResources} resources`,
    nextRequirementText:
      rTierInfo.next !== null
        ? `Log a 30m study session or learning resource to awaken ${relicNames[(rTierInfo.tier + 1) as 1 | 2 | 3 | 4]}`
        : 'All 3 Sovereign Orbitals awakened',
    gearPowerBonus: rTierInfo.tier * 22,
  }

  const sanctuarySlot: RpgEquipmentSlotState = {
    slot: 'sanctuary',
    slotLabel: 'Sanctuary & Cloak',
    attribute: 'WLT',
    tier: sanctThresholdTier,
    maxTier: 4,
    rarity: RARITY_BY_TIER[sanctThresholdTier],
    itemName: sanctNames[sanctThresholdTier],
    unlocked: true,
    currentCount: sanctScore,
    nextThreshold: sanctInfo.next,
    progressPct: sanctInfo.pct,
    sourceSummary: `${db.savings.length} vaults · ${db.mealLogs.length} meals logged`,
    nextRequirementText:
      sanctThresholdTier < 4
        ? `Log meals, transactions, or savings to ascend to ${sanctNames[(sanctThresholdTier + 1) as 2 | 3 | 4]}`
        : 'Max Monarch Sanctuary active',
    gearPowerBonus: sanctThresholdTier * 20,
  }

  const slotList = [weaponSlot, offhandSlot, armorSlot, helmSlot, relicSlot, sanctuarySlot]
  const totalGearPower = slotList.reduce((s, x) => s + x.gearPowerBonus, 0)

  const routeForSlot: Record<RpgGearSlotKey, string> = {
    weapon: '/aether/life',
    offhand: '/aether/habits',
    armor: '/home',
    helm: '/aether/home',
    relic: '/aether/learning',
    sanctuary: '/aether/finance',
  }

  const candidates = slotList
    .filter(s => s.tier < 4)
    .sort((a, b) => Number(a.tier === 0 ? -1 : 0) - Number(b.tier === 0 ? -1 : 0) || b.progressPct - a.progressPct)

  const topNext = candidates[0] ?? null
  const nextUpgrade = topNext
    ? {
        slotLabel: topNext.slotLabel,
        nextItemName:
          topNext.slot === 'weapon'
            ? weaponNames[Math.min(4, topNext.tier + 1) as 1 | 2 | 3 | 4]
            : topNext.slot === 'offhand'
              ? offhandNames[Math.min(4, topNext.tier + 1) as 1 | 2 | 3 | 4]
              : topNext.slot === 'armor'
                ? armorNames[Math.min(4, topNext.tier + 1) as 2 | 3 | 4]
                : topNext.slot === 'helm'
                  ? helmNames[Math.min(4, topNext.tier + 1) as 1 | 2 | 3 | 4]
                  : topNext.slot === 'relic'
                    ? relicNames[Math.min(4, topNext.tier + 1) as 1 | 2 | 3 | 4]
                    : sanctNames[Math.min(4, topNext.tier + 1) as 2 | 3 | 4],
        actionHint: topNext.nextRequirementText,
        progressPct: topNext.progressPct,
        route: routeForSlot[topNext.slot],
      }
    : null

  const relicCount = (rTierInfo.tier === 0 ? 0 : rTierInfo.tier === 1 ? 1 : rTierInfo.tier === 2 ? 2 : 3) as 0 | 1 | 2 | 3

  return {
    rpgClass,
    classMeta,
    unlockedClasses,
    nextClassUnlock,
    slots: {
      weapon: weaponSlot,
      offhand: offhandSlot,
      armor: armorSlot,
      helm: helmSlot,
      relic: relicSlot,
      sanctuary: sanctuarySlot,
    },
    slotList,
    totalGearPower,
    weaponTier: wTierInfo.tier,
    shieldTier: sTierInfo.tier,
    armorTier,
    helmUnlocked: hTierInfo.tier >= 1,
    cloakUnlocked: sanctThresholdTier >= 2,
    relicCount,
    sanctuaryTier: sanctThresholdTier,
    nextUpgrade,
  }
}
