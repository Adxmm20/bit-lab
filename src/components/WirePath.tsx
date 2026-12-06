type Point = { x: number; y: number }

type WirePathProps = {
  from: Point
  to: Point
  active?: boolean
  /** Part of the hint spotlight: draw it in the accent colour. */
  highlighted?: boolean
  /** Outside the hint spotlight: fade it without moving it. */
  dimmed?: boolean
}

/**
 * Render a single wire as a cubic Bezier curve between two points.
 * The curve starts from `from` heading rightwards and arrives at `to` from the left.
 */
export function WirePath({ from, to, active, highlighted, dimmed }: WirePathProps) {
  const dx = Math.abs(to.x - from.x) * 0.4
  const cp1 = { x: from.x + dx, y: from.y }
  const cp2 = { x: to.x - dx, y: to.y }
  const d = `M ${from.x} ${from.y} C ${cp1.x} ${cp1.y}, ${cp2.x} ${cp2.y}, ${to.x} ${to.y}`
  const lit = active || highlighted

  return (
    <path
      d={d}
      fill="none"
      stroke={lit ? 'var(--lab-bulb-on)' : 'var(--lab-line-strong)'}
      strokeWidth={lit ? 2.6 : 2.4}
      strokeLinecap="round"
      className={[active ? 'wire-pulse' : '', dimmed ? 'lab-dim' : ''].filter(Boolean).join(' ') || undefined}
      data-testid="wire"
      data-highlighted={highlighted ? 'true' : 'false'}
      data-dimmed={dimmed ? 'true' : 'false'}
    />
  )
}
