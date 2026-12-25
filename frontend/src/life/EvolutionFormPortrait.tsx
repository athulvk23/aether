import { EVOLUTION_RANKS, getEvolutionForm, type EvolutionRankTier } from '../database/evolutionTree.ts'
import type { EvolutionFormId } from '../database/types.ts'

function hexToRgbString(hex: string, alpha: number): string {
  const clean = hex.replace('#', '')
  const num = parseInt(clean.length === 3 ? clean.split('').map(c => c + c).join('') : clean, 16)
  const r = (num >> 16) & 255
  const g = (num >> 8) & 255
  const b = num & 255
  return `rgba(${r}, ${g}, ${b}, ${alpha})`
}

export function RankHexBadge({
  tier,
  size = 36,
  active = false,
}: {
  tier: EvolutionRankTier | string
  size?: number
  active?: boolean
}) {
  const rankMeta = EVOLUTION_RANKS.find(r => r.tier === tier) ?? EVOLUTION_RANKS[0]!
  const c = rankMeta.color
  const fontSize = tier.length >= 3 ? size * 0.28 : tier.length === 2 ? size * 0.33 : size * 0.38

  return (
    <div
      style={{
        width: size,
        height: size,
        position: 'relative',
        display: 'inline-flex',
        alignItems: 'center',
        justifyContent: 'center',
        flexShrink: 0,
        filter: active ? `drop-shadow(0 0 10px ${hexToRgbString(c, 0.65)})` : undefined,
      }}
    >
      <svg width={size} height={size} viewBox="0 0 44 44" aria-hidden="true">
        <polygon
          points="22,2 40,12 40,32 22,42 4,32 4,12"
          fill={active ? hexToRgbString(c, 0.24) : '#0b0e18'}
          stroke={c}
          strokeWidth={active ? '2.4' : '1.6'}
        />
        <polygon
          points="22,6 36,14 36,30 22,38 8,30 8,14"
          fill="none"
          stroke={hexToRgbString(c, 0.35)}
          strokeWidth="1"
        />
      </svg>
      <span
        className="ae-mono"
        style={{
          position: 'absolute',
          fontSize,
          fontWeight: 800,
          letterSpacing: '-0.03em',
          color: active ? '#ffffff' : c,
        }}
      >
        {tier}
      </span>
    </div>
  )
}

/**
 * Bespoke dark-cosmic vector silhouette & armor portrait for each of the 17 AETHER Evolution Forms (Lv.1–100).
 */
export function EvolutionFormPortrait({
  formId,
  size = 64,
  locked = false,
}: {
  formId: EvolutionFormId | string
  size?: number
  locked?: boolean
}) {
  const form = getEvolutionForm(formId)
  const v = form.visual3D
  const accent = v.accentHex
  const uid = `evo_${form.id}_${size}`

  const armorHex =
    form.id === 'initiate'
      ? '#4a453e'
      : form.id === 'initiate_hunter'
        ? '#543b27'
        : form.id === 'vanguard'
          ? '#334155'
          : form.id === 'arcane_knight'
            ? '#1d4ed8'
            : form.id === 'crusader'
              ? '#991b1b'
              : form.id === 'paladin'
                ? '#d97706'
                : form.id === 'celestial_warrior'
                  ? '#f8fafc'
                  : form.id === 'godslayer'
                    ? '#b91c1c'
                    : form.id === 'divine_emperor'
                      ? '#eab308'
                      : form.id === 'transcendent'
                        ? '#cbd5e1'
                        : form.id === 'aether_ascendant'
                          ? '#4c1d95'
                          : '#1e1633'

  const trimColor =
    form.id === 'celestial_warrior' || form.id === 'paladin' || form.id === 'divine_emperor' || form.id === 'godslayer'
      ? '#fde68a'
      : form.id === 'crusader'
        ? '#e2e8f0'
        : accent

  const hasHalo = v.headgearMode === 'solar_halo' || v.headgearMode === 'ascendant_crown_halo'
  const hasHorns = v.headgearMode === 'sovereign_horns' || form.stage >= 8
  const hasHood =
    v.headgearMode === 'ranger_hood' || v.headgearMode === 'shadow_cowl' || form.id === 'crusader'
  const isHuman = form.id === 'initiate'

  return (
    <div
      style={{
        width: size,
        height: Math.round(size * 1.12),
        borderRadius: Math.max(8, Math.round(size * 0.16)),
        background: `radial-gradient(95% 85% at 50% 28%, ${hexToRgbString(accent, v.auraIntensity >= 3 ? 0.38 : 0.2)} 0%, #0a0d17 72%, #05070c 100%)`,
        border: `1px solid ${hexToRgbString(accent, locked ? 0.24 : 0.55)}`,
        position: 'relative',
        overflow: 'hidden',
        flexShrink: 0,
        opacity: locked ? 0.78 : 1,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
      }}
    >
      <svg
        width="100%"
        height="100%"
        viewBox="0 0 80 92"
        aria-label={`${form.name} portrait`}
        style={{ display: 'block' }}
      >
        <defs>
          <radialGradient id={`${uid}_aura`} cx="50%" cy="42%" r="52%">
            <stop offset="0%" stopColor={accent} stopOpacity={0.14 + v.auraIntensity * 0.13} />
            <stop offset="100%" stopColor={accent} stopOpacity="0" />
          </radialGradient>
        </defs>

        {/* Volumetric Aura Backlight */}
        {v.auraIntensity > 0 && <circle cx="40" cy="44" r={22 + v.auraIntensity * 3.5} fill={`url(#${uid}_aura)`} />}

        {/* Astral Wing-Blades (Stages with 2, 4, or 6 wings) */}
        {v.wingBlades >= 2 && (
          <g stroke={accent} strokeWidth="1.3" fill={hexToRgbString(accent, 0.28)}>
            <polygon points="34,42 10,20 17,37" />
            <polygon points="46,42 70,20 63,37" />
          </g>
        )}
        {v.wingBlades >= 4 && (
          <g stroke={trimColor} strokeWidth="1.2" fill={hexToRgbString(accent, 0.36)}>
            <polygon points="33,48 6,38 16,50" />
            <polygon points="47,48 74,38 64,50" />
          </g>
        )}
        {v.wingBlades >= 6 && (
          <g stroke="#ffffff" strokeWidth="1.1" fill={hexToRgbString(accent, 0.45)}>
            <polygon points="34,54 10,60 21,64" />
            <polygon points="46,54 70,60 59,64" />
          </g>
        )}

        {/* Overhead Sovereign Halo (SSS & EX Ranks) */}
        {hasHalo && (
          <g>
            <ellipse
              cx="40"
              cy="12"
              rx="14"
              ry="4.2"
              fill="none"
              stroke={v.headgearMode === 'ascendant_crown_halo' ? '#fde68a' : accent}
              strokeWidth="2"
            />
            {v.headgearMode === 'ascendant_crown_halo' && (
              <polygon points="40,3 42,9 38,9" fill="#ffffff" />
            )}
          </g>
        )}

        {/* Flowing Cloak / Battle Mantle for Hunter & Armored Evolutions */}
        {!isHuman && (
          <path
            d="M25 38 L16 86 L40 80 L64 86 L55 38 Z"
            fill={form.stage >= 13 ? hexToRgbString(armorHex, 0.85) : '#12131f'}
            stroke={hexToRgbString(accent, 0.5)}
            strokeWidth="1"
          />
        )}

        {/* Pauldrons / Shoulders */}
        {isHuman ? (
          <path d="M24 44 C24 38 56 38 56 44 L58 76 L22 76 Z" fill={armorHex} stroke="#64748b" strokeWidth="0.9" />
        ) : (
          <>
            <polygon
              points="17,43 29,36 31,49 19,51"
              fill={armorHex}
              stroke={trimColor}
              strokeWidth="1.3"
            />
            <polygon
              points="63,43 51,36 49,49 61,51"
              fill={armorHex}
              stroke={trimColor}
              strokeWidth="1.3"
            />
            <path
              d="M27 39 L53 39 L49 74 L40 80 L31 74 Z"
              fill={armorHex}
              stroke={trimColor}
              strokeWidth="1.3"
            />
          </>
        )}

        {/* Chest Core / Civilian Shirt */}
        {isHuman ? (
          <path d="M35 40 L40 56 L45 40 Z" fill="#cbd5e1" />
        ) : (
          <polygon points="40,45 45,53 40,61 35,53" fill={accent} />
        )}

        {/* Head, Hair, Hood, Greathelm, or Horned Crown */}
        {isHuman ? (
          <>
            <circle cx="40" cy="25" r="9.5" fill="#d6a27e" />
            <path d="M30.5 23 C31 13 49 13 49.5 23 C46 18.5 34 18.5 30.5 23 Z" fill="#27201c" />
          </>
        ) : hasHood ? (
          <>
            <path d="M29 35 L32 16 L40 12 L48 16 L51 35 Z" fill={armorHex} stroke={trimColor} strokeWidth="1.2" />
            <path d="M33 34 L35 20 L40 17 L45 20 L47 34 Z" fill="#090a10" />
            <circle cx="37" cy="25" r="1.5" fill={accent} />
            <circle cx="43" cy="25" r="1.5" fill={accent} />
          </>
        ) : (
          <>
            <path d="M31 34 L31 18 L40 14 L49 18 L49 34 Z" fill={armorHex} stroke={trimColor} strokeWidth="1.3" />
            <rect x="34" y="23" width="12" height="3.2" rx="1.2" fill={accent} />
          </>
        )}

        {/* Sovereign Horns for High-Tier Abyssal / Ascendant Forms */}
        {hasHorns && !isHuman && (
          <g fill={trimColor}>
            <polygon points="31,21 23,9 28,24" />
            <polygon points="49,21 57,9 52,24" />
          </g>
        )}

        {/* Signature Weapon Accent */}
        {v.weaponMode === 'void_scythe' && (
          <path
            d="M58 84 L65 20 C52 14 42 18 35 26 C46 23 55 24 61 28"
            fill="none"
            stroke={accent}
            strokeWidth="2.4"
            strokeLinecap="round"
          />
        )}
        {!isHuman && v.weaponMode !== 'void_scythe' && (
          <line
            x1="60"
            y1="76"
            x2="68"
            y2="30"
            stroke={v.auraIntensity >= 2 ? accent : '#e2e8f0'}
            strokeWidth="2.2"
            strokeLinecap="round"
          />
        )}

        {/* Ground Pedestal Arc */}
        <ellipse cx="40" cy="87" rx="26" ry="3.2" fill="none" stroke={accent} strokeWidth="1.4" opacity="0.75" />
      </svg>
    </div>
  )
}
