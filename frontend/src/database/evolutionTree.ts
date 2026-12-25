import type { GymWorkoutSummary } from './lifeScoreEngine.ts'
import type {
  AetherDatabaseState,
  EvolutionFormId,
  RpgAttributeKey,
  RpgRankTier,
} from './types.ts'

export type BaseRigKey = 'initiate' | 'vanguard' | 'paladin' | 'crusader' | 'shadow_rogue'

export type EvolutionRankTier = 'E' | 'D' | 'C' | 'B' | 'A' | 'S' | 'SS' | 'SSS' | 'EX'

export interface EvolutionRankMeta {
  tier: EvolutionRankTier
  title: string
  minLevel: number
  maxLevel: number
  rangeLabel: string
  color: string
  glowRgba: string
}

export const EVOLUTION_RANKS: ReadonlyArray<EvolutionRankMeta> = [
  { tier: 'E', title: 'E-Rank Unawakened', minLevel: 1, maxLevel: 4, rangeLabel: '1–4', color: '#94a3b8', glowRgba: 'rgba(148, 163, 184, 0.32)' },
  { tier: 'D', title: 'D-Rank Hunter', minLevel: 5, maxLevel: 9, rangeLabel: '5–9', color: '#e59a23', glowRgba: 'rgba(229, 154, 35, 0.36)' },
  { tier: 'C', title: 'C-Rank Knight', minLevel: 10, maxLevel: 17, rangeLabel: '10–17', color: '#38bdf8', glowRgba: 'rgba(56, 189, 248, 0.38)' },
  { tier: 'B', title: 'B-Rank Champion', minLevel: 18, maxLevel: 21, rangeLabel: '18–21', color: '#fbbf24', glowRgba: 'rgba(251, 191, 36, 0.42)' },
  { tier: 'A', title: 'A-Rank Monarch', minLevel: 22, maxLevel: 31, rangeLabel: '22–31', color: '#a855f7', glowRgba: 'rgba(168, 85, 247, 0.48)' },
  { tier: 'S', title: 'S-Rank Abyssal', minLevel: 32, maxLevel: 44, rangeLabel: '32–44', color: '#c084fc', glowRgba: 'rgba(192, 132, 252, 0.52)' },
  { tier: 'SS', title: 'SS-Rank Voidwalker', minLevel: 45, maxLevel: 59, rangeLabel: '45–59', color: '#e879f9', glowRgba: 'rgba(232, 121, 249, 0.56)' },
  { tier: 'SSS', title: 'SSS-Rank Celestial', minLevel: 60, maxLevel: 79, rangeLabel: '60–79', color: '#f59e0b', glowRgba: 'rgba(245, 158, 11, 0.6)' },
  { tier: 'EX', title: 'EX-Rank Ascendant', minLevel: 80, maxLevel: 100, rangeLabel: '80–100', color: '#c4b5fd', glowRgba: 'rgba(168, 85, 247, 0.72)' },
] as const

export interface EvolutionVisual3DProfile {
  baseRig: BaseRigKey
  modelUrl: string
  /** Optional PBR albedo tint applied to armor/cloth materials (null preserves native texture albedo) */
  armorTintHex: number | null
  /** Secondary trim / pants / cloak tint where applicable */
  secondaryTintHex: number | null
  /** Emissive accent hex for gems, eyes, blades, and aura */
  accentHex: string
  /** Extra metallic sheen multiplier (0 = matte fabric, 1 = standard armor, 1.4+ = divine mirror plate) */
  metalnessScale: number
  roughnessOverride: number | null
  weaponMode:
    | 'unarmed'
    | 'hunter_dirk'
    | 'kinetic_blade'
    | 'arcane_blade'
    | 'templar_greatsword'
    | 'paladin_broadsword'
    | 'twin_fangs'
    | 'void_scythe'
    | 'celestial_greatsword'
  shieldMode: 'none' | 'buckler' | 'hex_aegis' | 'heraldic_shield' | 'tower_bastion'
  headgearMode:
    | 'human_bare'
    | 'ranger_hood'
    | 'hud_visor'
    | 'knight_helm'
    | 'shadow_cowl'
    | 'sovereign_horns'
    | 'solar_halo'
    | 'ascendant_crown_halo'
  /** Levitating astral/phantom blades behind shoulders (0, 2, 4, or 6) */
  wingBlades: 0 | 2 | 4 | 6
  /** Volumetric aura tier (0 = calm human baseline, 5 = cosmic EX-Rank energy corona) */
  auraIntensity: 0 | 1 | 2 | 3 | 4 | 5
  particleCount: number
}

export interface EvolutionFormMeta {
  stage: number
  id: EvolutionFormId
  name: string
  shortName: string
  title: string
  styleTag: string
  primaryAttr: RpgAttributeKey
  description: string
  modelUrl: string
  minLevel: number
  requiredRank: EvolutionRankTier
  leagueLabel: 'Bronze' | 'Silver' | 'Gold' | 'Platinum' | 'Monarch' | 'Mythic' | 'Celestial' | 'Ascendant'
  baseBattlePower: number
  statBonuses: {
    hp: number
    atk: number
    def: number
    agi: number
  }
  rewards: {
    armorSet: string
    weapon: string
    auraName: string
    hunterTitle: string
    passivePerk: string
  }
  trial: {
    label: string
    metric: 'none' | 'tasks' | 'workouts' | 'habits' | 'streak' | 'study'
    target: number
  }
  visual3D: EvolutionVisual3DProfile
}

export const EVOLUTION_FORMS: ReadonlyArray<EvolutionFormMeta> = [
  {
    stage: 1,
    id: 'initiate',
    name: 'Normal Human',
    shortName: 'Human',
    title: 'Everyday Civilian · Unawakened E-Rank Baseline',
    styleTag: 'E-Rank · Lv.1',
    primaryAttr: 'DEX',
    description:
      'Every hunter starts here: an ordinary human in everyday casual attire. Complete real workouts, tasks, habits, and nutrition goals to awaken your dormant aura.',
    modelUrl: 'models/initiate.glb',
    minLevel: 1,
    requiredRank: 'E',
    leagueLabel: 'Bronze',
    baseBattlePower: 100,
    statBonuses: { hp: 180, atk: 24, def: 16, agi: 18 },
    rewards: {
      armorSet: 'Everyday Field Jacket & Denim',
      weapon: 'Unarmed Civilian Stance',
      auraName: 'Dormant Spark',
      hunterTitle: 'Unawakened Player',
      passivePerk: 'Foundation Resolve (100% verified XP tracking)',
    },
    trial: { label: 'Begin your AETHER journey', metric: 'none', target: 0 },
    visual3D: {
      baseRig: 'initiate',
      modelUrl: 'models/initiate.glb',
      armorTintHex: 0x4a453e,
      secondaryTintHex: 0x1d2532,
      accentHex: '#94a3b8',
      metalnessScale: 0.08,
      roughnessOverride: 0.84,
      weaponMode: 'unarmed',
      shieldMode: 'none',
      headgearMode: 'human_bare',
      wingBlades: 0,
      auraIntensity: 0,
      particleCount: 8,
    },
  },
  {
    stage: 2,
    id: 'initiate_hunter',
    name: 'Initiate Hunter',
    shortName: 'Initiate',
    title: 'Awakened Scout · Leather Trench & Hunter Dirk',
    styleTag: 'D-Rank · Lv.5',
    primaryAttr: 'DEX',
    description:
      'First D-Rank awakening: a hooded scout clad in reinforced ranger leather, carrying a forged iron hunter blade and awakened amber spirit.',
    modelUrl: 'models/initiate.glb',
    minLevel: 5,
    requiredRank: 'D',
    leagueLabel: 'Bronze',
    baseBattlePower: 155,
    statBonuses: { hp: 320, atk: 58, def: 42, agi: 36 },
    rewards: {
      armorSet: 'Weathered Ranger Leather Coat',
      weapon: 'Forged Hunter Shortblade',
      auraName: 'Amber Awakening',
      hunterTitle: 'D-Rank Initiate Hunter',
      passivePerk: 'Scout Footwork (+4% Evasion & Cadence)',
    },
    trial: { label: 'Complete 3 priority tasks', metric: 'tasks', target: 3 },
    visual3D: {
      baseRig: 'initiate',
      modelUrl: 'models/initiate.glb',
      armorTintHex: 0x2b2119,
      secondaryTintHex: 0x151821,
      accentHex: '#e59a23',
      metalnessScale: 0.22,
      roughnessOverride: 0.62,
      weaponMode: 'hunter_dirk',
      shieldMode: 'none',
      headgearMode: 'human_bare',
      wingBlades: 0,
      auraIntensity: 1,
      particleCount: 22,
    },
  },
  {
    stage: 3,
    id: 'vanguard',
    name: 'Vanguard',
    shortName: 'Vanguard',
    title: 'Tactical Exo-Plate · Steel Pauldrons & Kinetic Blade',
    styleTag: 'D-Rank · Lv.8',
    primaryAttr: 'FOC',
    description:
      'Frontline tactical warrior clad in gunmetal exo-armor with a polarized telemetry visor, high-frequency kinetic blade, and hex buckler.',
    modelUrl: 'models/vanguard.glb',
    minLevel: 8,
    requiredRank: 'D',
    leagueLabel: 'Silver',
    baseBattlePower: 215,
    statBonuses: { hp: 490, atk: 96, def: 78, agi: 52 },
    rewards: {
      armorSet: 'Gunmetal Vanguard Exo-Plate',
      weapon: 'Kinetic Phase Longblade',
      auraName: 'Steel Pulse',
      hunterTitle: 'Frontline Vanguard',
      passivePerk: 'Tactical Overdrive (+6% Focus Momentum)',
    },
    trial: { label: 'Log 2 OpenGym workouts', metric: 'workouts', target: 2 },
    visual3D: {
      baseRig: 'vanguard',
      modelUrl: 'models/vanguard.glb',
      armorTintHex: null,
      secondaryTintHex: null,
      accentHex: '#60a5fa',
      metalnessScale: 1.0,
      roughnessOverride: null,
      weaponMode: 'kinetic_blade',
      shieldMode: 'hex_aegis',
      headgearMode: 'hud_visor',
      wingBlades: 0,
      auraIntensity: 1,
      particleCount: 24,
    },
  },
  {
    stage: 4,
    id: 'arcane_knight',
    name: 'Arcane Knight',
    shortName: 'Arcane',
    title: 'Spellforged Cobalt Plate · Runic Mana Edge',
    styleTag: 'C-Rank · Lv.12',
    primaryAttr: 'INT',
    description:
      'C-Rank spellblade knight whose cobalt-silver plate channels condensed mana into an electric-blue runic longsword and levitating crystal wards.',
    modelUrl: 'models/vanguard.glb',
    minLevel: 12,
    requiredRank: 'C',
    leagueLabel: 'Gold',
    baseBattlePower: 290,
    statBonuses: { hp: 680, atk: 145, def: 118, agi: 68 },
    rewards: {
      armorSet: 'Cobalt Spellplate & Mana Crest',
      weapon: 'Azure Runic Spellblade',
      auraName: 'Arcane Tempest',
      hunterTitle: 'C-Rank Arcane Knight',
      passivePerk: 'Mana Synthesis (+8% Study & INT Scaling)',
    },
    trial: { label: 'Accumulate 60m focused study', metric: 'study', target: 60 },
    visual3D: {
      baseRig: 'vanguard',
      modelUrl: 'models/vanguard.glb',
      armorTintHex: 0x3b82f6,
      secondaryTintHex: 0x1e3a8a,
      accentHex: '#38bdf8',
      metalnessScale: 1.25,
      roughnessOverride: 0.24,
      weaponMode: 'arcane_blade',
      shieldMode: 'hex_aegis',
      headgearMode: 'hud_visor',
      wingBlades: 0,
      auraIntensity: 2,
      particleCount: 34,
    },
  },
  {
    stage: 5,
    id: 'crusader',
    name: 'Crusader',
    shortName: 'Crusader',
    title: 'Crimson Templar · Runic Greatsword & Tower Bastion',
    styleTag: 'C-Rank · Lv.14',
    primaryAttr: 'VIT',
    description:
      'Oathbound Templar clad in crimson-and-ivory gothic mail, wielding a two-handed Runic Greatsword and gilded Tower Bastion.',
    modelUrl: 'models/crusader.glb',
    minLevel: 14,
    requiredRank: 'C',
    leagueLabel: 'Platinum',
    baseBattlePower: 360,
    statBonuses: { hp: 910, atk: 195, def: 170, agi: 74 },
    rewards: {
      armorSet: 'Crimson Templar Surcoat & Plate',
      weapon: 'Gem-Set Runic Greatsword',
      auraName: 'Crimson Crusade',
      hunterTitle: 'Grand Crusader',
      passivePerk: 'Unbreakable Vow (+10% Streak Shielding)',
    },
    trial: { label: 'Complete 8 habit check-ins', metric: 'habits', target: 8 },
    visual3D: {
      baseRig: 'crusader',
      modelUrl: 'models/crusader.glb',
      armorTintHex: null,
      secondaryTintHex: null,
      accentHex: '#38bdf8',
      metalnessScale: 1.1,
      roughnessOverride: null,
      weaponMode: 'templar_greatsword',
      shieldMode: 'tower_bastion',
      headgearMode: 'knight_helm',
      wingBlades: 0,
      auraIntensity: 2,
      particleCount: 36,
    },
  },
  {
    stage: 6,
    id: 'paladin',
    name: 'Paladin',
    shortName: 'Paladin',
    title: 'Radiant B-Rank Champion · Golden Plate & Sun Aegis',
    styleTag: 'B-Rank · Lv.18',
    primaryAttr: 'STR',
    description:
      'B-Rank holy juggernaut clad in burnished auric full-plate, bearing a radiant broadsword and emblazoned Sovereign Crest Shield.',
    modelUrl: 'models/paladin.glb',
    minLevel: 18,
    requiredRank: 'B',
    leagueLabel: 'Gold',
    baseBattlePower: 460,
    statBonuses: { hp: 1280, atk: 265, def: 255, agi: 88 },
    rewards: {
      armorSet: 'Auric Sun-Forged Full Plate',
      weapon: 'Radiant Broadsword & Crest Shield',
      auraName: 'Solar Sanctum',
      hunterTitle: 'B-Rank Sovereign Paladin',
      passivePerk: 'Golden Bastion (+12% Defense & Vitality)',
    },
    trial: { label: 'Log 6 OpenGym workouts', metric: 'workouts', target: 6 },
    visual3D: {
      baseRig: 'paladin',
      modelUrl: 'models/paladin.glb',
      armorTintHex: 0xf5c451,
      secondaryTintHex: 0x92400e,
      accentHex: '#fbbf24',
      metalnessScale: 1.35,
      roughnessOverride: 0.22,
      weaponMode: 'paladin_broadsword',
      shieldMode: 'heraldic_shield',
      headgearMode: 'knight_helm',
      wingBlades: 0,
      auraIntensity: 2,
      particleCount: 42,
    },
  },
  {
    stage: 7,
    id: 'shadow_rogue',
    name: 'Shadow Monarch',
    shortName: 'Monarch',
    title: 'A-Rank Abyssal Sovereign · Twin Neon-Violet Fangs',
    styleTag: 'A-Rank · Lv.22',
    primaryAttr: 'DEX',
    description:
      'Apex A-Rank awakening: commander of shadows cloaked in obsidian regalia, wielding twin reverse-grip Runic Fangs and violet shadow lightning.',
    modelUrl: 'models/shadow-rogue.glb',
    minLevel: 22,
    requiredRank: 'A',
    leagueLabel: 'Monarch',
    baseBattlePower: 620,
    statBonuses: { hp: 1800, atk: 420, def: 360, agi: 120 },
    rewards: {
      armorSet: 'Abyssal Monarch Shroud',
      weapon: 'Twin Reverse-Grip Runic Fangs',
      auraName: 'Neon Shadow Flame',
      hunterTitle: 'Monarch of Shadows',
      passivePerk: 'Shadow Extraction (+15% All-Attribute Power)',
    },
    trial: { label: 'Reach a 7-day discipline streak', metric: 'streak', target: 7 },
    visual3D: {
      baseRig: 'shadow_rogue',
      modelUrl: 'models/shadow-rogue.glb',
      armorTintHex: null,
      secondaryTintHex: null,
      accentHex: '#a855f7',
      metalnessScale: 1.15,
      roughnessOverride: null,
      weaponMode: 'twin_fangs',
      shieldMode: 'none',
      headgearMode: 'shadow_cowl',
      wingBlades: 2,
      auraIntensity: 3,
      particleCount: 56,
    },
  },
  {
    stage: 8,
    id: 'dark_sovereign',
    name: 'Dark Sovereign',
    shortName: 'Sovereign',
    title: 'Crowned Dusk Ruler · Obsidian Horns & Phantom Blades',
    styleTag: 'A-Rank · Lv.27',
    primaryAttr: 'FOC',
    description:
      'Ascended shadow warlord crowned with obsidian horns, commanding twin abyssal fangs and levitating telekinetic phantom swords.',
    modelUrl: 'models/shadow-rogue.glb',
    minLevel: 27,
    requiredRank: 'A',
    leagueLabel: 'Monarch',
    baseBattlePower: 790,
    statBonuses: { hp: 2250, atk: 540, def: 450, agi: 155 },
    rewards: {
      armorSet: 'Dusk Sovereign Horned Plate',
      weapon: 'Sovereign Fangs & Dual Phantom Blades',
      auraName: 'Abyssal Corona',
      hunterTitle: 'Dark Sovereign',
      passivePerk: 'Dusk Dominion (+17% Critical Damage)',
    },
    trial: { label: 'Complete 15 priority tasks', metric: 'tasks', target: 15 },
    visual3D: {
      baseRig: 'shadow_rogue',
      modelUrl: 'models/shadow-rogue.glb',
      armorTintHex: 0x3b1d5e,
      secondaryTintHex: 0x140b24,
      accentHex: '#9333ea',
      metalnessScale: 1.25,
      roughnessOverride: 0.24,
      weaponMode: 'twin_fangs',
      shieldMode: 'none',
      headgearMode: 'sovereign_horns',
      wingBlades: 2,
      auraIntensity: 3,
      particleCount: 62,
    },
  },
  {
    stage: 9,
    id: 'abyss_knight',
    name: 'Abyss Knight',
    shortName: 'Abyss',
    title: 'S-Rank Dreadnought · Blackened Plate & Abyssal Greatsword',
    styleTag: 'S-Rank · Lv.32',
    primaryAttr: 'STR',
    description:
      'S-Rank juggernaut forged in the deep gates, wearing blackened obsidian full-plate with violet rune seams and an abyssal greatsword.',
    modelUrl: 'models/crusader.glb',
    minLevel: 32,
    requiredRank: 'S',
    leagueLabel: 'Mythic',
    baseBattlePower: 980,
    statBonuses: { hp: 2820, atk: 680, def: 610, agi: 175 },
    rewards: {
      armorSet: 'Blackened Abyssal Dreadplate',
      weapon: 'Abyssal Greatblade & Obsidian Bastion',
      auraName: 'S-Rank Rift Pressure',
      hunterTitle: 'S-Rank Abyss Knight',
      passivePerk: 'Dread Fortress (+20% Damage Mitigation)',
    },
    trial: { label: 'Log 12 OpenGym workouts', metric: 'workouts', target: 12 },
    visual3D: {
      baseRig: 'crusader',
      modelUrl: 'models/crusader.glb',
      armorTintHex: 0x272038,
      secondaryTintHex: 0x120e1c,
      accentHex: '#c084fc',
      metalnessScale: 1.38,
      roughnessOverride: 0.2,
      weaponMode: 'templar_greatsword',
      shieldMode: 'tower_bastion',
      headgearMode: 'sovereign_horns',
      wingBlades: 2,
      auraIntensity: 3,
      particleCount: 68,
    },
  },
  {
    stage: 10,
    id: 'death_warden',
    name: 'Death Warden',
    shortName: 'Warden',
    title: 'S-Rank Gatekeeper · Spectral Shroud & Crimson-Violet Edge',
    styleTag: 'S-Rank · Lv.38',
    primaryAttr: 'VIT',
    description:
      'Silent arbiter of S-Rank dungeons wrapped in spectral twilight steel, channeling magenta-violet soul fire through twin runeblades.',
    modelUrl: 'models/shadow-rogue.glb',
    minLevel: 38,
    requiredRank: 'S',
    leagueLabel: 'Mythic',
    baseBattlePower: 1210,
    statBonuses: { hp: 3450, atk: 850, def: 730, agi: 225 },
    rewards: {
      armorSet: 'Warden Spectral Plate',
      weapon: 'Soul-Tempered Twin Runeblades',
      auraName: 'Wraith Wildfire',
      hunterTitle: 'Death Warden',
      passivePerk: 'Warden Vigil (+22% Stamina & Recovery)',
    },
    trial: { label: 'Complete 25 habit check-ins', metric: 'habits', target: 25 },
    visual3D: {
      baseRig: 'shadow_rogue',
      modelUrl: 'models/shadow-rogue.glb',
      armorTintHex: 0x4a1d4a,
      secondaryTintHex: 0x1a0b1e,
      accentHex: '#ec4899',
      metalnessScale: 1.3,
      roughnessOverride: 0.22,
      weaponMode: 'twin_fangs',
      shieldMode: 'none',
      headgearMode: 'shadow_cowl',
      wingBlades: 2,
      auraIntensity: 3,
      particleCount: 72,
    },
  },
  {
    stage: 11,
    id: 'void_reaper',
    name: 'Void Reaper',
    shortName: 'Reaper',
    title: 'SS-Rank Harvester · Void Crescent Scythe & Rift Wings',
    styleTag: 'SS-Rank · Lv.45',
    primaryAttr: 'DEX',
    description:
      'SS-Rank phantom wielding a massive neon-violet Void Crescent Scythe and four telekinetic rift blades that cleave dimensional barriers.',
    modelUrl: 'models/shadow-rogue.glb',
    minLevel: 45,
    requiredRank: 'SS',
    leagueLabel: 'Mythic',
    baseBattlePower: 1520,
    statBonuses: { hp: 4200, atk: 1090, def: 890, agi: 295 },
    rewards: {
      armorSet: 'Voidwalker Phase Regalia',
      weapon: 'Dimensional Crescent Reaper Scythe',
      auraName: 'SS-Rank Singularity Storm',
      hunterTitle: 'SS-Rank Void Reaper',
      passivePerk: 'Dimensional Step (+24% Speed & Counter)',
    },
    trial: { label: 'Reach a 14-day discipline streak', metric: 'streak', target: 14 },
    visual3D: {
      baseRig: 'shadow_rogue',
      modelUrl: 'models/shadow-rogue.glb',
      armorTintHex: 0x2e1065,
      secondaryTintHex: 0x0f0720,
      accentHex: '#d946ef',
      metalnessScale: 1.38,
      roughnessOverride: 0.18,
      weaponMode: 'void_scythe',
      shieldMode: 'none',
      headgearMode: 'sovereign_horns',
      wingBlades: 4,
      auraIntensity: 4,
      particleCount: 82,
    },
  },
  {
    stage: 12,
    id: 'eternal_monarch',
    name: 'Eternal Monarch',
    shortName: 'Eternal',
    title: 'SS-Rank Undying Ruler · Imperial Crown & Quad Wing-Blades',
    styleTag: 'SS-Rank · Lv.52',
    primaryAttr: 'INT',
    description:
      'Supreme ruler of the eternal shadow legion, crowned in amethyst steel and flanked by four levitating sovereign runeblades.',
    modelUrl: 'models/shadow-rogue.glb',
    minLevel: 52,
    requiredRank: 'SS',
    leagueLabel: 'Mythic',
    baseBattlePower: 1890,
    statBonuses: { hp: 5150, atk: 1360, def: 1120, agi: 350 },
    rewards: {
      armorSet: 'Eternal Monarch Imperial Armor',
      weapon: 'Quad Sovereign Phantom Arsenal',
      auraName: 'Eternal Eclipse',
      hunterTitle: 'Eternal Monarch',
      passivePerk: 'Undying Sovereignty (+26% All Combat Power)',
    },
    trial: { label: 'Accumulate 300m focused study', metric: 'study', target: 300 },
    visual3D: {
      baseRig: 'shadow_rogue',
      modelUrl: 'models/shadow-rogue.glb',
      armorTintHex: 0x581c87,
      secondaryTintHex: 0x1e1b4b,
      accentHex: '#e879f9',
      metalnessScale: 1.44,
      roughnessOverride: 0.16,
      weaponMode: 'twin_fangs',
      shieldMode: 'none',
      headgearMode: 'sovereign_horns',
      wingBlades: 4,
      auraIntensity: 4,
      particleCount: 88,
    },
  },
  {
    stage: 13,
    id: 'celestial_warrior',
    name: 'Celestial Warrior',
    shortName: 'Celestial',
    title: 'SSS-Rank Starborn · Ivory-Gold Plate & Radiant Solar Halo',
    styleTag: 'SSS-Rank · Lv.60',
    primaryAttr: 'VIT',
    description:
      'First SSS-Rank ascension: starborn champion clad in luminous pearl-and-gold celestial armor beneath a rotating golden solar halo.',
    modelUrl: 'models/crusader.glb',
    minLevel: 60,
    requiredRank: 'SSS',
    leagueLabel: 'Celestial',
    baseBattlePower: 2350,
    statBonuses: { hp: 6400, atk: 1680, def: 1490, agi: 420 },
    rewards: {
      armorSet: 'Starforged Ivory & Auric Plate',
      weapon: 'Celestial Dawn Greatsword',
      auraName: 'SSS-Rank Solar Flare',
      hunterTitle: 'SSS-Rank Celestial Warrior',
      passivePerk: 'Starlight Grace (+28% Max HP & Vitality)',
    },
    trial: { label: 'Log 20 OpenGym workouts', metric: 'workouts', target: 20 },
    visual3D: {
      baseRig: 'crusader',
      modelUrl: 'models/crusader.glb',
      armorTintHex: 0xfef3c7,
      secondaryTintHex: 0xd97706,
      accentHex: '#fbbf24',
      metalnessScale: 1.48,
      roughnessOverride: 0.16,
      weaponMode: 'celestial_greatsword',
      shieldMode: 'none',
      headgearMode: 'solar_halo',
      wingBlades: 4,
      auraIntensity: 4,
      particleCount: 94,
    },
  },
  {
    stage: 14,
    id: 'godslayer',
    name: 'Godslayer',
    shortName: 'Godslayer',
    title: 'SSS-Rank Deicide · Crimson-Auric Warplate & Wrath Corona',
    styleTag: 'SSS-Rank · Lv.70',
    primaryAttr: 'STR',
    description:
      'Mythic slayer of celestial titans clad in blazing crimson-and-gold warplate, radiating uncontainable scarlet-amber destruction.',
    modelUrl: 'models/paladin.glb',
    minLevel: 70,
    requiredRank: 'SSS',
    leagueLabel: 'Celestial',
    baseBattlePower: 2920,
    statBonuses: { hp: 7850, atk: 2140, def: 1820, agi: 490 },
    rewards: {
      armorSet: 'Crimson-Gold Deicide Warplate',
      weapon: 'Godslayer Broadsword & Wrath Wings',
      auraName: 'Crimson Supernova',
      hunterTitle: 'The Godslayer',
      passivePerk: 'Titan Breaker (+32% Armor Penetration & STR)',
    },
    trial: { label: 'Complete 35 priority tasks', metric: 'tasks', target: 35 },
    visual3D: {
      baseRig: 'paladin',
      modelUrl: 'models/paladin.glb',
      armorTintHex: 0xdc2626,
      secondaryTintHex: 0xf59e0b,
      accentHex: '#f43f5e',
      metalnessScale: 1.5,
      roughnessOverride: 0.16,
      weaponMode: 'paladin_broadsword',
      shieldMode: 'heraldic_shield',
      headgearMode: 'solar_halo',
      wingBlades: 4,
      auraIntensity: 4,
      particleCount: 98,
    },
  },
  {
    stage: 15,
    id: 'divine_emperor',
    name: 'Divine Emperor',
    shortName: 'Emperor',
    title: 'EX-Rank Sovereign of Light · Imperial Halo & Golden Wings',
    styleTag: 'EX-Rank · Lv.80',
    primaryAttr: 'WLT',
    description:
      'Entry into EX-Rank divinity: imperial sovereign clad in resplendent gold-and-obsidian regalia beneath a blazing emperor halo crown.',
    modelUrl: 'models/crusader.glb',
    minLevel: 80,
    requiredRank: 'EX',
    leagueLabel: 'Ascendant',
    baseBattlePower: 3600,
    statBonuses: { hp: 9600, atk: 2680, def: 2340, agi: 590 },
    rewards: {
      armorSet: 'Imperial EX-Rank Auric Regalia',
      weapon: 'Emperor Sunblade & 6 Astral Pinions',
      auraName: 'EX-Rank Imperial Zenith',
      hunterTitle: 'EX-Rank Divine Emperor',
      passivePerk: 'Imperial Mandate (+35% Total Power Multiplier)',
    },
    trial: { label: 'Reach a 21-day discipline streak', metric: 'streak', target: 21 },
    visual3D: {
      baseRig: 'crusader',
      modelUrl: 'models/crusader.glb',
      armorTintHex: 0xfbbf24,
      secondaryTintHex: 0x1e1b4b,
      accentHex: '#f59e0b',
      metalnessScale: 1.58,
      roughnessOverride: 0.14,
      weaponMode: 'celestial_greatsword',
      shieldMode: 'tower_bastion',
      headgearMode: 'ascendant_crown_halo',
      wingBlades: 6,
      auraIntensity: 5,
      particleCount: 104,
    },
  },
  {
    stage: 16,
    id: 'transcendent',
    name: 'Transcendent',
    shortName: 'Transcendent',
    title: 'EX-Rank Astral Being · Starlight Silver Plate & Six Astral Wings',
    styleTag: 'EX-Rank · Lv.90',
    primaryAttr: 'FOC',
    description:
      'Beyond mortal flesh: a luminous silver-sapphire astral entity surrounded by six crystalline wing-blades and pure cosmic starlight.',
    modelUrl: 'models/shadow-rogue.glb',
    minLevel: 90,
    requiredRank: 'EX',
    leagueLabel: 'Ascendant',
    baseBattlePower: 4350,
    statBonuses: { hp: 11800, atk: 3320, def: 2890, agi: 740 },
    rewards: {
      armorSet: 'Astral Platinum-Sapphire Form',
      weapon: 'Sixfold Starlight Wing-Blades',
      auraName: 'Astral Singularity',
      hunterTitle: 'The Transcendent',
      passivePerk: 'Astral Clarity (+38% Omnidomain Synergy)',
    },
    trial: { label: 'Complete 50 habit check-ins', metric: 'habits', target: 50 },
    visual3D: {
      baseRig: 'shadow_rogue',
      modelUrl: 'models/shadow-rogue.glb',
      armorTintHex: 0xdbeafe,
      secondaryTintHex: 0x60a5fa,
      accentHex: '#93c5fd',
      metalnessScale: 1.62,
      roughnessOverride: 0.12,
      weaponMode: 'twin_fangs',
      shieldMode: 'none',
      headgearMode: 'ascendant_crown_halo',
      wingBlades: 6,
      auraIntensity: 5,
      particleCount: 110,
    },
  },
  {
    stage: 17,
    id: 'aether_ascendant',
    name: 'AETHER Ascendant',
    shortName: 'Ascendant',
    title: 'Level 100 Apex · Cosmic Violet Godplate, Halo & Six Sovereign Wings',
    styleTag: 'EX-Rank · Lv.100',
    primaryAttr: 'STR',
    description:
      'The ultimate Level 100 culmination of AETHER Life OS: cosmic obsidian-violet godplate, blazing celestial halo, and six radiant energy wings.',
    modelUrl: 'models/shadow-rogue.glb',
    minLevel: 100,
    requiredRank: 'EX',
    leagueLabel: 'Ascendant',
    baseBattlePower: 5200,
    statBonuses: { hp: 14500, atk: 4100, def: 3600, agi: 920 },
    rewards: {
      armorSet: 'Cosmic AETHER Ascendant Godplate',
      weapon: 'Sixfold Sovereign Astral Arsenal',
      auraName: 'Omniversal AETHER Corona',
      hunterTitle: 'AETHER Ascendant',
      passivePerk: 'Apex Life Architect (+45% Supreme Mastery)',
    },
    trial: { label: 'Reach Level 100 Apex Mastery', metric: 'streak', target: 30 },
    visual3D: {
      baseRig: 'shadow_rogue',
      modelUrl: 'models/shadow-rogue.glb',
      armorTintHex: 0x6d28d9,
      secondaryTintHex: 0xc4b5fd,
      accentHex: '#a855f7',
      metalnessScale: 1.68,
      roughnessOverride: 0.12,
      weaponMode: 'twin_fangs',
      shieldMode: 'none',
      headgearMode: 'ascendant_crown_halo',
      wingBlades: 6,
      auraIntensity: 5,
      particleCount: 120,
    },
  },
] as const

const FORM_BY_ID = new Map<string, EvolutionFormMeta>(EVOLUTION_FORMS.map(f => [f.id, f]))

export function normalizeEvolutionFormId(raw: string | undefined | null): EvolutionFormId {
  if (!raw) return 'initiate'
  if (raw === 'normal_human') return 'initiate'
  if (raw === 'shadow_monarch') return 'shadow_rogue'
  return FORM_BY_ID.has(raw) ? (raw as EvolutionFormId) : 'initiate'
}

export function getEvolutionForm(id: EvolutionFormId | string | undefined | null): EvolutionFormMeta {
  return FORM_BY_ID.get(normalizeEvolutionFormId(id)) ?? EVOLUTION_FORMS[0]!
}

export function getRankForLevel100(level: number): {
  rank: EvolutionRankMeta
  nextRank: EvolutionRankMeta | null
} {
  const lv = Math.max(1, Math.min(100, Math.floor(level || 1)))
  let current: EvolutionRankMeta = EVOLUTION_RANKS[0]!
  let next: EvolutionRankMeta | null = null
  for (let i = 0; i < EVOLUTION_RANKS.length; i++) {
    const candidate = EVOLUTION_RANKS[i]!
    if (lv >= candidate.minLevel) {
      current = candidate
      next = EVOLUTION_RANKS[i + 1] ?? null
    }
  }
  return { rank: current, nextRank: next }
}

export function isEvolutionFormUnlocked(id: EvolutionFormId | string, level: number): boolean {
  const form = getEvolutionForm(id)
  return Math.max(1, level) >= form.minLevel
}

export function getUnlockedEvolutionForms(level: number): EvolutionFormMeta[] {
  const lv = Math.max(1, level)
  return EVOLUTION_FORMS.filter(f => lv >= f.minLevel)
}

export function highestUnlockedEvolutionForm(level: number): EvolutionFormMeta {
  const lv = Math.max(1, level)
  let best: EvolutionFormMeta = EVOLUTION_FORMS[0]!
  for (const f of EVOLUTION_FORMS) {
    if (lv >= f.minLevel) best = f
  }
  return best
}

export function resolveEffectiveEvolutionForm(
  requested: string | undefined | null,
  level: number
): EvolutionFormId {
  if (requested) {
    const norm = normalizeEvolutionFormId(requested)
    if (isEvolutionFormUnlocked(norm, level)) return norm
  }
  return highestUnlockedEvolutionForm(level).id
}

export function getNextEvolutionMilestone(level: number): EvolutionFormMeta | null {
  const lv = Math.max(1, level)
  return EVOLUTION_FORMS.find(f => f.minLevel > lv) ?? null
}

export function computeEvolutionFormStats(
  form: EvolutionFormMeta,
  rpg: {
    levelInfo: { level: number; powerScore: number }
    attributes: Record<RpgAttributeKey, { statValue: number }>
  },
  gearPower = 0
): {
  power: number
  hpBonus: number
  atkBonus: number
  defBonus: number
  agiBonus: number
} {
  const a = rpg.attributes
  const attrScale = Math.max(0, a.STR.statValue + a.DEX.statValue + a.INT.statValue + a.VIT.statValue + a.WLT.statValue + a.FOC.statValue - 60)
  const power = Math.round(form.baseBattlePower + gearPower + attrScale * 4 + Math.max(0, rpg.levelInfo.level - 1) * 12)
  return {
    power,
    hpBonus: form.statBonuses.hp + Math.round((a.VIT.statValue - 10) * 18),
    atkBonus: form.statBonuses.atk + Math.round((a.STR.statValue - 10) * 6),
    defBonus: form.statBonuses.def + Math.round(((a.VIT.statValue + a.WLT.statValue) / 2 - 10) * 5),
    agiBonus: form.statBonuses.agi + Math.round((a.DEX.statValue - 10) * 4),
  }
}

export interface FormUnlockEvaluation {
  unlocked: boolean
  levelMet: boolean
  rankMet: boolean
  trialMet: boolean
  trialCurrent: number
  trialTarget: number
  checks: Array<{ label: string; done: boolean; detail: string }>
}

const RANK_ORDER: Record<string, number> = {
  E: 0,
  D: 1,
  C: 2,
  B: 3,
  A: 4,
  S: 5,
  SS: 6,
  SSS: 7,
  EX: 8,
  MONARCH: 8,
}

export function evaluateFormUnlockRequirements(
  form: EvolutionFormMeta,
  db: AetherDatabaseState,
  level: number,
  currentRankTier: RpgRankTier | string,
  gymWorkouts: GymWorkoutSummary[] = [],
  streakDays = 0
): FormUnlockEvaluation {
  const lv = Math.max(1, level)
  const levelMet = lv >= form.minLevel
  const rankMet = (RANK_ORDER[currentRankTier] ?? 0) >= (RANK_ORDER[form.requiredRank] ?? 0)

  let trialCurrent = 0
  if (form.trial.metric === 'tasks') {
    trialCurrent = db.tasks.filter(t => t.completed).length
  } else if (form.trial.metric === 'workouts') {
    trialCurrent = Math.max(gymWorkouts.length, db.rpg.lastSyncedGymIds.length)
  } else if (form.trial.metric === 'habits') {
    trialCurrent = db.habits.reduce(
      (sum, h) => sum + Object.values(h.logs).filter(v => v === 'done').length,
      0
    )
  } else if (form.trial.metric === 'streak') {
    trialCurrent = streakDays
  } else if (form.trial.metric === 'study') {
    trialCurrent = db.studySessions.reduce((s, x) => s + x.durationMinutes, 0)
  }

  const trialTarget = form.trial.target
  const trialMet = form.trial.metric === 'none' || trialCurrent >= trialTarget || levelMet

  return {
    unlocked: levelMet && rankMet,
    levelMet,
    rankMet,
    trialMet,
    trialCurrent,
    trialTarget,
    checks: [
      {
        label: `Reach Lv.${form.minLevel}`,
        done: levelMet,
        detail: `Current Lv.${lv} / ${form.minLevel}`,
      },
      {
        label: `Be ${form.requiredRank}-Rank`,
        done: rankMet,
        detail: `Current ${currentRankTier}-Rank`,
      },
      {
        label: form.trial.metric === 'none' ? 'Baseline Human Form' : `${form.trial.label} (${Math.min(trialCurrent, trialTarget)}/${trialTarget})`,
        done: trialMet,
        detail: trialMet ? 'Completed' : 'In progress',
      },
    ],
  }
}
