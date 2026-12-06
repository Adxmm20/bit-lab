import type { Level } from '../game/levels/types'

/** How many hints have been revealed so far. 0 means none. */
export type HintTier = 0 | 1 | 2 | 3

type HintButtonProps = {
  tier: HintTier
  level: Level
  /** Output labels that are currently wrong, used to name the bulb at tier 2. */
  failing?: string[]
  /** False after Run or a dismiss: the tier is remembered but its copy is hidden. */
  open?: boolean
  onRequest: () => void
}

/** "bulb Y", "bulbs S and C", "bulbs A, B and C" — never a graph term. */
function bulbList(labels: string[]): string {
  if (labels.length === 1) return `bulb ${labels[0]}`
  if (labels.length === 2) return `bulbs ${labels[0]} and ${labels[1]}`
  return `bulbs ${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`
}

function hintCopy(tier: HintTier, level: Level, failing: string[]): string | null {
  switch (tier) {
    case 0:
      return null
    case 1:
      return level.hint
    case 2:
      if (failing.length === 0) {
        return 'Every bulb already matches the truth table. Press Run to claim it.'
      }
      return `Follow the glow. Every wire, gate and chip feeding ${bulbList(failing)} is lit up — check what reaches ${
        failing.length === 1 ? 'it' : 'them'
      }.`
    case 3:
      if (level.par === 0) return 'No gates needed — a single wire is enough.'
      return `This can be done with ${level.par} ${level.par === 1 ? 'gate' : 'gates'}.`
  }
}

/**
 * The whole hint affordance: one button that walks through the tiers, and the
 * copy for the tier currently on screen. Hints are free, so the button never
 * asks for anything and never blocks Run.
 */
export function HintButton({ tier, level, failing = [], open = true, onRequest }: HintButtonProps) {
  const exhausted = tier === 3
  const copy = open ? hintCopy(tier, level, failing) : null

  return (
    <div
      style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        gap: 'var(--lab-space-3)',
      }}
    >
      <button
        type="button"
        onClick={onRequest}
        disabled={exhausted}
        style={{
          padding: '8px 16px',
          borderRadius: 'var(--lab-radius-sm)',
          border: '1px solid var(--lab-line-strong)',
          background: 'transparent',
          color: 'var(--lab-ink)',
          fontFamily: 'var(--lab-font-mono)',
          fontWeight: 700,
          cursor: exhausted ? 'not-allowed' : 'pointer',
          opacity: exhausted ? 0.6 : 1,
        }}
      >
        {exhausted ? 'No more hints' : 'Hint'}
      </button>

      {copy ? (
        <p
          role="status"
          style={{
            margin: 0,
            flex: '1 1 320px',
            color: 'var(--lab-ink-dim)',
            lineHeight: 1.5,
          }}
        >
          {copy}
        </p>
      ) : null}
    </div>
  )
}
