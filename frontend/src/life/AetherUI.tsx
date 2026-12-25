import { useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { createPortal } from 'react-dom'
import { useLocation, useNavigate } from 'react-router-dom'
import { AetherIcon, AetherLogoMark, type AetherIconName } from './AetherIcons.tsx'
import { useAetherStore } from '../database/useAetherStore.ts'
import { useStore } from '../store/useStore.js'
import { hashPinCode } from '../database/storage.ts'
import { computeRpgSummary } from '../database/rpgEngine.ts'
import { computeRpgGearProgression } from '../database/rpgLoadoutEngine.ts'
import { computeAllStreaks } from '../database/streakEngine.ts'
import { getTodayIso, type GymWorkoutSummary } from '../database/lifeScoreEngine.ts'
import type { AetherAccentPreset } from '../database/types.ts'

const ALL_SCREENS_MENU: Array<{
  title: string
  subtitle: string
  path: string
  icon: AetherIconName
  group: 'Core' | 'Domains' | 'Progression'
}> = [
  { title: 'Home', subtitle: 'Daily horizon, anchors, avatar & live telemetry', path: '/aether/home', icon: 'home', group: 'Core' },
  { title: 'AETHER Gym', subtitle: 'Workout sessions, routines & 5,600+ exercises', path: '/home', icon: 'gym', group: 'Core' },
  { title: 'Battle & Hunter Studio', subtitle: '1v1 QR Fighter Arena, 3D character evolutions & armory', path: '/aether/battle', icon: 'battle', group: 'Core' },
  { title: 'Life Workspace', subtitle: 'Tasks, habits, goals & unified agenda', path: '/aether/life', icon: 'life', group: 'Core' },
  { title: 'Finance & Capital', subtitle: 'Liquid accounts, net worth, bills & portfolio', path: '/aether/finance', icon: 'finance', group: 'Core' },
  { title: 'Nutrition & Fuel', subtitle: 'Calories, macros, recipes & grocery list', path: '/aether/nutrition', icon: 'nutrition', group: 'Domains' },
  { title: 'Learning & Focus', subtitle: 'Courses, Pomodoro sprints, notes & resources', path: '/aether/learning', icon: 'learning', group: 'Domains' },
  { title: 'Personal Network', subtitle: 'Inner circle, mentors, groups & follow-ups', path: '/aether/network', icon: 'network', group: 'Domains' },
  { title: 'Memories & Journal', subtitle: 'Photo vault, ride logs & private reflections', path: '/aether/memories', icon: 'memories', group: 'Domains' },
  { title: 'Unified Calendar', subtitle: 'Month, week & day schedule across all modules', path: '/aether/calendar', icon: 'calendar', group: 'Domains' },
  { title: 'Avatar & RPG Studio', subtitle: '3D physique rig, 6 attributes, skills & perks', path: '/aether/character', icon: 'shield', group: 'Progression' },
  { title: 'Quest Board', subtitle: 'Daily, weekly, main & milestone missions', path: '/aether/quests', icon: 'sparkles', group: 'Progression' },
  { title: 'Reward Vault', subtitle: 'Redeem banked XP & weight/streak milestones', path: '/aether/rewards', icon: 'trophy', group: 'Progression' },
  { title: 'Body & Longevity', subtitle: 'Weight trends, measurements & before/after slider', path: '/aether/body', icon: 'scale', group: 'Progression' },
  { title: 'Weekly Review', subtitle: '7-day execution score, wins & bottlenecks', path: '/aether/insights', icon: 'insights', group: 'Progression' },
  { title: 'How It Works', subtitle: 'Plain-English guide to automatic RPG leveling & modules', path: '/aether/guide', icon: 'learning', group: 'Core' },
  { title: 'Settings', subtitle: 'Finish presets, RPG weights, PIN lock & backups', path: '/aether/settings', icon: 'settings', group: 'Core' },
]

const QUICK_FINISHES: Array<{ key: AetherAccentPreset; label: string; color: string; gymKey: string }> = [
  { key: 'violet', label: 'Ember', color: '#f0643b', gymKey: 'orange' },
  { key: 'silver', label: 'Titanium', color: '#e6e3db', gymKey: 'teal' },
  { key: 'emerald', label: 'Jade', color: '#10b981', gymKey: 'lime' },
  { key: 'amber', label: 'Ochre', color: '#e59a23', gymKey: 'orange' },
  { key: 'electric', label: 'Cobalt', color: '#3b82f6', gymKey: 'sky' },
  { key: 'rose', label: 'Infrared', color: '#e11d48', gymKey: 'pink' },
]

export function AetherProfileSettingsButton() {
  const nav = useNavigate()
  const loc = useLocation()
  const active = loc.pathname === '/aether/settings'
  return (
    <button
      type="button"
      className="ae-icon-btn"
      aria-label="Profile & Settings"
      title="Profile & Settings"
      style={active ? { borderColor: 'var(--ae-acc)', color: 'var(--ae-acc-ink)' } : undefined}
      onClick={() => nav('/aether/settings')}
    >
      <AetherIcon name="settings" size={17} />
    </button>
  )
}

export function AetherThemeToggleButton() {
  const gymTheme = useStore((s: { S?: { theme?: string } }) => s.S?.theme || 'dark')
  const isLight = gymTheme === 'light'

  const toggle = () => {
    const next = isLight ? 'dark' : 'light'
    useStore.getState().update((s: Record<string, unknown>) => {
      s.theme = next
    })
  }

  return (
    <button
      type="button"
      className="ae-icon-btn"
      aria-label={isLight ? 'Switch to Obsidian dark mode' : 'Switch to Swiss Paper daylight mode'}
      title={isLight ? 'Switch to Dark Mode' : 'Switch to Daylight Mode'}
      onClick={toggle}
    >
      <AetherIcon name={isLight ? 'moon' : 'sun'} size={17} />
    </button>
  )
}

export function AetherScreenLauncherButton() {
  const nav = useNavigate()
  const loc = useLocation()
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const auraAccent = useAetherStore(s => s.db.profile.auraAccent)
  const updateProfile = useAetherStore(s => s.updateProfile)

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault()
        setQuery('')
        setOpen(v => !v)
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [])

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase()
    if (!q) return ALL_SCREENS_MENU
    return ALL_SCREENS_MENU.filter(
      s => s.title.toLowerCase().includes(q) || s.subtitle.toLowerCase().includes(q)
    )
  }, [query])

  const applyFinish = (preset: AetherAccentPreset, gymKey: string) => {
    updateProfile({ auraAccent: preset, customAccentHex: null })
    useStore.getState().update((s: Record<string, unknown>) => {
      s.accent = gymKey
    })
  }

  return (
    <>
      <button
        type="button"
        className="ae-icon-btn"
        aria-label="Quick Jump (Ctrl+K)"
        title="Quick Jump (Ctrl+K)"
        onClick={() => {
          setQuery('')
          setOpen(true)
        }}
      >
        <AetherIcon name="command" size={17} />
      </button>

      <AetherModal open={open} title="Quick Jump" onClose={() => setOpen(false)}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div style={{ position: 'relative' }}>
            <input
              className="ae-input"
              placeholder="Jump to any workspace (Finance, Habits, Gym, Quests...)"
              value={query}
              onChange={e => setQuery(e.target.value)}
              onKeyDown={e => {
                if (e.key === 'Enter' && filtered[0]) {
                  setOpen(false)
                  nav(filtered[0].path)
                }
              }}
            />
          </div>

          {/* Instant Hardware Finish Bar */}
          <div
            className="ae-card-soft"
            style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}
          >
            <span className="ae-mono" style={{ fontSize: '0.7rem', color: 'var(--ae-ink-2)' }}>
              Hardware Finish
            </span>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexWrap: 'wrap' }}>
              {QUICK_FINISHES.map(f => {
                const active = auraAccent === f.key
                return (
                  <button
                    key={f.key}
                    type="button"
                    onClick={() => applyFinish(f.key, f.gymKey)}
                    aria-label={`Set ${f.label} finish`}
                    title={f.label}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 5,
                      padding: '4px 8px',
                      borderRadius: 6,
                      border: `1px solid ${active ? 'var(--ae-ink)' : 'var(--ae-border-strong)'}`,
                      background: active ? 'var(--ae-key)' : 'transparent',
                      color: 'var(--ae-ink)',
                      fontSize: '0.71rem',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: '50%',
                        background: f.color,
                      }}
                    />
                    <span>{f.label}</span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="ae-grid-2" style={{ gap: 8 }}>
            {filtered.map(s => {
              const active = loc.pathname === s.path
              return (
                <button
                  key={s.path}
                  type="button"
                  className="ae-menu-row"
                  style={{
                    padding: '10px 12px',
                    borderColor: active ? 'var(--ae-acc-border)' : undefined,
                    background: active ? 'var(--ae-acc-soft)' : undefined,
                  }}
                  onClick={() => {
                    setOpen(false)
                    nav(s.path)
                  }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    <div className="ae-quick-icon" style={{ width: 32, height: 32 }}>
                      <AetherIcon name={s.icon} size={16} />
                    </div>
                    <div>
                      <div style={{ fontSize: '0.84rem', fontWeight: 650 }}>{s.title}</div>
                      <div style={{ fontSize: '0.71rem', color: 'var(--ae-ink-2)' }}>{s.subtitle}</div>
                    </div>
                  </div>
                </button>
              )
            })}
          </div>
        </div>
      </AetherModal>
    </>
  )
}

export function AetherPageHeader({
  eyebrow,
  title,
  subtitle,
  backTo,
  actions,
}: {
  eyebrow?: string
  title: string
  subtitle?: string
  backTo?: string
  actions?: ReactNode
}) {
  const nav = useNavigate()
  return (
    <header className="ae-topbar">
      <div style={{ display: 'flex', alignItems: 'flex-start', gap: 12 }}>
        {backTo ? (
          <button
            type="button"
            className="ae-icon-btn"
            onClick={() => nav(backTo)}
            aria-label="Go back"
          >
            <AetherIcon name="back" size={18} />
          </button>
        ) : (
          <AetherLogoMark size={34} />
        )}
        <div>
          {eyebrow && <div className="ae-eyebrow">{eyebrow}</div>}
          <h1 className="ae-title">{title}</h1>
          {subtitle && <div className="ae-subtitle">{subtitle}</div>}
        </div>
      </div>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
        {actions}
        <AetherThemeToggleButton />
        <AetherScreenLauncherButton />
        <AetherProfileSettingsButton />
      </div>
    </header>
  )
}

export function AetherModal({
  open,
  title,
  onClose,
  children,
}: {
  open: boolean
  title: string
  onClose: () => void
  children: ReactNode
}) {
  useEffect(() => {
    if (!open) return
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onEsc)
    return () => window.removeEventListener('keydown', onEsc)
  }, [open, onClose])

  if (!open) return null
  const modalNode = (
    <div
      className="ae-modal-backdrop"
      onMouseDown={e => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      <div className="ae-modal" role="dialog" aria-modal="true" aria-label={title}>
        <div className="ae-card-head" style={{ marginBottom: 16 }}>
          <h2 className="ae-card-title" style={{ fontSize: '1.08rem' }}>{title}</h2>
          <button type="button" className="ae-icon-btn" onClick={onClose} aria-label="Close modal">
            ✕
          </button>
        </div>
        {children}
      </div>
    </div>
  )
  return typeof document !== 'undefined' ? createPortal(modalNode, document.body) : modalNode
}

const BATTLE_PATHS = new Set(['/aether/battle', '/aether/character'])

const LIFE_MODULE_PATHS = new Set([
  '/aether/life',
  '/aether/quests',
  '/aether/rewards',
  '/aether/body',
  '/aether/health',
  '/aether/habits',
  '/aether/tasks',
  '/aether/goals',
  '/aether/nutrition',
  '/aether/learning',
  '/aether/journal',
  '/aether/memories',
  '/aether/network',
  '/aether/calendar',
  '/aether/focus',
  '/aether/insights',
  '/aether/guide',
])

interface SystemHudNotice {
  id: string
  headerTag: string
  xpDelta: number
  attribute: string
  headline: string
  subline: string | null
  isLevelUp: boolean
}

export function AetherSystemHudOverlay() {
  const db = useAetherStore(s => s.db)
  const gymWorkouts: GymWorkoutSummary[] = useStore(
    (s: { S?: { workouts?: GymWorkoutSummary[] } }) => s.S?.workouts ?? []
  )
  const todayIso = getTodayIso()
  const streaks = useMemo(() => computeAllStreaks(db, gymWorkouts, todayIso), [db, gymWorkouts, todayIso])
  const rpg = useMemo(
    () => computeRpgSummary(db, 0, streaks.overallDiscipline.current),
    [db, streaks.overallDiscipline.current]
  )
  const gear = useMemo(
    () => computeRpgGearProgression(db, gymWorkouts, streaks.overallDiscipline.current, rpg.levelInfo.level),
    [db, gymWorkouts, streaks.overallDiscipline.current, rpg.levelInfo.level]
  )

  const [notice, setNotice] = useState<SystemHudNotice | null>(null)
  const prevRef = useRef<{
    init: boolean
    ledgerLen: number
    topId: string | null
    level: number
    gearPower: number
  }>({
    init: false,
    ledgerLen: db.rpg.xpLedger.length,
    topId: db.rpg.xpLedger[0]?.id ?? null,
    level: rpg.levelInfo.level,
    gearPower: gear.totalGearPower,
  })

  useEffect(() => {
    const ledger = db.rpg.xpLedger
    const curLen = ledger.length
    const curTop = ledger[0]?.id ?? null
    const curLevel = rpg.levelInfo.level
    const curGearPower = gear.totalGearPower

    if (!prevRef.current.init) {
      prevRef.current = {
        init: true,
        ledgerLen: curLen,
        topId: curTop,
        level: curLevel,
        gearPower: curGearPower,
      }
      return
    }

    // If data was reset (curLen < prevRef.current.ledgerLen), re-baseline silently
    if (curLen < prevRef.current.ledgerLen) {
      prevRef.current = {
        init: true,
        ledgerLen: curLen,
        topId: curTop,
        level: curLevel,
        gearPower: curGearPower,
      }
      return
    }

    if (curLen > prevRef.current.ledgerLen && curTop && curTop !== prevRef.current.topId) {
      const addedCount = Math.min(6, curLen - prevRef.current.ledgerLen)
      const added = ledger.slice(0, addedCount)
      const totalDelta = added.reduce((s, e) => s + e.deltaXp, 0)
      const primary =
        added.find(e => e.category === 'system_bonus' || e.category === 'achievement') ??
        added.find(e => e.category !== 'quest') ??
        added[0]!
      const questBonus = added.find(e => e.category === 'quest' && e.id !== primary.id)
      const leveledUp = curLevel > prevRef.current.level
      const gearUp = curGearPower > prevRef.current.gearPower

      const extras: string[] = []
      if (leveledUp) extras.push(`AWAKENED TO LV. ${curLevel} (${rpg.levelInfo.rank.title})`)
      if (gearUp) extras.push(`3D Armory Power increased to +${curGearPower}`)
      if (questBonus) extras.push(questBonus.reason)

      setNotice({
        id: curTop,
        headerTag: leveledUp
          ? 'SYSTEM · LEVEL UP!'
          : gearUp
            ? 'SYSTEM · 3D ARMORY FORGED'
            : totalDelta < 0
              ? 'SYSTEM · PENALTY LOGGED'
              : 'SYSTEM NOTIFICATION',
        xpDelta: totalDelta,
        attribute: primary.attribute,
        headline: primary.reason,
        subline: extras.length > 0 ? extras.join(' · ') : null,
        isLevelUp: leveledUp || gearUp,
      })
    }

    prevRef.current = {
      init: true,
      ledgerLen: curLen,
      topId: curTop,
      level: curLevel,
      gearPower: curGearPower,
    }
  }, [db.rpg.xpLedger, rpg.levelInfo.level, rpg.levelInfo.rank.title, gear.totalGearPower])

  useEffect(() => {
    if (!notice) return
    const timer = window.setTimeout(() => setNotice(null), 4400)
    return () => window.clearTimeout(timer)
  }, [notice])

  if (!notice) return null

  const card = (
    <div
      data-testid="aether-system-toast"
      role="status"
      aria-live="polite"
      onClick={() => setNotice(null)}
      style={{
        position: 'fixed',
        bottom: 'calc(var(--sab, 0px) + 84px)',
        right: 14,
        zIndex: 9600,
        maxWidth: 'min(370px, calc(100vw - 28px))',
        padding: '11px 14px',
        borderRadius: 11,
        background: 'rgba(12, 13, 18, 0.96)',
        border: `1px solid ${notice.isLevelUp ? '#dfc496' : notice.xpDelta >= 0 ? 'var(--ae-acc)' : 'var(--ae-red)'}`,
        boxShadow: '0 14px 36px rgba(0, 0, 0, 0.65), inset 0 1px 0 rgba(255, 255, 255, 0.08)',
        color: '#f3f1ec',
        cursor: 'pointer',
        backdropFilter: 'blur(12px)',
      }}
    >
      <div
        className="ae-mono"
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 10,
          fontSize: '0.65rem',
          fontWeight: 700,
          letterSpacing: '0.08em',
          color: notice.isLevelUp ? '#dfc496' : notice.xpDelta >= 0 ? 'var(--ae-acc)' : 'var(--ae-red)',
          marginBottom: 5,
        }}
      >
        <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
          <span
            style={{
              width: 6,
              height: 6,
              borderRadius: '50%',
              background: notice.isLevelUp ? '#dfc496' : notice.xpDelta >= 0 ? 'var(--ae-acc)' : 'var(--ae-red)',
            }}
          />
          <span>[ {notice.headerTag} ]</span>
        </span>
        <span
          style={{
            padding: '1px 6px',
            borderRadius: 5,
            background: 'rgba(255,255,255,0.08)',
            color: '#f7f5f0',
          }}
        >
          {notice.xpDelta >= 0 ? `+${notice.xpDelta}` : notice.xpDelta} {notice.attribute} XP
        </span>
      </div>
      <div style={{ fontSize: '0.83rem', fontWeight: 650, lineHeight: 1.35 }}>{notice.headline}</div>
      {notice.subline && (
        <div
          className="ae-mono"
          style={{ fontSize: '0.68rem', color: '#dfc496', marginTop: 4, lineHeight: 1.35 }}
        >
          {notice.subline}
        </div>
      )}
    </div>
  )

  return typeof document !== 'undefined' ? createPortal(card, document.body) : card
}

export function isAetherRoute(pathname: string): boolean {
  return pathname.startsWith('/aether')
}

export function AetherBottomDock() {
  const loc = useLocation()
  const nav = useNavigate()
  const p = loc.pathname

  const activeSection: 'home' | 'gym' | 'battle' | 'life' | 'finance' | 'none' =
    p === '/aether/home'
      ? 'home'
      : BATTLE_PATHS.has(p)
        ? 'battle'
        : p === '/aether/finance'
          ? 'finance'
          : p === '/aether/settings'
            ? 'none'
            : LIFE_MODULE_PATHS.has(p)
              ? 'life'
              : 'gym'

  return (
    <>
      <AetherSystemHudOverlay />
      <nav className="ae-bottom-dock" aria-label="AETHER primary navigation">
        <div className="ae-dock-inner">
          <button
            type="button"
            className={`ae-dock-btn ${activeSection === 'home' ? 'active' : ''}`}
            aria-current={activeSection === 'home' ? 'page' : undefined}
            onClick={() => nav('/aether/home')}
          >
            <AetherIcon name="home" size={19} />
            <span>Home</span>
          </button>
          <button
            type="button"
            className={`ae-dock-btn ${activeSection === 'gym' ? 'active' : ''}`}
            aria-current={activeSection === 'gym' ? 'page' : undefined}
            onClick={() => nav('/home')}
          >
            <AetherIcon name="gym" size={19} />
            <span>Gym</span>
          </button>
          <button
            type="button"
            className={`ae-dock-btn ${activeSection === 'battle' ? 'active' : ''}`}
            aria-current={activeSection === 'battle' ? 'page' : undefined}
            onClick={() => nav('/aether/battle')}
          >
            <AetherIcon name="battle" size={19} />
            <span>Battle</span>
          </button>
          <button
            type="button"
            className={`ae-dock-btn ${activeSection === 'life' ? 'active' : ''}`}
            aria-current={activeSection === 'life' ? 'page' : undefined}
            onClick={() => nav('/aether/life')}
          >
            <AetherIcon name="life" size={19} />
            <span>Life</span>
          </button>
          <button
            type="button"
            className={`ae-dock-btn ${activeSection === 'finance' ? 'active' : ''}`}
            aria-current={activeSection === 'finance' ? 'page' : undefined}
            onClick={() => nav('/aether/finance')}
          >
            <AetherIcon name="finance" size={19} />
            <span>Finance</span>
          </button>
        </div>
      </nav>
    </>
  )
}

export function AetherGymSubBar({
  onStartWorkout,
  hasActiveWorkout,
}: {
  onStartWorkout: () => void
  hasActiveWorkout: boolean
}) {
  const loc = useLocation()
  const nav = useNavigate()
  const p = loc.pathname

  const pills: Array<{ label: string; path: string; match: (x: string) => boolean }> = [
    { label: 'Overview', path: '/home', match: x => x === '/home' },
    { label: 'Routines', path: '/plan', match: x => x.startsWith('/plan') },
    { label: 'Stats', path: '/stats', match: x => x === '/stats' || x === '/structural-balance' || x === '/tools' },
    { label: 'Exercises', path: '/library', match: x => x === '/library' || x === '/muscles' },
    { label: 'History', path: '/history', match: x => x === '/history' },
    { label: 'Body', path: '/measurements', match: x => x === '/measurements' || x === '/progress-photos' },
    { label: 'Gym Prefs', path: '/settings', match: x => x.startsWith('/settings') },
  ]

  return (
    <div className="ae-gym-subbar">
      <div className="ae-gym-subbar-inner">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexShrink: 0 }}>
          <AetherLogoMark size={24} />
          <span className="ae-mono" style={{ fontSize: '0.74rem', fontWeight: 700, letterSpacing: '0.05em' }}>
            AETHER GYM
          </span>
        </div>
        <div className="ae-gym-pills">
          {pills.map(item => (
            <button
              key={item.path}
              type="button"
              className={`ae-tab ${item.match(p) ? 'active' : ''}`}
              style={{ padding: '5px 10px', fontSize: '0.75rem', minHeight: 32 }}
              onClick={() => nav(item.path)}
            >
              {item.label}
            </button>
          ))}
          <button
            type="button"
            className="ae-btn ae-btn-primary ae-btn-sm"
            onClick={onStartWorkout}
          >
            <AetherIcon name="play" size={13} />
            <span>{hasActiveWorkout ? 'Resume' : 'Train'}</span>
          </button>
          <AetherProfileSettingsButton />
        </div>
      </div>
    </div>
  )
}

export function PinLockGate() {
  const locked = useAetherStore(s => s.locked)
  const pinHash = useAetherStore(s => s.db.profile.pinHash)
  const unlockApp = useAetherStore(s => s.unlockApp)
  const [pin, setPin] = useState('')
  const [error, setError] = useState('')

  if (!locked || !pinHash) return null

  const submitPin = async (candidate: string) => {
    const h = await hashPinCode(candidate)
    if (h === pinHash) {
      setPin('')
      setError('')
      unlockApp()
    } else {
      setError('Incorrect PIN. Check your code and try again.')
      setPin('')
    }
  }

  const pressDigit = (d: string) => {
    setError('')
    const next = (pin + d).slice(0, 6)
    setPin(next)
  }

  return (
    <div
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 99999,
        background: 'var(--ae-bg)',
        color: 'var(--ae-ink)',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        padding: 24,
      }}
    >
      <AetherLogoMark size={54} />
      <h1 className="ae-title" style={{ fontSize: '1.35rem', marginTop: 14, marginBottom: 4 }}>
        Vault Locked
      </h1>
      <div style={{ fontSize: '0.84rem', color: 'var(--ae-ink-2)', marginBottom: 24 }}>
        Enter your local PIN to unlock AETHER
      </div>

      <div style={{ display: 'flex', gap: 10, marginBottom: 14, minHeight: 18 }}>
        {Array.from({ length: Math.max(4, pin.length) }).map((_, idx) => (
          <div
            key={idx}
            style={{
              width: 11,
              height: 11,
              borderRadius: '50%',
              background: idx < pin.length ? 'var(--ae-acc)' : 'var(--ae-card-3)',
              border: '1px solid var(--ae-border-strong)',
              transition: 'background 120ms ease',
            }}
          />
        ))}
      </div>
      {error && <div style={{ color: 'var(--ae-red)', fontSize: '0.8rem', marginBottom: 12 }}>{error}</div>}

      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 68px)',
          gap: 10,
          marginTop: 8,
        }}
      >
        {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map(n => (
          <button
            key={n}
            type="button"
            className="ae-btn"
            style={{ height: 56, fontSize: '1.15rem', borderRadius: 12 }}
            onClick={() => pressDigit(n)}
          >
            {n}
          </button>
        ))}
        <button
          type="button"
          className="ae-btn"
          style={{ height: 56, fontSize: '0.82rem', borderRadius: 12 }}
          onClick={() => setPin(p => p.slice(0, -1))}
        >
          Del
        </button>
        <button
          type="button"
          className="ae-btn"
          style={{ height: 56, fontSize: '1.15rem', borderRadius: 12 }}
          onClick={() => pressDigit('0')}
        >
          0
        </button>
        <button
          type="button"
          className="ae-btn ae-btn-primary"
          style={{ height: 56, fontSize: '0.85rem', borderRadius: 12 }}
          onClick={() => void submitPin(pin)}
          disabled={pin.length < 4}
        >
          Unlock
        </button>
      </div>
    </div>
  )
}
