import { useMemo, useState, type ChangeEvent } from 'react'
import { useNavigate } from 'react-router-dom'
import { useStore } from '../store/useStore.js'
import { useAetherStore, type AetherMasterBackup } from '../database/useAetherStore.ts'
import type { AetherAccentPreset, CurrencyCode, StreakFreezePolicy } from '../database/types.ts'
import { CURRENCIES } from '../database/financeEngine.ts'
import { computeRpgSummary, deriveCommanderSkillsAndPerks } from '../database/rpgEngine.ts'
import { computeRpgGearProgression } from '../database/rpgLoadoutEngine.ts'
import { computeAllStreaks } from '../database/streakEngine.ts'
import { exportTextFile, hashPinCode } from '../database/storage.ts'
import { computeLifeScore, getTodayIso, type GymWorkoutSummary } from '../database/lifeScoreEngine.ts'
import { AetherIcon, AetherLogoMark } from './AetherIcons.tsx'
import { AetherPageHeader } from './AetherUI.tsx'

const ACCENT_PRESETS: Array<{ key: AetherAccentPreset; label: string; swatch: string; gymKey: string }> = [
  { key: 'violet', label: 'Field Ember', swatch: '#f0643b', gymKey: 'orange' },
  { key: 'silver', label: 'Brushed Titanium', swatch: '#e6e3db', gymKey: 'teal' },
  { key: 'emerald', label: 'Botanical Jade', swatch: '#10b981', gymKey: 'lime' },
  { key: 'amber', label: 'Chronograph Ochre', swatch: '#e59a23', gymKey: 'orange' },
  { key: 'electric', label: 'Instrument Cobalt', swatch: '#3b82f6', gymKey: 'sky' },
  { key: 'rose', label: 'Infrared Signal', swatch: '#e11d48', gymKey: 'pink' },
]

export default function AetherSettingsView() {
  const nav = useNavigate()
  const db = useAetherStore(s => s.db)
  const updateProfile = useAetherStore(s => s.updateProfile)
  const updateXpConfig = useAetherStore(s => s.updateXpConfig)
  const updateStreakConfig = useAetherStore(s => s.updateStreakConfig)
  const toggleExcusedDate = useAetherStore(s => s.toggleExcusedDate)
  const lockAppNow = useAetherStore(s => s.lockAppNow)
  const buildMasterBackup = useAetherStore(s => s.buildMasterBackup)
  const restoreMasterBackup = useAetherStore(s => s.restoreMasterBackup)
  const exportCsvReport = useAetherStore(s => s.exportCsvReport)
  const resetAetherData = useAetherStore(s => s.resetAetherData)

  const gymTheme = useStore((s: { S: { theme?: string } }) => s.S?.theme || 'dark')
  const gymWorkouts: GymWorkoutSummary[] = useStore(
    (s: { S?: { workouts?: GymWorkoutSummary[] } }) => s.S?.workouts ?? []
  )

  const todayIso = getTodayIso()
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
  const gear = useMemo(
    () => computeRpgGearProgression(db, gymWorkouts, streaks.overallDiscipline.current, rpg.levelInfo.level),
    [db, gymWorkouts, streaks.overallDiscipline.current, rpg.levelInfo.level]
  )
  const totalPower = rpg.levelInfo.powerScore + gear.totalGearPower

  const [openSection, setOpenSection] = useState<
    'appearance' | 'rpg' | 'modules' | 'integrations' | 'privacy' | 'backup' | 'about'
  >('appearance')
  const [pinInput, setPinInput] = useState('')
  const [statusBanner, setStatusBanner] = useState('')
  const isRestToday = db.rpg.streakConfig.excusedDates.includes(todayIso)

  const setUnifiedTheme = (theme: 'dark' | 'light' | 'system') => {
    useStore.getState().update((s: Record<string, unknown>) => {
      s.theme = theme
    })
  }

  const setUnifiedAccent = (preset: AetherAccentPreset) => {
    updateProfile({ auraAccent: preset, customAccentHex: null })
    const found = ACCENT_PRESETS.find(p => p.key === preset)
    if (found) {
      useStore.getState().update((s: Record<string, unknown>) => {
        s.accent = found.gymKey
      })
    }
  }

  const scheduleBriefingNotification = async (timeStr: string) => {
    updateProfile({ dailyBriefingTime: timeStr, notificationsEnabled: true })
    try {
      if (import.meta.env.VITE_MOBILE === '1') {
        const { LocalNotifications } = await import('@capacitor/local-notifications')
        await LocalNotifications.requestPermissions()
        const parts = timeStr.split(':').map(Number)
        const hour = parts[0] ?? 7
        const minute = parts[1] ?? 0
        await LocalNotifications.schedule({
          notifications: [
            {
              id: 88001,
              title: 'AETHER — Daily Command Briefing',
              body: 'Review your Daily Quests, Top 3 priorities, and scheduled workout.',
              schedule: { on: { hour, minute }, allowWhileIdle: true },
            },
          ],
        })
      } else if (typeof Notification !== 'undefined' && Notification.permission === 'default') {
        await Notification.requestPermission()
      }
      setStatusBanner(`Daily briefing set to ${timeStr}.`)
    } catch {
      setStatusBanner(`Saved briefing time (${timeStr}) locally.`)
    }
  }

  const saveNewPin = async () => {
    const clean = pinInput.trim()
    if (!/^\d{4,6}$/.test(clean)) {
      setStatusBanner('PIN must be 4 to 6 digits.')
      return
    }
    const hashed = await hashPinCode(clean)
    updateProfile({ pinHash: hashed, lockEnabled: true })
    setPinInput('')
    setStatusBanner('Local SHA-256 Vault Lock PIN enabled.')
  }

  const handleExportMasterBackup = async () => {
    const gymState = useStore.getState().S
    const backup = await buildMasterBackup(gymState)
    await exportTextFile(
      `aether-master-backup-${todayIso}.json`,
      JSON.stringify(backup, null, 2),
      'application/json'
    )
    setStatusBanner('Full JSON Master Backup exported (Life OS + RPG + Finance + Protected Gym + Photos).')
  }

  const handleImportBackup = async (e: ChangeEvent<HTMLInputElement>) => {
    const inputEl = e.currentTarget
    const file = inputEl.files?.[0]
    if (!file) return
    try {
      const text = await file.text()
      const parsed = JSON.parse(text) as AetherMasterBackup
      await restoreMasterBackup(parsed)
      if (parsed.openGym && typeof parsed.openGym === 'object') {
        useStore.getState().importBackup(parsed.openGym)
      }
      setStatusBanner('Master backup validated, migrated, and restored successfully!')
    } catch (err) {
      setStatusBanner(`Restore failed: ${err instanceof Error ? err.message : 'Invalid JSON backup'}`)
    } finally {
      try {
        inputEl.value = ''
      } catch {
        // Ignore reset on detached synthetic file input
      }
    }
  }

  const w = db.profile.lifeScoreWeights
  const weightSum = w.habits + w.tasks + w.fitness + w.learning + w.finance + w.goals
  const enabledMods = db.profile.enabledModules ?? {}

  const menuRows = [
    {
      id: 'appearance',
      title: 'Appearance & Identity',
      subtitle: 'Obsidian Field & Swiss Paper modes, hardware finishes, currency & identity',
      icon: 'sparkles' as const,
    },
    {
      id: 'rpg',
      title: 'RPG System & Life Score',
      subtitle: 'XP rules, daily XP cap, streak freezes & Life Score weights',
      icon: 'shield' as const,
    },
    {
      id: 'modules',
      title: 'Modules',
      subtitle: 'Enable, disable, and customize Life OS modules',
      icon: 'life' as const,
    },
    {
      id: 'integrations',
      title: 'Integrations & Notifications',
      subtitle: 'Protected AETHER Gym settings, Health Connect & briefing reminders',
      icon: 'gym' as const,
    },
    {
      id: 'privacy',
      title: 'Privacy & Vault Lock',
      subtitle: 'Local SHA-256 PIN lock & zero-cloud data guarantee',
      icon: 'lock' as const,
    },
    {
      id: 'backup',
      title: 'Data & Backup',
      subtitle: 'Full JSON backup, validated restore & 6 CSV exports',
      icon: 'download' as const,
    },
    {
      id: 'about',
      title: 'About',
      subtitle: 'v2.4.0 · AETHER — Life OS (Obsidian Field Edition)',
      icon: 'star' as const,
    },
  ] as const

  return (
    <div className="ae-page">
      <AetherPageHeader
        eyebrow="PREFERENCES & DATA SOVEREIGNTY"
        title="Settings"
        subtitle="Hardware finishes, daylight/dark modes, RPG weights, PIN vault, and local backups."
        backTo="/aether/home"
        actions={
          <button type="button" className="ae-btn ae-btn-sm" onClick={() => nav('/aether/guide')}>
            How It Works
          </button>
        }
      />

      {statusBanner && (
        <div
          className="ae-card"
          style={{
            marginBottom: 12,
            borderColor: 'var(--ae-acc-border)',
            background: 'var(--ae-acc-soft)',
            fontSize: '0.84rem',
            fontWeight: 600,
          }}
        >
          {statusBanner}
        </div>
      )}

      {/* SCREEN 10 — TOP COMMANDER IDENTITY CARD */}
      <button
        type="button"
        className="ae-menu-row"
        style={{ marginBottom: 14, padding: '14px 16px', background: 'var(--ae-card-2)' }}
        onClick={() => nav('/aether/character')}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 14 }}>
          <AetherLogoMark size={46} />
          <div>
            <div style={{ fontSize: '1.08rem', fontWeight: 750 }}>
              {db.character.displayName || db.profile.name}
            </div>
            <div style={{ fontSize: '0.78rem', color: 'var(--ae-ink-2)', marginTop: 2 }}>
              Lv. {rpg.levelInfo.level} · {commanderMeta.silverRankDivision} · Power {totalPower}
            </div>
          </div>
        </div>
        <AetherIcon name="chevronRight" size={18} style={{ color: 'var(--ae-ink-2)' }} />
      </button>

      {/* SCREEN 10 — SILVER COSMIC MENU ROWS + ACTIVE PANEL */}
      <div className="ae-grid-2" style={{ alignItems: 'start' }}>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          {menuRows.map(row => {
            const active = openSection === row.id
            return (
              <button
                key={row.id}
                type="button"
                className="ae-menu-row"
                style={{
                  borderColor: active ? 'var(--ae-acc-border)' : undefined,
                  background: active ? 'var(--ae-acc-soft)' : undefined,
                }}
                onClick={() => setOpenSection(row.id)}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <div className="ae-quick-icon">
                    <AetherIcon name={row.icon} size={17} />
                  </div>
                  <div>
                    <div style={{ fontSize: '0.91rem', fontWeight: 650 }}>{row.title}</div>
                    <div style={{ fontSize: '0.73rem', color: 'var(--ae-ink-2)' }}>{row.subtitle}</div>
                  </div>
                </div>
                <AetherIcon name="chevronRight" size={17} style={{ color: 'var(--ae-ink-2)' }} />
              </button>
            )
          })}
        </div>

        {/* DETAIL CONFIGURATION PANEL */}
        <div className="ae-card">
          {openSection === 'appearance' && (
            <div>
              <h2 className="ae-card-title" style={{ marginBottom: 12 }}>Appearance &amp; Identity</h2>
              <div className="ae-field">
                <label className="ae-field-label">Commander Display Name</label>
                <input
                  className="ae-input"
                  value={db.profile.name}
                  onChange={e => updateProfile({ name: e.target.value })}
                />
              </div>
              <div className="ae-field">
                <label className="ae-field-label">Default Currency</label>
                <select
                  className="ae-select"
                  value={db.profile.currency}
                  onChange={e => updateProfile({ currency: e.target.value as CurrencyCode })}
                >
                  {Object.values(CURRENCIES).map(c => (
                    <option key={c.code} value={c.code}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div className="ae-field">
                <label className="ae-field-label">Theme Mode</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  {(['dark', 'light', 'system'] as const).map(th => (
                    <button
                      key={th}
                      type="button"
                      className={`ae-btn ae-btn-sm ${gymTheme === th ? 'ae-btn-primary' : ''}`}
                      onClick={() => setUnifiedTheme(th)}
                      style={{ textTransform: 'capitalize', flex: 1 }}
                    >
                      {th}
                    </button>
                  ))}
                </div>
              </div>
              <div className="ae-field">
                <label className="ae-field-label">Hardware Finish</label>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 8 }}>
                  {ACCENT_PRESETS.map(p => (
                    <button
                      key={p.key}
                      type="button"
                      className={`ae-btn ae-btn-sm ${db.profile.auraAccent === p.key ? 'ae-btn-soft' : ''}`}
                      onClick={() => setUnifiedAccent(p.key)}
                    >
                      <span style={{ width: 10, height: 10, borderRadius: '50%', background: p.swatch }} />
                      <span>{p.label}</span>
                    </button>
                  ))}
                </div>
              </div>
              <button type="button" className="ae-btn ae-btn-primary" style={{ width: '100%', marginTop: 6 }} onClick={() => nav('/aether/character')}>
                Open 3D Avatar Studio
              </button>
            </div>
          )}

          {openSection === 'rpg' && (
            <div>
              <h2 className="ae-card-title" style={{ marginBottom: 12 }}>RPG System &amp; Life Score Formula</h2>
              <div className="ae-field">
                <label className="ae-field-label">Streak Freeze Policy</label>
                <select
                  className="ae-select"
                  value={db.rpg.streakConfig.policy}
                  onChange={e => updateStreakConfig({ policy: e.target.value as StreakFreezePolicy })}
                >
                  <option value="none">Strict (0 freeze days)</option>
                  <option value="gentle">Gentle (1 single-day buffer)</option>
                  <option value="generous">Generous (Up to 2 buffer days)</option>
                </select>
              </div>

              <div className="ae-grid-2" style={{ gap: 8 }}>
                <label className="ae-field">
                  <span>Daily XP Cap</span>
                  <input
                    type="number"
                    className="ae-input"
                    value={db.rpg.xpConfig.dailyXpCap}
                    onChange={e => updateXpConfig({ dailyXpCap: Math.max(100, Number(e.target.value) || 650) })}
                  />
                </label>
                <label className="ae-field">
                  <span>Workout Base XP</span>
                  <input
                    type="number"
                    className="ae-input"
                    value={db.rpg.xpConfig.workoutBaseXp}
                    onChange={e => updateXpConfig({ workoutBaseXp: Math.max(20, Number(e.target.value) || 85) })}
                  />
                </label>
              </div>

              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.82rem', marginBottom: 10 }}>
                <input
                  type="checkbox"
                  checked={db.rpg.xpConfig.negativeXpEnabled}
                  onChange={e => updateXpConfig({ negativeXpEnabled: e.target.checked })}
                />
                <span>Enable Negative XP accountability</span>
              </label>

              <button
                type="button"
                className={`ae-btn ae-btn-sm ${isRestToday ? 'ae-btn-primary' : ''}`}
                style={{ marginBottom: 14 }}
                onClick={() => toggleExcusedDate(todayIso)}
              >
                {isRestToday ? '✓ Today Marked Rest / Illness' : 'Mark Today Rest / Illness Day'}
              </button>

              <div style={{ borderTop: '1px solid var(--ae-border)', paddingTop: 12 }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 8 }}>
                  <strong style={{ fontSize: '0.86rem' }}>Life Score Weights</strong>
                  <span className="ae-badge">{weightSum} raw pts → 100</span>
                </div>
                {(
                  [
                    ['habits', 'Habits'],
                    ['tasks', 'Tasks'],
                    ['fitness', 'Fitness & Nutrition'],
                    ['learning', 'Learning'],
                    ['finance', 'Finance'],
                    ['goals', 'Goals'],
                  ] as const
                ).map(([key, label]) => (
                  <div key={key} style={{ marginBottom: 6 }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.76rem' }}>
                      <span>{label}</span>
                      <strong>{w[key]}</strong>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={50}
                      step={5}
                      style={{ width: '100%' }}
                      value={w[key]}
                      onChange={e =>
                        updateProfile({
                          lifeScoreWeights: { ...w, [key]: Number(e.target.value) },
                        })
                      }
                    />
                  </div>
                ))}
              </div>
            </div>
          )}

          {openSection === 'modules' && (
            <div>
              <h2 className="ae-card-title" style={{ marginBottom: 8 }}>Life OS Modules</h2>
              <p style={{ fontSize: '0.78rem', color: 'var(--ae-ink-2)', marginTop: 0, marginBottom: 12 }}>
                Toggle shortcuts on the Life workspace. Disabling a module never deletes your underlying local data.
              </p>
              {(
                [
                  ['rpg', 'Commander RPG, Quests & Body Progress'],
                  ['nutrition', 'Nutrition, Recipes & Grocery'],
                  ['learning', 'Learning, Courses & Resources'],
                  ['network', 'Personal Network & Groups'],
                  ['memories', 'Memories, Journey & Journal'],
                ] as const
              ).map(([modKey, label]) => {
                const isEnabled = enabledMods[modKey] !== false
                return (
                  <label key={modKey} className="ae-row" style={{ cursor: 'pointer' }}>
                    <span style={{ fontSize: '0.86rem', fontWeight: 600 }}>{label}</span>
                    <input
                      type="checkbox"
                      checked={isEnabled}
                      onChange={e =>
                        updateProfile({
                          enabledModules: { ...enabledMods, [modKey]: e.target.checked },
                        })
                      }
                    />
                  </label>
                )
              })}
            </div>
          )}

          {openSection === 'integrations' && (
            <div>
              <h2 className="ae-card-title" style={{ marginBottom: 10 }}>Integrations &amp; Notifications</h2>
              <div className="ae-field">
                <label className="ae-field-label">Daily Morning Command Briefing</label>
                <input
                  className="ae-input"
                  type="time"
                  value={db.profile.dailyBriefingTime}
                  onChange={e => void scheduleBriefingNotification(e.target.value)}
                />
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: '0.83rem', marginBottom: 14 }}>
                <input
                  type="checkbox"
                  checked={db.profile.hydrationReminder}
                  onChange={e => updateProfile({ hydrationReminder: e.target.checked })}
                />
                <span>Hydration &amp; Scheduled Habit Reminders</span>
              </label>

              <div className="ae-card-soft">
                <div style={{ fontWeight: 650, fontSize: '0.86rem', marginBottom: 4 }}>
                  Protected AETHER Gym Engine Settings
                </div>
                <div style={{ fontSize: '0.76rem', color: 'var(--ae-ink-2)', marginBottom: 10 }}>
                  Configure kg/lb units, barbell plates, Health Connect, Strava/Hevy workout imports, and rest timers directly inside the protected OpenGym settings screen.
                </div>
                <button type="button" className="ae-btn ae-btn-primary ae-btn-sm" onClick={() => nav('/settings')}>
                  Open AETHER Gym Settings →
                </button>
              </div>
            </div>
          )}

          {openSection === 'privacy' && (
            <div>
              <h2 className="ae-card-title" style={{ marginBottom: 8 }}>Privacy &amp; Local Vault Lock</h2>
              <p style={{ fontSize: '0.79rem', color: 'var(--ae-ink-2)', marginTop: 0, marginBottom: 12 }}>
                100% local-first architecture (`localStorage` + IndexedDB `AetherLifeVault` + native Android storage). Zero telemetry, zero external servers.
              </p>
              <div style={{ display: 'flex', gap: 8, marginBottom: 10 }}>
                <input
                  className="ae-input"
                  type="password"
                  inputMode="numeric"
                  maxLength={6}
                  placeholder="4–6 digit PIN"
                  value={pinInput}
                  onChange={e => setPinInput(e.target.value)}
                />
                <button type="button" className="ae-btn ae-btn-primary" onClick={() => void saveNewPin()}>
                  Set PIN
                </button>
              </div>
              {db.profile.pinHash && (
                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button type="button" className="ae-btn ae-btn-sm ae-btn-soft" onClick={lockAppNow}>
                    Lock Vault Now
                  </button>
                  <button
                    type="button"
                    className="ae-btn ae-btn-sm"
                    onClick={() => updateProfile({ lockEnabled: !db.profile.lockEnabled })}
                  >
                    {db.profile.lockEnabled ? 'Disable Launch Lock' : 'Enable Launch Lock'}
                  </button>
                  <button
                    type="button"
                    className="ae-btn ae-btn-sm ae-btn-danger"
                    onClick={() => updateProfile({ pinHash: null, lockEnabled: false })}
                  >
                    Remove PIN
                  </button>
                </div>
              )}
            </div>
          )}

          {openSection === 'backup' && (
            <div>
              <h2 className="ae-card-title" style={{ marginBottom: 10 }}>Data &amp; Sovereign Backup</h2>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginBottom: 12 }}>
                <button type="button" className="ae-btn ae-btn-primary" onClick={() => void handleExportMasterBackup()}>
                  <AetherIcon name="download" size={15} /> Export Full Backup (.JSON)
                </button>
                <label className="ae-btn" style={{ cursor: 'pointer' }}>
                  <AetherIcon name="upload" size={15} /> Restore Backup (.JSON)
                  <input
                    type="file"
                    accept=".json,application/json"
                    style={{ display: 'none' }}
                    onChange={e => void handleImportBackup(e)}
                  />
                </label>
              </div>

              <div className="ae-field-label" style={{ marginBottom: 6 }}>Domain CSV Exports</div>
              <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap', marginBottom: 16 }}>
                {(['finance', 'wealth', 'body', 'habits', 'tasks', 'nutrition'] as const).map(k => (
                  <button key={k} type="button" className="ae-btn ae-btn-sm" onClick={() => void exportCsvReport(k)}>
                    {k.toUpperCase()} CSV
                  </button>
                ))}
              </div>

              <button
                type="button"
                className="ae-btn ae-btn-sm ae-btn-danger"
                onClick={() => {
                  if (window.confirm('Reset AETHER Life OS data on this device? Export a JSON backup first if needed.')) {
                    void resetAetherData()
                    setStatusBanner('AETHER Life OS reset to clean state.')
                  }
                }}
              >
                Reset AETHER Life Data
              </button>
            </div>
          )}

          {openSection === 'about' && (
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: 14, marginBottom: 12 }}>
                <AetherLogoMark size={52} />
                <div>
                  <div style={{ fontWeight: 750, fontSize: '1.12rem' }} className="ae-title-silver">
                    AETHER — Life OS v2.4.0
                  </div>
                  <div style={{ fontSize: '0.8rem', color: 'var(--ae-ink-2)' }}>
                    Silver Cosmic Edition · Build your life. Elevate your aura.
                  </div>
                </div>
              </div>
              <p style={{ fontSize: '0.81rem', color: 'var(--ae-ink-2)', lineHeight: 1.55, margin: 0 }}>
                Unified Personal Operating System combining 3D RPG progression, Financial &amp; Personal Intelligence, Life management, and the protected open-source <strong>openGym</strong> workout engine (© Duarte Santos &amp; contributors, licensed under <strong>GNU AGPL-3.0-or-later</strong>; exercise media per `NOTICE.md`). Built for Windows PC &amp; Android (`com.aether.lifeos`).
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
