import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { AetherIcon, type AetherIconName } from './AetherIcons.tsx'
import { AetherPageHeader } from './AetherUI.tsx'

type GuideTab = 'quickstart' | 'rpg' | 'system' | 'modules'

const ACTION_TO_UPGRADE: Array<{
  action: string
  where: string
  stat: string
  xp: string
  upgrade: string
  icon: AetherIconName
  route: string
}> = [
  {
    action: 'Complete Tasks',
    where: 'Home or Life → Tasks',
    stat: 'FOC (Focus)',
    xp: '+24 to +45 XP per task',
    upgrade: 'Forges & upgrades your 3D Mainhand Sword / Twin Runic Fangs (Tier 1 → Tier 4)',
    icon: 'tasks',
    route: '/aether/life',
  },
  {
    action: 'Check Off Daily Habits',
    where: 'Home or Life → Habits',
    stat: 'DEX (Consistency)',
    xp: '+25 XP per habit',
    upgrade: 'Unlocks & upgrades your 3D Offhand Crest Shield / Reverse-Grip Fang',
    icon: 'habits',
    route: '/aether/habits',
  },
  {
    action: 'Finish Workouts & Weigh-ins',
    where: 'AETHER Gym or Home → Weigh-in',
    stat: 'STR & VIT',
    xp: '+85+ XP per workout · +20 XP per weigh-in',
    upgrade: 'Tempers your 3D Armor Finish & broadens your hero’s skeletal physique',
    icon: 'gym',
    route: '/home',
  },
  {
    action: 'Run Focus Timer (+15m / 25m) & Goal Milestones',
    where: 'Home Focus Clock or Life → Goals',
    stat: 'FOC (Focus)',
    xp: '+20 XP per 15m sprint · +60 XP per milestone',
    upgrade: 'Unlocks your 3D Templar Greathelm, Tactical Visor, or Sovereign Halo Crown',
    icon: 'focus',
    route: '/aether/home',
  },
  {
    action: 'Log Study Sessions, Notes & Reflections',
    where: 'Learning or Home → Reflection',
    stat: 'INT & FOC',
    xp: '+25 XP per 30m study · +20 XP per reflection',
    upgrade: 'Summons up to 3 Orbiting 3D Arcane Knowledge Crystals around your hero',
    icon: 'learning',
    route: '/aether/learning',
  },
  {
    action: 'Log Meals & Tap +250ml Water',
    where: 'Home or Nutrition',
    stat: 'VIT (Vitality)',
    xp: '+15 to +52 XP/day (meals + protein hit + 1L/2L water)',
    upgrade: 'Clears your Daily Ration Directive, raises Life Score & unlocks Iron Shadow Buff',
    icon: 'nutrition',
    route: '/aether/nutrition',
  },
  {
    action: 'Log Spending, Pay Bills & Save Money',
    where: 'Home → Log Spend or Finance',
    stat: 'WLT (Wealth)',
    xp: '+18 XP daily log · +25 XP bill paid · +35 XP savings',
    upgrade: 'Updates real Liquid Balance & Net Worth + upgrades your 3D Sanctuary Pedestal',
    icon: 'finance',
    route: '/aether/finance',
  },
]

const MODULE_CARDS: Array<{
  title: string
  plainSummary: string
  bestTip: string
  icon: AetherIconName
  route: string
}> = [
  {
    title: 'Home Ground (The System)',
    plainSummary:
      'Your daily Solo Leveling command center. Shows your 3D RPG Hero, 6 Hunter Stats, 5 automatic Daily Directives, Dungeon Gates, Shadow Army, and 1-tap quick logging.',
    bestTip: 'Use the 6 quick keys (New Task, Train, Log Meal, Log Spend, Weigh-in, Reflection) to log anything in 3 seconds.',
    icon: 'home',
    route: '/aether/home',
  },
  {
    title: 'AETHER Gym (5,600+ Offline Exercises)',
    plainSummary:
      'Full workout tracker with custom routines, rest timers, set/rep/weight history, muscle heatmaps, and progressive overload — 100% offline.',
    bestTip: 'Every finished workout automatically syncs to your RPG character for big STR XP and Armor upgrades.',
    icon: 'gym',
    route: '/home',
  },
  {
    title: 'Life Workspace (Tasks, Habits, Goals & Calendar)',
    plainSummary:
      'All your to-dos, daily routines, big life goals, and schedule in one clean place.',
    bestTip: 'Link tasks or milestones to a Goal to turn that Goal into a Boss Dungeon Gate on Home.',
    icon: 'life',
    route: '/aether/life',
  },
  {
    title: 'Finance & Portfolio',
    plainSummary:
      'Tracks your real bank/cash balances, expenses, income, monthly budgets, upcoming bills, savings goals, debt, and investments (default INR ₹).',
    bestTip: 'Add your main bank/UPI account once — every logged expense or income updates your balance and Net Worth automatically.',
    icon: 'finance',
    route: '/aether/finance',
  },
  {
    title: 'Nutrition & Grocery',
    plainSummary:
      'Simple calorie, protein, carb, fat, water, saved-recipe, and grocery list tracker without needing any paid cloud food API.',
    bestTip: 'Hitting 90%+ of your daily protein target automatically awards a +25 VIT XP bonus.',
    icon: 'nutrition',
    route: '/aether/nutrition',
  },
  {
    title: 'Learning & Deep Work',
    plainSummary:
      'Track your subjects, courses, Pomodoro study sessions, study notes, and learning links/books.',
    bestTip: 'Logging study sessions awakens Tusk (INT Shadow) and summons glowing 3D relics around your hero.',
    icon: 'learning',
    route: '/aether/learning',
  },
  {
    title: 'Memories, Journey & Reflection',
    plainSummary:
      'Your private, offline journal for daily mood/energy reflections, ride logs, milestones, and local photo memories.',
    bestTip: 'A 30-second evening reflection clears Directive #5 and gives +20 FOC XP.',
    icon: 'memories',
    route: '/aether/memories',
  },
  {
    title: 'Personal Network',
    plainSummary:
      'Private contact organizer for close friends, family, mentors, and teams — with birthday reminders and follow-up nudges.',
    bestTip: 'Tap "Contacted Today" on anyone to log the catch-up and earn +15 DEX XP.',
    icon: 'network',
    route: '/aether/network',
  },
  {
    title: '3D Studio & Reward Vault',
    plainSummary:
      'Switch between 4 realistic 3D RPG classes (Paladin, Vanguard, Shadow Monarch, Crusader) and spend banked XP on real-life rewards you set for yourself.',
    bestTip: 'Banked XP spent in the Reward Vault never lowers your Character Level — your level only goes up!',
    icon: 'trophy',
    route: '/aether/rewards',
  },
  {
    title: 'Settings, Privacy & Offline Backup',
    plainSummary:
      'Customize themes (Obsidian Dark or Swiss Paper Daylight), 6 hardware accent finishes, PIN lock, rest days, and 1-click JSON/CSV backups.',
    bestTip: 'Your data lives privately on your own device — export a Master JSON Backup anytime to move between PC and phone.',
    icon: 'settings',
    route: '/aether/settings',
  },
]

export default function HowItWorksView() {
  const nav = useNavigate()
  const [tab, setTab] = useState<GuideTab>('quickstart')

  return (
    <div className="ae-page">
      <AetherPageHeader
        eyebrow="HUNTER FIELD MANUAL"
        title="How AETHER Works"
        subtitle="Everything is automatic — live your real day, and The System upgrades your stats, rank, and 3D hero."
        backTo="/aether/home"
        actions={
          <button type="button" className="ae-btn ae-btn-primary ae-btn-sm" onClick={() => nav('/aether/home')}>
            Go to Home Ground
          </button>
        }
      />

      {/* 4-STEP SEGMENTED NAVIGATION */}
      <div className="ae-seg-bar" style={{ marginBottom: 16 }}>
        {(
          [
            { id: 'quickstart', label: '1. Quick Start' },
            { id: 'rpg', label: '2. Auto-RPG Upgrades' },
            { id: 'system', label: '3. Solo Leveling System' },
            { id: 'modules', label: '4. All Modules' },
          ] as const
        ).map(item => (
          <button
            key={item.id}
            type="button"
            className={`ae-seg-btn ${tab === item.id ? 'active' : ''}`}
            onClick={() => setTab(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {tab === 'quickstart' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
          <div className="ae-card ae-card-hero">
            <div className="ae-mono" style={{ fontSize: '0.68rem', color: 'var(--ae-acc-ink)', fontWeight: 700 }}>
              [ THE 30-SECOND RULE ]
            </div>
            <h2 className="ae-num" style={{ fontSize: '1.24rem', margin: '6px 0 8px' }}>
              You never type fake XP. Every real action levels you up automatically.
            </h2>
            <p style={{ fontSize: '0.88rem', color: 'var(--ae-ink-2)', lineHeight: 1.55, margin: 0 }}>
              AETHER connects your real workouts, tasks, habits, meals, water, money, study sessions, and reflections
              into one private operating system. Whenever you log or finish anything, <strong>The System</strong>{' '}
              automatically calculates your XP, raises your 6 Hunter Stats, checks off your Daily Quests, pops up a
              live <code>[SYSTEM NOTIFICATION]</code>, and visibly upgrades your 3D RPG Hero&apos;s weapons, shields,
              armor, halo/helm, and orbiting crystals.
            </p>
          </div>

          <div className="ae-grid-3">
            <div className="ae-card">
              <span className="ae-badge ae-badge-acc">STEP 1 · MORNING</span>
              <h3 style={{ fontSize: '0.98rem', margin: '10px 0 6px' }}>Pick Your Hero &amp; Top 3</h3>
              <p style={{ fontSize: '0.81rem', color: 'var(--ae-ink-2)', lineHeight: 1.5, margin: 0 }}>
                On Home, pick your 3D class (<strong>Paladin, Vanguard, Shadow Monarch, or Crusader</strong>) and review
                your Top 3 focus tasks and 5 Daily System Directives.
              </p>
            </div>

            <div className="ae-card">
              <span className="ae-badge ae-badge-acc">STEP 2 · DURING THE DAY</span>
              <h3 style={{ fontSize: '0.98rem', margin: '10px 0 6px' }}>Log Actions in 1 Tap</h3>
              <p style={{ fontSize: '0.81rem', color: 'var(--ae-ink-2)', lineHeight: 1.5, margin: 0 }}>
                Tap <strong>+250ml</strong> for water, log meals, record spending, train in <strong>AETHER Gym</strong>,
                or run a <strong>15m/25m Focus Sprint</strong>. Watch your 3D Hero strike and gain stats live.
              </p>
            </div>

            <div className="ae-card">
              <span className="ae-badge ae-badge-green">STEP 3 · EVENING</span>
              <h3 style={{ fontSize: '0.98rem', margin: '10px 0 6px' }}>Claim +75 XP Clear Bonus</h3>
              <p style={{ fontSize: '0.81rem', color: 'var(--ae-ink-2)', lineHeight: 1.5, margin: 0 }}>
                Clear at least <strong>4 of the 5 Daily Directives</strong> (for example: 1 task, 1 habit/weigh-in, 1
                meal, and 1 expense or reflection) and The System automatically grants a <strong>+75 XP Clear Bonus</strong>!
              </p>
            </div>
          </div>

          <div className="ae-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
            <div>
              <div style={{ fontSize: '0.94rem', fontWeight: 650 }}>Pro Tip: Instant Keyboard &amp; Mobile Navigation</div>
              <div style={{ fontSize: '0.79rem', color: 'var(--ae-ink-2)', marginTop: 2 }}>
                Press <strong>Ctrl + K</strong> on PC (or tap the <strong>⌘</strong> button in the top-right corner on mobile)
                to jump to any screen or switch hardware colors in 1 second.
              </div>
            </div>
            <button type="button" className="ae-btn ae-btn-primary" onClick={() => setTab('rpg')}>
              See What Upgrades Your 3D Hero →
            </button>
          </div>
        </div>
      )}

      {tab === 'rpg' && (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
          <div className="ae-card-soft" style={{ padding: '12px 14px' }}>
            <div style={{ fontSize: '0.85rem', color: 'var(--ae-ink-2)' }}>
              Every piece of gear on your 3D character is earned through real-life consistency. You can also click{' '}
              <strong>Max Preview</strong> on the 3D stage anytime to preview how your hero will look at Tier 4!
            </div>
          </div>

          {ACTION_TO_UPGRADE.map(row => (
            <div key={row.action} className="ae-card" style={{ padding: '13px 16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12, flexWrap: 'wrap' }}>
                <div style={{ display: 'flex', gap: 12, alignItems: 'flex-start', flex: 1, minWidth: 240 }}>
                  <div className="ae-quick-icon" style={{ width: 36, height: 36, flexShrink: 0 }}>
                    <AetherIcon name={row.icon} size={18} />
                  </div>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <strong style={{ fontSize: '0.95rem' }}>{row.action}</strong>
                      <span className="ae-badge ae-badge-acc">{row.stat}</span>
                      <span className="ae-mono" style={{ fontSize: '0.7rem', color: 'var(--ae-green)' }}>
                        {row.xp}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.82rem', color: 'var(--ae-ink)', marginTop: 4, fontWeight: 500 }}>
                      3D Upgrade: {row.upgrade}
                    </div>
                    <div className="ae-mono" style={{ fontSize: '0.69rem', color: 'var(--ae-ink-2)', marginTop: 2 }}>
                      Where: {row.where}
                    </div>
                  </div>
                </div>
                <button type="button" className="ae-btn ae-btn-sm" onClick={() => nav(row.route)}>
                  Open
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {tab === 'system' && (
        <div className="ae-grid-2" style={{ gap: 12 }}>
          <div className="ae-card">
            <span className="ae-badge ae-badge-acc">1 · DAILY HUNTER DIRECTIVES</span>
            <h3 style={{ fontSize: '1rem', margin: '10px 0 6px' }}>5 Automatic Daily Quests</h3>
            <p style={{ fontSize: '0.82rem', color: 'var(--ae-ink-2)', lineHeight: 1.55, margin: 0 }}>
              Even if you haven&apos;t created custom tasks yet, The System gives you 5 core directives every morning:
              <strong> Execution, Conditioning, Vital Ration, Sovereign Capital, and Reflection/Study</strong>. Hit{' '}
              <strong>Execute</strong> next to any directive on Home to complete it right away. Clearing 4/5 unlocks an
              automatic <strong>+75 XP Clear Bonus</strong>.
            </p>
          </div>

          <div className="ae-card">
            <span className="ae-badge ae-badge-acc">2 · HUNTER RANKS</span>
            <h3 style={{ fontSize: '1rem', margin: '10px 0 6px' }}>E-Rank to Aether Monarch</h3>
            <p style={{ fontSize: '0.82rem', color: 'var(--ae-ink-2)', lineHeight: 1.55, margin: 0 }}>
              You start as an <strong>E-Rank Initiate (Lv. 1)</strong> and climb through <strong>D-Rank (Lv. 4)</strong>,{' '}
              <strong>C-Rank (Lv. 8)</strong>, <strong>B-Rank (Lv. 14)</strong>, <strong>A-Rank (Lv. 22)</strong>,{' '}
              <strong>S-Rank (Lv. 32)</strong>, <strong>SS-Rank (Lv. 45)</strong>, and{' '}
              <strong>Aether Monarch (Lv. 60)</strong>.
            </p>
          </div>

          <div className="ae-card">
            <span className="ae-badge ae-badge-acc">3 · DUNGEON GATES &amp; BOSS HP</span>
            <h3 style={{ fontSize: '1rem', margin: '10px 0 6px' }}>Turn Big Goals into Boss Raids</h3>
            <p style={{ fontSize: '0.82rem', color: 'var(--ae-ink-2)', lineHeight: 1.55, margin: 0 }}>
              Every active Goal, Weekly Workout Split, and Savings Target appears on Home as a ranked{' '}
              <strong>Dungeon Gate (B-Rank, A-Rank, S-Rank)</strong>. Completing milestones, workouts, and savings lowers
              the Boss HP from <strong>100% down to 0% (GATE CLEARED)</strong>!
            </p>
          </div>

          <div className="ae-card">
            <span className="ae-badge ae-badge-acc">4 · SHADOW EXTRACTION</span>
            <h3 style={{ fontSize: '1rem', margin: '10px 0 6px' }}>Awaken Your 6 Shadow Commanders</h3>
            <p style={{ fontSize: '0.82rem', color: 'var(--ae-ink-2)', lineHeight: 1.55, margin: 0 }}>
              Each of your 6 stats (<strong>STR, DEX, INT, VIT, WLT, FOC</strong>) starts at <strong>10</strong> and gains{' '}
              <strong>+1 stat point every 45 XP</strong> in that domain. Reaching <strong>11</strong> in a stat
              automatically extracts its Shadow Commander (<strong>Igris, Kaisel, Tusk, Iron, Jima, Beru</strong>) on
              your Home Ground!
            </p>
          </div>

          <div className="ae-card">
            <span className="ae-badge ae-badge-green">5 · HEALTHY REST &amp; STREAK FREEZES</span>
            <h3 style={{ fontSize: '1rem', margin: '10px 0 6px' }}>Never Punished for Legitimate Rest</h3>
            <p style={{ fontSize: '0.82rem', color: 'var(--ae-ink-2)', lineHeight: 1.55, margin: 0 }}>
              Need a recovery day or feeling sick? Open <strong>Settings → RPG System</strong> and tap{' '}
              <strong>Mark Today as Rest / Illness Day</strong> (plus Gentle/Generous Streak Freezes are on by default).
              The System protects your streak and blocks automatic missed-quest penalties.
            </p>
          </div>

          <div className="ae-card">
            <span className="ae-badge ae-badge-green">6 · REWARD VAULT</span>
            <h3 style={{ fontSize: '1rem', margin: '10px 0 6px' }}>Earn Real-Life Treats Guilt-Free</h3>
            <p style={{ fontSize: '0.82rem', color: 'var(--ae-ink-2)', lineHeight: 1.55, margin: 0 }}>
              Every XP point you earn goes into your <strong>XP Vault</strong>. Visit the <strong>Reward Vault</strong>{' '}
              to unlock real-life rewards (like a movie/gaming night, new gym gear, or a planned cheat meal milestone)
              without ever losing your character level.
            </p>
          </div>
        </div>
      )}

      {tab === 'modules' && (
        <div className="ae-grid-2" style={{ gap: 10 }}>
          {MODULE_CARDS.map(m => (
            <div key={m.title} className="ae-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: 10 }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 8 }}>
                  <div className="ae-quick-icon" style={{ width: 34, height: 34 }}>
                    <AetherIcon name={m.icon} size={17} />
                  </div>
                  <strong style={{ fontSize: '0.96rem' }}>{m.title}</strong>
                </div>
                <p style={{ fontSize: '0.81rem', color: 'var(--ae-ink-2)', lineHeight: 1.5, margin: '0 0 8px' }}>
                  {m.plainSummary}
                </p>
                <div className="ae-card-soft" style={{ padding: '7px 10px', fontSize: '0.75rem', color: 'var(--ae-ink)' }}>
                  <strong>Tip:</strong> {m.bestTip}
                </div>
              </div>
              <button type="button" className="ae-btn ae-btn-sm" onClick={() => nav(m.route)}>
                Open {m.title.split(' (')[0]}
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
