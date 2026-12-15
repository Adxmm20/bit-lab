type PartsTickerProps = {
  /** The live number of gates and chips on the bench. */
  count: number
  /** That count phrased the way the solved panel phrases it. */
  label: string
  par: number
}

/**
 * The `n parts · par p` readout in the level header. Par was once visible only
 * after the solve, which left the player building blind against the star
 * criteria; this is the same number, live. Over budget the count turns the
 * fail colour, so the player knows the par star is gone before they solve.
 *
 * Deliberately not an aria-live region, unlike its neighbour the case ticker:
 * this is a goal readout, not a status, and announcing it on every placement
 * would drown out the announcements that matter.
 */
export function PartsTicker({ count, label, par }: PartsTickerProps) {
  const over = count > par

  return (
    <p
      data-testid="parts-ticker"
      data-over={over ? 'true' : 'false'}
      style={{
        margin: 0,
        fontFamily: 'var(--lab-font-mono)',
        fontSize: 14,
        fontWeight: 700,
        color: over ? 'var(--lab-fail)' : 'var(--lab-ink-dim)',
      }}
    >
      {`${label} · par ${par}`}
    </p>
  )
}
