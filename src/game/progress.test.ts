import { describe, it, expect } from 'vitest'
import {
  loadProgress,
  saveProgress,
  mergeResult,
  readTheme,
  writeTheme,
  PROGRESS_KEY,
  THEME_KEY,
} from './progress'
import type { Progress } from './progress'
import type { LevelResult } from './scoring'

function fakeStorage(initial: Record<string, string> = {}): Storage {
  const map = new Map(Object.entries(initial))
  return {
    get length() {
      return map.size
    },
    clear: () => map.clear(),
    getItem: key => map.get(key) ?? null,
    key: index => Array.from(map.keys())[index] ?? null,
    removeItem: key => {
      map.delete(key)
    },
    setItem: (key, value) => {
      map.set(key, value)
    },
  }
}

const empty: Progress = { version: 1, levels: {} }

describe('loadProgress', () => {
  it('returns clean progress when nothing is stored', () => {
    expect(loadProgress(fakeStorage())).toEqual(empty)
  })

  it('recovers from corrupt storage', () => {
    expect(loadProgress(fakeStorage({ [PROGRESS_KEY]: '{not json' }))).toEqual(empty)
  })

  it('ignores progress from an unknown version', () => {
    expect(loadProgress(fakeStorage({ [PROGRESS_KEY]: '{"version":99,"levels":{"x":{"stars":3,"bestGates":1}}}' })).levels).toEqual({})
  })

  it('ignores levels that are not shaped like progress entries', () => {
    const raw = '{"version":1,"levels":{"good":{"stars":2,"bestGates":4},"bad":"nope"}}'
    expect(loadProgress(fakeStorage({ [PROGRESS_KEY]: raw })).levels).toEqual({
      good: { stars: 2, bestGates: 4 },
    })
  })

  it('does not throw when storage itself throws', () => {
    const broken: Storage = {
      ...fakeStorage(),
      getItem: () => {
        throw new Error('blocked')
      },
    }
    expect(loadProgress(broken)).toEqual(empty)
  })
})

describe('saveProgress', () => {
  it('round-trips through storage', () => {
    const storage = fakeStorage()
    const progress: Progress = { version: 1, levels: { 'the-inverter': { stars: 3, bestGates: 1 } } }

    saveProgress(storage, progress)

    expect(JSON.parse(storage.getItem(PROGRESS_KEY)!)).toEqual(progress)
    expect(loadProgress(storage)).toEqual(progress)
  })

  it('does not throw when storage refuses the write', () => {
    const storage: Storage = {
      ...fakeStorage(),
      setItem: () => {
        throw new Error('quota')
      },
    }
    expect(() => saveProgress(storage, empty)).not.toThrow()
  })
})

describe('mergeResult', () => {
  it('keeps the best gate count on replay', () => {
    const p = mergeResult(empty, { levelId: 'x', solved: true, stars: 2, gates: 9 } as LevelResult)
    expect(mergeResult(p, { levelId: 'x', solved: true, stars: 3, gates: 6 } as LevelResult).levels.x).toEqual({
      stars: 3,
      bestGates: 6,
    })
  })

  it('never downgrades stars or gate counts', () => {
    const p = mergeResult(empty, { levelId: 'x', solved: true, stars: 3, gates: 4 } as LevelResult)
    const after = mergeResult(p, { levelId: 'x', solved: true, stars: 1, gates: 12 } as LevelResult)

    expect(after.levels.x).toEqual({ stars: 3, bestGates: 4 })
  })

  it('adds a new level without touching the others', () => {
    const p = mergeResult(empty, { levelId: 'a', solved: true, stars: 1, gates: 2 } as LevelResult)
    const after = mergeResult(p, { levelId: 'b', solved: true, stars: 2, gates: 3 } as LevelResult)

    expect(after.levels).toEqual({
      a: { stars: 1, bestGates: 2 },
      b: { stars: 2, bestGates: 3 },
    })
  })

  it('never records an unsolved result', () => {
    const unsolved = {
      levelId: 'x',
      solved: false,
      withinPar: true,
      hintFree: true,
      stars: 0,
      gates: 0,
    } as LevelResult

    expect(mergeResult(empty, unsolved)).toEqual(empty)
  })
})

describe('theme storage', () => {
  it('round-trips a chosen theme', () => {
    const storage = fakeStorage()
    writeTheme(storage, 'dark')
    expect(readTheme(storage)).toBe('dark')

    writeTheme(storage, 'light')
    expect(readTheme(storage)).toBe('light')
  })

  it('returns null when the player never chose, so the OS decides', () => {
    expect(readTheme(fakeStorage())).toBeNull()
  })

  it('a corrupt or unknown value reads as no choice rather than crashing', () => {
    expect(readTheme(fakeStorage({ [THEME_KEY]: 'purple' }))).toBeNull()
    expect(readTheme(fakeStorage({ [THEME_KEY]: '' }))).toBeNull()

    const broken: Storage = {
      ...fakeStorage(),
      getItem: () => {
        throw new Error('blocked')
      },
    }
    expect(readTheme(broken)).toBeNull()
  })

  it('a failing write must never break play', () => {
    const broken: Storage = {
      ...fakeStorage(),
      setItem: () => {
        throw new Error('blocked')
      },
    }
    expect(() => writeTheme(broken, 'dark')).not.toThrow()
  })

  it('keeps the theme in its own key, apart from progress', () => {
    const storage = fakeStorage()
    writeTheme(storage, 'dark')
    expect(storage.getItem(THEME_KEY)).toBe('"dark"')
    expect(storage.getItem(PROGRESS_KEY)).toBeNull()
  })
})
