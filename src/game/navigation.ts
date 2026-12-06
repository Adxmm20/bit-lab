import { LEVELS } from './levels'
import type { Level } from './levels/types'
import type { Progress } from './progress'

/**
 * The whole router. There is no routing library: the shell renders one of
 * these, and the level map and level screen only ever ask to open a level.
 */
export type Screen =
  | { name: 'title' }
  | { name: 'map' }
  | { name: 'level'; levelId: string }
  | { name: 'sandbox' }

/** A level counts as solved once it has at least one star in the progress file. */
export function isSolved(levelId: string, progress: Progress): boolean {
  return (progress.levels[levelId]?.stars ?? 0) > 0
}

/**
 * The first level is always open. Every other level opens when the one before
 * it is solved. A level that is already solved stays open even if the file has
 * a gap in it, so a player can always replay their work.
 */
export function isUnlocked(level: Level, progress: Progress): boolean {
  const index = LEVELS.findIndex(candidate => candidate.id === level.id)
  if (index < 0) return false
  if (index === 0 || isSolved(level.id, progress)) return true
  return isSolved(LEVELS[index - 1].id, progress)
}

/** The level whose solve opens the sandbox. */
export const SANDBOX_UNLOCK = 'four-bit-adder'

/**
 * The sandbox is the reward for finishing the machine chapter. It does not
 * wait for the bonus level: the four-bit adder is the last thing a player must
 * solve before the bench opens.
 */
export function isSandboxUnlocked(progress: Progress): boolean {
  return isSolved(SANDBOX_UNLOCK, progress)
}

/** The level after this one in play order, or undefined at the end of the ladder. */
export function nextLevel(id: string): Level | undefined {
  const index = LEVELS.findIndex(level => level.id === id)
  if (index < 0) return undefined
  return LEVELS[index + 1]
}

/** What Play should open: the first level that is still unsolved. */
export function nextToPlay(progress: Progress): Level | undefined {
  return LEVELS.find(level => !isSolved(level.id, progress))
}
