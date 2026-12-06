import { describe, it, expect } from 'vitest'
import { LEVELS, getLevel } from './levels'
import { isSandboxUnlocked, isSolved, isUnlocked, nextLevel, nextToPlay } from './navigation'
import type { Progress } from './progress'

const emptyProgress: Progress = { version: 1, levels: {} }

const solvedL1: Progress = {
  version: 1,
  levels: { 'light-it-up': { stars: 3, bestGates: 0 } },
}

const allSolved: Progress = {
  version: 1,
  levels: Object.fromEntries(
    LEVELS.map(level => [level.id, { stars: 3, bestGates: 0 }]),
  ),
}

describe('navigation', () => {
  it('always opens the first level', () => {
    expect(isUnlocked(LEVELS[0], emptyProgress)).toBe(true)
  })

  it('locks a level until the previous one is solved', () => {
    expect(isUnlocked(getLevel('the-inverter')!, solvedL1)).toBe(true)
    expect(isUnlocked(getLevel('the-inverter')!, emptyProgress)).toBe(false)
    expect(isUnlocked(getLevel('only-when-both')!, solvedL1)).toBe(false)
  })

  it('keeps a solved level open even if the file has a gap', () => {
    const gap: Progress = {
      version: 1,
      levels: { 'only-when-both': { stars: 1, bestGates: 3 } },
    }
    expect(isUnlocked(getLevel('only-when-both')!, gap)).toBe(true)
  })

  it('treats a missing entry as unsolved', () => {
    expect(isSolved('light-it-up', emptyProgress)).toBe(false)
    expect(isSolved('light-it-up', solvedL1)).toBe(true)
  })

  it('returns the next level in order', () => {
    expect(nextLevel('light-it-up')).toBe(getLevel('the-inverter'))
    expect(nextLevel('the-inverter')).toBe(getLevel('only-when-both'))
  })

  it('nextLevel returns undefined at the end of the list', () => {
    expect(nextLevel(LEVELS[LEVELS.length - 1].id)).toBeUndefined()
  })

  it('nextLevel returns undefined for an unknown level', () => {
    expect(nextLevel('no-such-level')).toBeUndefined()
  })

  it('points at the first level that is not solved', () => {
    expect(nextToPlay(emptyProgress)).toBe(getLevel('light-it-up'))
    expect(nextToPlay(solvedL1)).toBe(getLevel('the-inverter'))
    expect(nextToPlay(allSolved)).toBeUndefined()
  })

  it('locks the sandbox until the four-bit adder is solved', () => {
    expect(isSandboxUnlocked(emptyProgress)).toBe(false)
    expect(isSandboxUnlocked(solvedL1)).toBe(false)
  })

  it('opens the sandbox once the four-bit adder is solved', () => {
    const adderSolved: Progress = {
      version: 1,
      levels: { 'four-bit-adder': { stars: 1, bestGates: 4 } },
    }
    expect(isSandboxUnlocked(adderSolved)).toBe(true)
    expect(isSandboxUnlocked(allSolved)).toBe(true)
  })

  it('does not make the sandbox wait for the bonus level', () => {
    const adderSolved: Progress = {
      version: 1,
      levels: { 'four-bit-adder': { stars: 3, bestGates: 4 } },
    }
    expect(isSandboxUnlocked(adderSolved)).toBe(true)
    expect(isSolved('show-the-answer', adderSolved)).toBe(false)
  })
})
