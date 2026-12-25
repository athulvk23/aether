import type { GymWorkoutSummary } from './lifeScoreEngine.ts'
import { computeRpgSummary } from './rpgEngine.ts'
import {
  computeRpgGearProgression,
  getClassMeta,
  isRpgClassUnlocked,
  resolveEffectiveRpgClass,
} from './rpgLoadoutEngine.ts'
import { normalizeEvolutionFormId } from './evolutionTree.ts'
import { computeAllStreaks } from './streakEngine.ts'
import type {
  AetherDatabaseState,
  RpgAttributeKey,
  RpgCharacterClass,
  RpgRankTier,
} from './types.ts'

export interface BattleFighterCard {
  v: 1
  name: string
  level: number
  rankTier: RpgRankTier
  league: string
  rpgClass: RpgCharacterClass
  auraColor: string
  power: number
  maxHp: number
  attack: number
  defense: number
  speed: number
  critPct: number
  dodgePct: number
  streakDays: number
  attrs: Record<RpgAttributeKey, number>
}

function fnv1aHex(str: string): string {
  let h = 0x811c9dc5
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i)
    h = Math.imul(h, 0x01000193)
  }
  return (h >>> 0).toString(16).padStart(8, '0')
}

function toBase64Url(utf8: string): string {
  const bytes = new TextEncoder().encode(utf8)
  let bin = ''
  for (const b of bytes) bin += String.fromCharCode(b)
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}

function fromBase64Url(b64u: string): string {
  const b64 = b64u.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((b64u.length + 3) % 4)
  const bin = atob(b64)
  const bytes = new Uint8Array(bin.length)
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i)
  return new TextDecoder().decode(bytes)
}

/**
 * Derives the player's 2D Battle Fighter Card strictly from earned consistency, XP, Rank, and unlocked class.
 * Bronze (Lv.1 Normal Human) starts at ~100 Base Power; Gold (Lv.8 Paladin) scales around ~200+ Power.
 */
export function buildPlayerFighterCard(
  db: AetherDatabaseState,
  gymWorkouts: GymWorkoutSummary[],
  todayIso: string,
  requestedClass?: RpgCharacterClass
): BattleFighterCard {
  const streaks = computeAllStreaks(db, gymWorkouts, todayIso)
  const streakDays = streaks.overallDiscipline.current
  const rpg = computeRpgSummary(db, 0, streakDays)
  const level = Math.max(1, rpg.levelInfo.level)
  const gear = computeRpgGearProgression(db, gymWorkouts, streakDays, level)

  const chosenClass =
    requestedClass && isRpgClassUnlocked(requestedClass, level)
      ? requestedClass
      : resolveEffectiveRpgClass(db.character.appearance.rpgClass, level)
  const classMeta = getClassMeta(chosenClass)

  const attrs: Record<RpgAttributeKey, number> = {
    STR: rpg.attributes.STR.statValue,
    DEX: rpg.attributes.DEX.statValue,
    INT: rpg.attributes.INT.statValue,
    VIT: rpg.attributes.VIT.statValue,
    WLT: rpg.attributes.WLT.statValue,
    FOC: rpg.attributes.FOC.statValue,
  }

  const earnedGearDelta = Math.max(0, gear.totalGearPower - 52)
  const consistencyBonus = Math.min(85, streakDays * 3 + Math.round(earnedGearDelta * 0.22))
  const statBonus = Math.round(
    (attrs.STR + attrs.DEX + attrs.INT + attrs.VIT + attrs.WLT + attrs.FOC - 60) * 0.35
  )
  const power = Math.max(100, classMeta.baseBattlePower + Math.max(0, consistencyBonus) + Math.max(0, statBonus))

  const maxHp = Math.round(140 + power * 0.9 + attrs.VIT * 2.2)
  const attack = Math.round(16 + power * 0.19 + attrs.STR * 0.65)
  const defense = Math.round(8 + power * 0.1 + (attrs.VIT + attrs.WLT) * 0.28)
  const speed = Math.round(12 + attrs.DEX * 0.8 + attrs.FOC * 0.4)
  const critPct = Math.min(45, Math.round(8 + attrs.FOC * 0.35 + attrs.INT * 0.2))
  const dodgePct = Math.min(48, Math.round(10 + attrs.DEX * 0.42))

  return {
    v: 1,
    name: (db.character.displayName || db.profile.name || 'Commander').slice(0, 24),
    level,
    rankTier: rpg.levelInfo.rank.tier,
    league: classMeta.leagueLabel,
    rpgClass: chosenClass,
    auraColor: db.character.appearance.auraColor || '#f0643b',
    power,
    maxHp,
    attack,
    defense,
    speed,
    critPct,
    dodgePct,
    streakDays,
    attrs,
  }
}

export function encodeFighterQrPayload(card: BattleFighterCard): string {
  const compact = {
    v: 1,
    n: card.name,
    lv: card.level,
    rk: card.rankTier,
    lg: card.league,
    cl: card.rpgClass,
    au: card.auraColor,
    pw: card.power,
    hp: card.maxHp,
    at: card.attack,
    df: card.defense,
    sp: card.speed,
    cr: card.critPct,
    dg: card.dodgePct,
    st: card.streakDays,
    a: [card.attrs.STR, card.attrs.DEX, card.attrs.INT, card.attrs.VIT, card.attrs.WLT, card.attrs.FOC],
  }
  const json = JSON.stringify(compact)
  const sig = fnv1aHex(`AETHER_DUEL_V1|${json}`)
  return `AETHER1:${sig}:${toBase64Url(json)}`
}

export function decodeFighterQrPayload(raw: string): BattleFighterCard | null {
  try {
    const trimmed = String(raw || '').trim()
    if (!trimmed.startsWith('AETHER1:')) return null
    const parts = trimmed.split(':')
    if (parts.length !== 3) return null
    const [, sig, b64] = parts
    const json = fromBase64Url(b64!)
    if (fnv1aHex(`AETHER_DUEL_V1|${json}`) !== sig) return null
    const p = JSON.parse(json) as {
      v?: number
      n?: string
      lv?: number
      rk?: RpgRankTier
      lg?: string
      cl?: RpgCharacterClass
      au?: string
      pw?: number
      hp?: number
      at?: number
      df?: number
      sp?: number
      cr?: number
      dg?: number
      st?: number
      a?: number[]
    }
    if (p.v !== 1 || !p.n || !p.cl) return null
    const a = Array.isArray(p.a) && p.a.length === 6 ? p.a : [10, 10, 10, 10, 10, 10]
    const clampInt = (v: unknown, min: number, max: number, fb: number) =>
      Number.isFinite(Number(v)) ? Math.max(min, Math.min(max, Math.round(Number(v)))) : fb

    return {
      v: 1,
      name: String(p.n).slice(0, 24),
      level: clampInt(p.lv, 1, 100, 1),
      rankTier: p.rk ?? 'E',
      league: String(p.lg || 'Bronze').slice(0, 16),
      rpgClass: normalizeEvolutionFormId(p.cl),
      auraColor: /^#[0-9a-fA-F]{6}$/.test(String(p.au || '')) ? String(p.au) : '#a855f7',
      power: clampInt(p.pw, 80, 15000, 100),
      maxHp: clampInt(p.hp, 120, 25000, 230),
      attack: clampInt(p.at, 12, 6000, 35),
      defense: clampInt(p.df, 5, 5000, 18),
      speed: clampInt(p.sp, 8, 2500, 22),
      critPct: clampInt(p.cr, 5, 65, 12),
      dodgePct: clampInt(p.dg, 5, 65, 14),
      streakDays: clampInt(p.st, 0, 3650, 0),
      attrs: {
        STR: clampInt(a[0], 1, 999, 10),
        DEX: clampInt(a[1], 1, 999, 10),
        INT: clampInt(a[2], 1, 999, 10),
        VIT: clampInt(a[3], 1, 999, 10),
        WLT: clampInt(a[4], 1, 999, 10),
        FOC: clampInt(a[5], 1, 999, 10),
      },
    }
  } catch {
    return null
  }
}

export const BUILTIN_SPARRING_RIVALS: ReadonlyArray<BattleFighterCard> = [
  {
    v: 1,
    name: 'Rookie Hunter Arjun',
    level: 2,
    rankTier: 'E',
    league: 'Bronze',
    rpgClass: 'initiate',
    auraColor: '#e6e3db',
    power: 100,
    maxHp: 245,
    attack: 36,
    defense: 19,
    speed: 20,
    critPct: 10,
    dodgePct: 12,
    streakDays: 2,
    attrs: { STR: 12, DEX: 12, INT: 11, VIT: 12, WLT: 10, FOC: 11 },
  },
  {
    v: 1,
    name: 'Operative Kael',
    level: 5,
    rankTier: 'D',
    league: 'Silver',
    rpgClass: 'vanguard',
    auraColor: '#3b82f6',
    power: 150,
    maxHp: 305,
    attack: 49,
    defense: 26,
    speed: 29,
    critPct: 16,
    dodgePct: 19,
    streakDays: 7,
    attrs: { STR: 18, DEX: 20, INT: 17, VIT: 18, WLT: 15, FOC: 22 },
  },
  {
    v: 1,
    name: 'Captain Vikram',
    level: 10,
    rankTier: 'C',
    league: 'Gold',
    rpgClass: 'paladin',
    auraColor: '#e59a23',
    power: 205,
    maxHp: 375,
    attack: 64,
    defense: 36,
    speed: 26,
    critPct: 18,
    dodgePct: 16,
    streakDays: 16,
    attrs: { STR: 30, DEX: 22, INT: 20, VIT: 29, WLT: 24, FOC: 25 },
  },
  {
    v: 1,
    name: 'Sovereign Igris',
    level: 24,
    rankTier: 'A',
    league: 'Monarch',
    rpgClass: 'shadow_rogue',
    auraColor: '#8b5cf6',
    power: 365,
    maxHp: 560,
    attack: 98,
    defense: 54,
    speed: 46,
    critPct: 30,
    dodgePct: 28,
    streakDays: 42,
    attrs: { STR: 54, DEX: 58, INT: 44, VIT: 48, WLT: 40, FOC: 52 },
  },
]

export type DuelAction = 'strike' | 'power_slash' | 'dodge' | 'guard' | 'escape'

export interface DuelSessionState {
  player: BattleFighterCard
  opponent: BattleFighterCard
  playerHp: number
  opponentHp: number
  playerStamina: number
  opponentStamina: number
  turn: number
  status: 'active' | 'victory' | 'defeat' | 'escaped'
  playerPose: 'idle' | 'attack' | 'dodge' | 'hit'
  opponentPose: 'idle' | 'attack' | 'dodge' | 'hit'
  logs: string[]
}

export function createDuelSession(player: BattleFighterCard, opponent: BattleFighterCard): DuelSessionState {
  return {
    player,
    opponent,
    playerHp: player.maxHp,
    opponentHp: opponent.maxHp,
    playerStamina: 100,
    opponentStamina: 100,
    turn: 1,
    status: 'active',
    playerPose: 'idle',
    opponentPose: 'idle',
    logs: [
      `1v1 Arena engaged: ${player.name} (${player.league} · ${player.power} PWR) vs ${opponent.name} (${opponent.league} · ${opponent.power} PWR).`,
    ],
  }
}

export function stepDuelTurn(
  cur: DuelSessionState,
  action: DuelAction,
  rng: () => number = Math.random
): DuelSessionState {
  if (cur.status !== 'active') return cur
  const next: DuelSessionState = {
    ...cur,
    logs: [...cur.logs],
    playerPose: 'idle',
    opponentPose: 'idle',
  }

  // 1. Tactical Escape option (allows escaping higher-ranked hunters using DEX/speed strategy)
  if (action === 'escape') {
    const speedRatio = cur.player.speed / Math.max(10, cur.opponent.speed)
    const escapeChance = Math.min(0.9, Math.max(0.38, 0.52 * speedRatio + cur.player.dodgePct / 140))
    if (rng() < escapeChance) {
      next.status = 'escaped'
      next.playerPose = 'dodge'
      next.logs.unshift(`Turn ${cur.turn}: ${cur.player.name} executed a tactical disengage and escaped cleanly!`)
      return next
    }
    next.logs.unshift(`Turn ${cur.turn}: Escape blocked by ${cur.opponent.name}!`)
  }

  let playerDodging = false
  let playerGuarding = false

  // 2. Player Offensive / Tactical Action
  if (action === 'strike') {
    next.playerPose = 'attack'
    next.playerStamina = Math.min(100, next.playerStamina + 10)
    const oppEvaded = rng() * 100 < cur.opponent.dodgePct * 0.45
    if (oppEvaded) {
      next.opponentPose = 'dodge'
      next.logs.unshift(`Turn ${cur.turn}: ${cur.opponent.name} sidestepped your Strike!`)
    } else {
      const crit = rng() * 100 < cur.player.critPct
      const raw = cur.player.attack * (crit ? 1.55 : 1.0) - cur.opponent.defense * 0.45
      const dmg = Math.max(10, Math.round(raw))
      next.opponentHp = Math.max(0, next.opponentHp - dmg)
      next.opponentPose = 'hit'
      next.logs.unshift(
        `Turn ${cur.turn}: ${cur.player.name} landed ${crit ? 'CRITICAL ' : ''}Strike for ${dmg} DMG!`
      )
    }
  } else if (action === 'power_slash') {
    if (next.playerStamina < 35) {
      return stepDuelTurn(cur, 'strike', rng)
    }
    next.playerStamina -= 35
    next.playerPose = 'attack'
    const crit = rng() * 100 < cur.player.critPct + 12
    const raw = cur.player.attack * (crit ? 1.95 : 1.48) - cur.opponent.defense * 0.3
    const dmg = Math.max(18, Math.round(raw))
    next.opponentHp = Math.max(0, next.opponentHp - dmg)
    next.opponentPose = 'hit'
    next.logs.unshift(
      `Turn ${cur.turn}: ${cur.player.name} unleashed Aura Slash for ${dmg} ${crit ? 'CRIT ' : ''}DMG!`
    )
  } else if (action === 'dodge') {
    if (next.playerStamina >= 20) {
      next.playerStamina -= 20
      playerDodging = true
      next.playerPose = 'dodge'
    } else {
      playerGuarding = true
    }
  } else if (action === 'guard') {
    playerGuarding = true
    next.playerStamina = Math.min(100, next.playerStamina + 28)
    next.logs.unshift(`Turn ${cur.turn}: ${cur.player.name} raised Guard (+28 Stamina, 55% DMG reduction).`)
  }

  if (next.opponentHp <= 0) {
    next.status = 'victory'
    next.logs.unshift(`VICTORY! ${cur.player.name} defeated ${cur.opponent.name} in ${cur.turn} turns!`)
    return next
  }

  // 3. Opponent Counter-Turn
  const oppHeavy = next.opponentStamina >= 40 && rng() < 0.35
  if (oppHeavy) next.opponentStamina -= 35
  else next.opponentStamina = Math.min(100, next.opponentStamina + 12)

  const dodgeThreshold = playerDodging ? Math.min(86, 52 + cur.player.dodgePct) : cur.player.dodgePct * 0.35
  if (rng() * 100 < dodgeThreshold) {
    next.playerPose = 'dodge'
    if (playerDodging) {
      const counterDmg = Math.max(12, Math.round(cur.player.attack * 0.85))
      next.opponentHp = Math.max(0, next.opponentHp - counterDmg)
      next.opponentPose = 'hit'
      next.logs.unshift(
        `Turn ${cur.turn}: Perfect Dodge! You evaded ${cur.opponent.name} and countered for ${counterDmg} DMG!`
      )
      if (next.opponentHp <= 0) {
        next.status = 'victory'
        next.logs.unshift(`VICTORY BY COUNTER! ${cur.player.name} triumphed in ${cur.turn} turns!`)
        return next
      }
    } else {
      next.logs.unshift(`Turn ${cur.turn}: You evaded ${cur.opponent.name}'s attack!`)
    }
  } else {
    next.opponentPose = 'attack'
    const mult = oppHeavy ? 1.42 : 1.0
    let incoming = Math.max(8, Math.round(cur.opponent.attack * mult - cur.player.defense * 0.45))
    if (playerGuarding) incoming = Math.max(4, Math.round(incoming * 0.45))
    next.playerHp = Math.max(0, next.playerHp - incoming)
    if (!playerDodging) next.playerPose = 'hit'
    next.logs.unshift(
      `Turn ${cur.turn}: ${cur.opponent.name} used ${oppHeavy ? 'Heavy Cleave' : 'Strike'} for ${incoming} DMG.`
    )
  }

  if (next.playerHp <= 0) {
    next.status = 'defeat'
    next.logs.unshift(`DEFEAT — ${cur.opponent.name} won after ${cur.turn} turns. Train daily to raise your Power!`)
    return next
  }

  next.turn += 1
  next.logs = next.logs.slice(0, 12)
  return next
}
