type Point = { x: number; y: number }

type WireHit = {
  /** The spoken name, e.g. "select wire from output pin A to input pin G10". */
  label: string
  onSelect: () => void
}

type WirePathProps = {
  from: Point
  to: Point
  active?: boolean
  /** Part of the hint spotlight: draw it in the accent colour. */
  highlighted?: boolean
  /** Outside the hint spotlight: fade it without moving it. */
  dimmed?: boolean
  /** The rubber band: a dashed wire that ends wherever the pointer is. */
  preview?: boolean
  /** The player clicked this wire; it is awaiting Delete or the bin. */
  selected?: boolean
  /**
   * A fat invisible band over the wire that selects it on click. Wires are
   * 2.4px of stroke — nobody clicks that reliably, so the target is wide and
   * the visible curve stays thin.
   */
  hit?: WireHit
}

/**
 * Render a single wire as a cubic Bezier curve between two points.
 * The curve starts from `from` heading rightwards and arrives at `to` from the left.
 *
 * The preview uses the same curve as a real wire so the rubber band reads as the
 * wire it is about to become, not as a straight line.
 */
export function WirePath({
  from,
  to,
  active,
  highlighted,
  dimmed,
  preview,
  selected,
  hit,
}: WirePathProps) {
  const dx = Math.abs(to.x - from.x) * 0.4
  const cp1 = { x: from.x + dx, y: from.y }
  const cp2 = { x: to.x - dx, y: to.y }
  const d = `M ${from.x} ${from.y} C ${cp1.x} ${cp1.y}, ${cp2.x} ${cp2.y}, ${to.x} ${to.y}`
  const lit = active || highlighted

  return (
    <g>
      <path
        d={d}
        fill="none"
        stroke={
          preview
            ? 'var(--lab-accent)'
            : selected
              ? 'var(--lab-accent)'
              : lit
                ? 'var(--lab-bulb-on)'
                : 'var(--lab-line-strong)'
        }
        strokeWidth={preview ? 2 : selected ? 3 : lit ? 2.6 : 2.4}
        strokeLinecap="round"
        strokeDasharray={preview ? '6 5' : undefined}
        style={preview ? { pointerEvents: 'none' } : undefined}
        className={[active ? 'wire-pulse' : '', dimmed ? 'lab-dim' : ''].filter(Boolean).join(' ') || undefined}
        data-testid={preview ? 'wire-preview' : 'wire'}
        data-highlighted={highlighted ? 'true' : 'false'}
        data-dimmed={dimmed ? 'true' : 'false'}
        data-selected={selected ? 'true' : 'false'}
      />

      {hit ? (
        <path
          d={d}
          fill="none"
          /* Transparent paint, wide band: the target is the geometry, not ink. */
          stroke="transparent"
          strokeWidth={18}
          style={{ pointerEvents: 'stroke', cursor: 'pointer' }}
          role="button"
          tabIndex={0}
          aria-label={hit.label}
          data-testid="wire-hit"
          onClick={hit.onSelect}
          onKeyDown={event => {
            if (event.key === 'Enter' || event.key === ' ') {
              event.preventDefault()
              hit.onSelect()
            }
          }}
        />
      ) : null}
    </g>
  )
}
