import type { Level } from '../game/levels/types'

/** How many hints have been revealed so far. 0 means none. */
export type HintTier = 0 | 1 | 2 | 3

/** "bulb Y", "bulbs S and C", "bulbs A, B and C" — never a graph term. */
function bulbList(labels: string[]): string {
  if (labels.length === 1) return `bulb ${labels[0]}`
  if (labels.length === 2) return `bulbs ${labels[0]} and ${labels[1]}`
  return `bulbs ${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`
}

/** What the gate budget is counting: level 8 budgets chips, the rest gates. */
function budgetNoun(level: Level): string {
  if ((level.chips?.length ?? 0) > 0) return level.par === 1 ? 'chip' : 'chips'
  return level.par === 1 ? 'gate' : 'gates'
}

/** Copy for the tier currently on screen; null when no hint is showing. */
export function hintCopy(tier: HintTier, level: Level, failing: string[]): string | null {
  switch (tier) {
    case 0:
      return null
    case 1:
      return level.hint
    case 2:
      if (failing.length === 0) {
        return 'Every bulb already matches the truth table.'
      }
      return `Follow the glow. Every wire, switch, gate and chip feeding ${bulbList(failing)} is lit up — check what reaches ${
        failing.length === 1 ? 'it' : 'them'
      }.`
    case 3:
      if (level.par === 0) return 'No gates needed — a single wire is enough.'
      return `This can be done with ${level.par} ${budgetNoun(level)}.`
  }
}
