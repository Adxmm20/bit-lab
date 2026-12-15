import type { Level } from '../game/levels/types'
import { hintCopy } from './hintCopy'
import type { HintTier } from './hintCopy'

type HintButtonProps = {
  tier: HintTier
  level: Level
  /** Output labels that are currently wrong, used to name the bulb at tier 2. */
  failing?: string[]
  /** False after Run or a dismiss: the tier is remembered but its copy is hidden. */
  open?: boolean
  /** The level screen keeps the button in the control row and the copy elsewhere. */
  showCopy?: boolean
  onRequest: () => void
}

/**
 * The whole hint affordance: one button that walks through the tiers, and the
 * copy for the tier currently on screen. Hints are free, so the button never
 * asks for anything and never blocks Run.
 */
export function HintButton({
  tier,
  level,
  failing = [],
  open = true,
  showCopy = true,
  onRequest,
}: HintButtonProps) {
  const exhausted = tier === 3
  const copy = showCopy && open ? hintCopy(tier, level, failing) : null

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
        className="lab-rim"
        onClick={onRequest}
        disabled={exhausted}
        style={{
          padding: '8px 16px',
          borderRadius: 'var(--lab-radius-sm)',
          border: '1px solid var(--lab-line-strong)',
          /* Glass with the amber rim on hover via .lab-rim. */
          background: 'var(--lab-glass)',
          backdropFilter: 'var(--lab-blur)',
          WebkitBackdropFilter: 'var(--lab-blur)',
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
