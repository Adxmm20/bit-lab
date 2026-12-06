type Point = { x: number; y: number }

type WirePathProps = {
  from: Point
  to: Point
  active?: boolean
}

/**
 * Render a single wire as a cubic Bezier curve between two points.
 * The curve starts from `from` heading rightwards and arrives at `to` from the left.
 */
export function WirePath({ from, to, active }: WirePathProps) {
  const dx = Math.abs(to.x - from.x) * 0.4
  const cp1 = { x: from.x + dx, y: from.y }
  const cp2 = { x: to.x - dx, y: to.y }
  const d = `M ${from.x} ${from.y} C ${cp1.x} ${cp1.y}, ${cp2.x} ${cp2.y}, ${to.x} ${to.y}`

  return (
    <path
      d={d}
      fill="none"
      stroke={active ? '#fbbf24' : '#94a3b8'}
      strokeWidth={active ? 2.5 : 2}
      strokeLinecap="round"
      className={active ? 'wire-pulse' : undefined}
      data-testid="wire"
    />
  )
}
