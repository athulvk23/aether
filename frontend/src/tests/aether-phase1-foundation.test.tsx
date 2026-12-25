// @vitest-environment happy-dom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { act } from 'react'
import { createRoot } from 'react-dom/client'
import { MemoryRouter } from 'react-router-dom'
import { hydrateStateWithDefaults, createInitialAetherState } from '../database/storage.ts'
import { useAetherStore } from '../database/useAetherStore.ts'
import { calibrateCharacterPhysique, computeBmi } from '../database/physiqueEngine.ts'
import { useStore } from '../store/useStore.js'
import { SeasonalLayer, SeasonDeco, openSeasonal } from '../components/Seasonal.jsx'
import CharacterHubView from '../life/CharacterHubView.tsx'

vi.setConfig({ testTimeout: 20000 })

describe('AETHER Phase 1 — Biometric Validation & Safe Seasonal Suppression', () => {
  beforeEach(async () => {
    ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
    localStorage.clear()
    await useAetherStore.getState().resetAetherData()
  })

  afterEach(() => {
    vi.useRealTimers()
    delete document.documentElement.dataset.season
    delete document.documentElement.dataset.xmCaps
    delete document.documentElement.dataset.xmTint
  })

  it('clamps character weight (25–350 kg) and height (100–250 cm) across store mutations', () => {
    const store = useAetherStore.getState()

    store.updateCharacter({ weightKg: 20000, heightCm: 999 })
    expect(useAetherStore.getState().db.character.weightKg).toBe(350)
    expect(useAetherStore.getState().db.character.heightCm).toBe(250)

    store.updateCharacter({ weightKg: 8, heightCm: 42 })
    expect(useAetherStore.getState().db.character.weightKg).toBe(25)
    expect(useAetherStore.getState().db.character.heightCm).toBe(100)

    store.updateCharacter({ weightKg: 25, heightCm: 100 })
    expect(useAetherStore.getState().db.character.weightKg).toBe(25)
    expect(useAetherStore.getState().db.character.heightCm).toBe(100)

    store.updateCharacter({ weightKg: 350, heightCm: 250 })
    expect(useAetherStore.getState().db.character.weightKg).toBe(350)
    expect(useAetherStore.getState().db.character.heightCm).toBe(250)
  })

  it('clamps saveBodyLog, logWeightKg, and approveStartingWeight within 25–350 kg', () => {
    const store = useAetherStore.getState()

    store.saveBodyLog({
      date: '2026-12-14',
      weightKg: 20000,
      bodyFatPct: null,
      waistCm: null,
      chestCm: null,
      armCm: null,
      thighCm: null,
      shoulderCm: null,
      sleepHours: null,
      frontPhotoId: null,
      sidePhotoId: null,
      backPhotoId: null,
      notes: 'outlier test',
    })
    expect(useAetherStore.getState().db.bodyLogs[0]?.weightKg).toBe(350)
    expect(useAetherStore.getState().db.character.weightKg).toBe(350)

    store.logWeightKg('2026-12-15', 10)
    expect(useAetherStore.getState().db.character.weightKg).toBe(25)

    store.approveStartingWeight(25)
    expect(useAetherStore.getState().db.character.startingWeightKg).toBe(25)

    store.approveStartingWeight(20000)
    expect(useAetherStore.getState().db.character.startingWeightKg).toBe(350)
  })

  it('sanitizes pre-existing out-of-range biometric records during state hydration without data loss', () => {
    const raw = createInitialAetherState()
    raw.character.weightKg = 20000
    raw.character.heightCm = 45
    raw.character.startingWeightKg = 9000
    raw.weightLogs = [{ date: '2026-12-10', weightKg: 20000, note: 'kept' }]

    const hydrated = hydrateStateWithDefaults(raw)
    expect(hydrated.character.weightKg).toBe(350)
    expect(hydrated.character.heightCm).toBe(100)
    expect(hydrated.character.startingWeightKg).toBe(350)
    expect(hydrated.weightLogs[0]?.weightKg).toBe(350)
    expect(hydrated.weightLogs[0]?.note).toBe('kept')

    const morph = calibrateCharacterPhysique(hydrated.character, hydrated.bodyLogs, [], 1, 0)
    expect(computeBmi(20000, 45)).toBe(computeBmi(350, 100))
    expect(Number.isFinite(morph.bmi)).toBe(true)
  })

  it('suppresses Christmas decorations and overlays in December while preserving Advent and Halloween', async () => {
    vi.useFakeTimers({ toFake: ['Date'], shouldAdvanceTime: true })
    vi.setSystemTime(new Date(2026, 11, 14, 12, 0, 0)) // 14 December 2026

    useStore.setState((s: { S?: Record<string, unknown> }) => ({
      ...s,
      S: {
        ...(s.S ?? {}),
        routines: [],
        workouts: [],
        bodyweight: [],
        seasonal: { christmas: 'auto', halloween: 'auto' },
      },
    }))

    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    const waitFor = async (check: () => boolean, maxLoops = 80) => {
      for (let i = 0; i < maxLoops; i++) {
        if (check()) return
        await act(async () => {
          await new Promise(r => setTimeout(r, 30))
        })
      }
    }

    try {
      // 1. December: decorative spots + SeasonalLayer with suppressChristmas must NOT render lights/snowman/snow/sleigh/snow-caps
      await act(async () => {
        root.render(
          <div>
            <SeasonalLayer suppressChristmas />
            <div data-testid="deco-spots">
              <SeasonDeco spot="header-bats" />
              <SeasonDeco spot="home-hero" />
              <SeasonDeco spot="home-streak" />
              <SeasonDeco spot="streak-flame" />
              <SeasonDeco spot="workout-hdr" workout />
            </div>
            <div data-testid="advent-spot">
              <SeasonDeco spot="home-advent" />
            </div>
          </div>
        )
      })
      await waitFor(() => host.querySelector('[data-advent-home]') !== null)

      const decoSpots = host.querySelector('[data-testid="deco-spots"]')!
      expect(decoSpots.innerHTML).toBe('')
      expect(host.querySelector('.xm-lights')).toBeNull()
      expect(host.querySelector('[data-snowman]')).toBeNull()
      expect(host.querySelector('.xm-snowfall')).toBeNull()
      expect(host.querySelector('.xm-flight')).toBeNull()
      expect(document.documentElement.dataset.xmCaps).toBeUndefined()

      // 2. Advent card & openSeasonal('christmas', 'advent') remain preserved in December (Dec 1–24)
      const adventSpot = host.querySelector('[data-testid="advent-spot"]')!
      expect(adventSpot.querySelector('[data-advent-home]')).not.toBeNull()
      expect(document.documentElement.dataset.season).toBe('christmas')
      expect(await openSeasonal('christmas', 'advent')).toBe(true)

      // 3. Halloween remains preserved in October
      vi.setSystemTime(new Date(2026, 9, 25, 12, 0, 0)) // 25 October 2026
      useStore.setState((s: { S?: Record<string, unknown> }) => ({
        ...s,
        S: { ...(s.S ?? {}), seasonal: { halloween: 'on', christmas: 'auto' } },
      }))
      await act(async () => {
        root.render(
          <div>
            <SeasonalLayer suppressChristmas />
            <div data-testid="hw-spot">
              <SeasonDeco spot="header-bats" />
            </div>
          </div>
        )
      })
      await waitFor(() => (host.querySelector('[data-testid="hw-spot"]')?.innerHTML.length ?? 0) > 0)
      expect(document.documentElement.dataset.season).toBe('halloween')
      expect(host.querySelector('[data-testid="hw-spot"]')!.innerHTML.length).toBeGreaterThan(0)
    } finally {
      act(() => root.unmount())
      host.remove()
    }
  })

  it('prevents out-of-bounds weight and height in CharacterHubView Physique Calibration UI', async () => {
    const host = document.createElement('div')
    document.body.appendChild(host)
    const root = createRoot(host)
    try {
      await act(async () => {
        root.render(
          <MemoryRouter>
            <CharacterHubView />
          </MemoryRouter>
        )
      })
      const physiqueTab = Array.from(host.querySelectorAll('button')).find(b =>
        b.textContent?.includes('Physique Calibration')
      )
      expect(physiqueTab).toBeDefined()
      await act(async () => {
        physiqueTab!.click()
      })

      const inputs = Array.from(host.querySelectorAll('input[type="number"]')) as HTMLInputElement[]
      const heightInput = inputs.find(i => i.min === '100' && i.max === '250')!
      const weightInput = inputs.find(i => i.min === '25' && i.max === '350')!
      expect(heightInput).toBeDefined()
      expect(weightInput).toBeDefined()

      const setInputValue = (el: HTMLInputElement, val: string) => {
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
        setter?.call(el, val)
        el.dispatchEvent(new Event('input', { bubbles: true }))
        el.dispatchEvent(new Event('change', { bubbles: true }))
      }

      await act(async () => {
        weightInput.focus()
        setInputValue(weightInput, '20000')
        weightInput.blur()
        heightInput.focus()
        setInputValue(heightInput, '40')
        heightInput.blur()
        heightInput.dispatchEvent(new FocusEvent('focusout', { bubbles: true }))
      })

      expect(useAetherStore.getState().db.character.weightKg).toBe(350)
      expect(useAetherStore.getState().db.character.heightCm).toBe(100)
      expect(host.textContent).toContain('Approve 350 kg Baseline')
      expect(host.textContent).not.toContain('Approve 20000 kg Baseline')
    } finally {
      act(() => root.unmount())
      host.remove()
    }
  })
})
