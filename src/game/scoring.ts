import type { Circuit } from '../engine/types'
import type { SpecResult } from '../engine/truth'
import type { Level } from './levels/types'
import { gateCount } from './levels/types'

export type LevelResult = {
  levelId: string
  solved: boolean
  withinPar: boolean
  hintFree: boolean
  stars: 1 | 2 | 3
  gates: number
}

/**
 * Three stars need a clean solve: inside the gate budget and no hint used.
 * Any single condition earns the middle star; solving alone is still worth one.
 */
export function starsFor({ withinPar, hintFree }: { withinPar: boolean; hintFree: boolean }): 1 | 2 | 3 {
  if (withinPar && hintFree) return 3
  if (withinPar || hintFree) return 2
  return 1
}

/** Turn one finished run into the result the level map and progress file store. */
export function resultFor(
  level: Level,
  circuit: Circuit,
  spec: SpecResult,
  hintUsed: boolean,
): LevelResult {
  const gates = gateCount(circuit)
  const withinPar = gates <= level.par
  const hintFree = !hintUsed

  return {
    levelId: level.id,
    solved: spec.allPass,
    withinPar,
    hintFree,
    stars: starsFor({ withinPar, hintFree }),
    gates,
  }
}
