// @vitest-environment happy-dom
import { describe, it, expect, beforeEach } from 'vitest'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter, Route, Routes } from 'react-router-dom'
import {
  EVOLUTION_FORMS,
  EVOLUTION_RANKS,
  computeEvolutionFormStats,
  evaluateFormUnlockRequirements,
  getEvolutionForm,
  getRankForLevel100,
} from '../database/evolutionTree.ts'
import { computeRpgSummary, xpForLevelStart } from '../database/rpgEngine.ts'
import { useAetherStore } from '../database/useAetherStore.ts'
import DashboardView from '../life/DashboardView.tsx'
import BattleView from '../life/BattleView.tsx'

describe('AETHER GEM — 17-Form Character Evolution (Lv.1–100, E→EX) & Battle Centerpiece', () => {
  beforeEach(async () => {
    ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
    localStorage.clear()
    await useAetherStore.getState().resetAetherData()
  })

  it('defines all 17 exact evolution milestones (Lv.1–100) and all 9 ranks (E→EX) in a centralized typed config', () => {
    expect(EVOLUTION_RANKS.map(r => r.tier)).toEqual(['E', 'D', 'C', 'B', 'A', 'S', 'SS', 'SSS', 'EX'])

    const expectedMilestones: Array<[number, string, string]> = [
      [1, 'Normal Human', 'E'],
      [5, 'Initiate Hunter', 'D'],
      [8, 'Vanguard', 'D'],
      [12, 'Arcane Knight', 'C'],
      [14, 'Crusader', 'C'],
      [18, 'Paladin', 'B'],
      [22, 'Shadow Monarch', 'A'],
      [27, 'Dark Sovereign', 'A'],
      [32, 'Abyss Knight', 'S'],
      [38, 'Death Warden', 'S'],
      [45, 'Void Reaper', 'SS'],
      [52, 'Eternal Monarch', 'SS'],
      [60, 'Celestial Warrior', 'SSS'],
      [70, 'Godslayer', 'SSS'],
      [80, 'Divine Emperor', 'EX'],
      [90, 'Transcendent', 'EX'],
      [100, 'AETHER Ascendant', 'EX'],
    ]

    expect(EVOLUTION_FORMS).toHaveLength(17)
    EVOLUTION_FORMS.forEach((form, idx) => {
      const [expLv, expName, expRank] = expectedMilestones[idx]!
      expect(form.minLevel).toBe(expLv)
      expect(form.name).toBe(expName)
      expect(form.requiredRank).toBe(expRank)
      expect(getRankForLevel100(expLv).rank.tier).toBe(expRank)
    })

    // Verify monotonically increasing power & combat stats from Human -> AETHER Ascendant
    for (let i = 1; i < EVOLUTION_FORMS.length; i++) {
      expect(EVOLUTION_FORMS[i]!.baseBattlePower).toBeGreaterThan(EVOLUTION_FORMS[i - 1]!.baseBattlePower)
    }

    // Verify Level 100 cap in RPG summary while preserving existing XP ledger
    const store = useAetherStore.getState()
    store.mutateDb(d => {
      d.rpg.xpLedger.push({
        id: 'xp_massive',
        dedupeKey: 'test_lv100_cap',
        timestamp: Date.now(),
        date: '2026-12-15',
        deltaXp: xpForLevelStart(100) + 500_000,
        attribute: 'STR',
        sourceType: 'verified',
        category: 'workout',
        reason: 'Ascendant Mastery',
      })
    })
    const summary = computeRpgSummary(useAetherStore.getState().db)
    expect(summary.levelInfo.level).toBe(100)
    expect(summary.levelInfo.rank.tier).toBe('EX')

    const monarchForm = getEvolutionForm('shadow_rogue')
    const stats = computeEvolutionFormStats(monarchForm, summary)
    expect(stats.power).toBeGreaterThan(monarchForm.baseBattlePower)
    expect(stats.hpBonus).toBeGreaterThan(0)
    expect(stats.atkBonus).toBeGreaterThan(0)
    expect(stats.defBonus).toBeGreaterThan(0)
    expect(stats.agiBonus).toBeGreaterThan(0)

    const reqs = evaluateFormUnlockRequirements(monarchForm, useAetherStore.getState().db, 100, 'EX')
    expect(reqs.unlocked).toBe(true)
  })

  it('removes the heavy 3D character canvas from Home and renders a clean Home Character Progression Card linking to Battle', async () => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)

    try {
      await act(async () => {
        root.render(
          <MemoryRouter initialEntries={['/aether/home']}>
            <Routes>
              <Route path="/aether/home" element={<DashboardView />} />
              <Route path="/aether/battle" element={<BattleView />} />
            </Routes>
          </MemoryRouter>
        )
      })

      // Home must NOT mount the heavy 3D canvas stage directly anymore
      expect(host.querySelector('[data-testid="avatar-3d-stage"]')).toBeNull()
      expect(host.querySelector('[data-testid="avatar-fallback-stage"]')).toBeNull()

      // Home renders the sleek Character Progression Card with CTA to open Battle / Character Hub
      const progCard = host.querySelector('[data-testid="home-character-progression-card"]') as HTMLElement | null
      expect(progCard).not.toBeNull()
      expect(progCard?.textContent).toContain('Normal Human')
      expect(progCard?.textContent).toContain('Ascendant')

      await act(async () => {
        progCard!.click()
      })

      // Navigated directly into Battle Character Hub centerpiece
      expect(host.textContent).toContain('Evolution Tree')
      expect(host.querySelectorAll('[data-testid^="hub-form-card-"]').length).toBe(17)
    } finally {
      act(() => root.unmount())
      host.remove()
    }
  })

  it('renders Battle Character Hub, 17-Milestone Evolution Tree, and Character Detail screen with locked 3D previews and Prev/Next navigation', async () => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)

    try {
      await act(async () => {
        root.render(
          <MemoryRouter initialEntries={['/aether/battle']}>
            <Routes>
              <Route path="/aether/battle" element={<BattleView />} />
            </Routes>
          </MemoryRouter>
        )
      })

      // 1. Character Hub shows all 17 form cards and allows previewing locked forms without equipping them
      const cards = host.querySelectorAll('[data-testid^="hub-form-card-"]')
      expect(cards.length).toBe(17)

      const lockedMonarchCard = host.querySelector('[data-testid="hub-form-card-shadow_rogue"]') as HTMLButtonElement | null
      expect(lockedMonarchCard).not.toBeNull()
      await act(async () => {
        lockedMonarchCard!.click()
      })
      // Stored equipped class remains 'initiate' at Lv.1 even while previewing Shadow Monarch in 3D!
      expect(useAetherStore.getState().db.character.appearance.rpgClass).toBe('initiate')
      expect(host.textContent).toContain('Shadow Monarch')

      // 2. Open Evolution Tree CTA -> displays all 17 milestones & E..EX rank badges
      const openTreeBtn = host.querySelector('[data-testid="open-evolution-tree-btn"]') as HTMLButtonElement | null
      expect(openTreeBtn).not.toBeNull()
      await act(async () => {
        openTreeBtn!.click()
      })

      const treeNodes = host.querySelectorAll('[data-testid^="evo-tree-node-"]')
      expect(treeNodes.length).toBe(17)
      expect(host.textContent).toContain('AETHER Ascendant')
      expect(host.textContent).toContain('Divine Emperor')
      expect(host.textContent).toContain('Void Reaper')

      // 3. Click a locked milestone in Evolution Tree -> opens Character Detail / Preview screen
      const monarchTreeNode = host.querySelector('[data-testid="evo-tree-node-shadow_rogue"]') as HTMLButtonElement | null
      expect(monarchTreeNode).not.toBeNull()
      await act(async () => {
        monarchTreeNode!.click()
      })

      expect(host.querySelector('[data-testid="evolution-detail-screen"]')).not.toBeNull()
      expect(host.textContent).toContain('Unlock Requirement')
      expect(host.textContent).toContain('Reach Lv.22')

      // 4. Previous / Next Evolution navigation inside Character Detail
      const nextBtn = host.querySelector('[data-testid="evo-detail-next"]') as HTMLButtonElement | null
      const prevBtn = host.querySelector('[data-testid="evo-detail-prev"]') as HTMLButtonElement | null
      expect(nextBtn).not.toBeNull()
      expect(prevBtn).not.toBeNull()

      await act(async () => {
        nextBtn!.click()
      })
      expect(host.textContent).toContain('Dark Sovereign')
      expect(host.textContent).toContain('Reach Lv.27')

      await act(async () => {
        prevBtn!.click()
      })
      expect(host.textContent).toContain('Shadow Monarch')
    } finally {
      act(() => root.unmount())
      host.remove()
    }
  })
})
