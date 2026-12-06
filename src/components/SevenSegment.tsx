import type { Bit } from '../engine/types'

/** The seven bars, in the order the level spec names its outputs. */
export type SegmentId = 'a' | 'b' | 'c' | 'd' | 'e' | 'f' | 'g'

export const SEGMENT_IDS: readonly SegmentId[] = ['a', 'b', 'c', 'd', 'e', 'f', 'g']

export type SegmentValues = Record<SegmentId, Bit>

/** The drawn size of the display, in board units. */
export const SEVEN_SEGMENT_W = 110
export const SEVEN_SEGMENT_H = 190

/** Bar thickness and the air kept between two bars that meet at a corner. */
const BAR = 16
const HALF = BAR / 2
const GAP = 4
/** How far a horizontal bar's point sits in from the display's edge. */
const INSET = HALF + GAP

/** A horizontal bar centred on `y`, pointed at both ends. */
function horizontalBar(cy: number): string {
  const left = INSET
  const right = SEVEN_SEGMENT_W - INSET
  return [
    [left, cy],
    [left + HALF, cy - HALF],
    [right - HALF, cy - HALF],
    [right, cy],
    [right - HALF, cy + HALF],
    [left + HALF, cy + HALF],
  ]
    .map(([x, y]) => `${x},${y}`)
    .join(' ')
}

/** A vertical bar centred on `cx`, pointed at both ends. */
function verticalBar(cx: number, top: number, bottom: number): string {
  return [
    [cx, top],
    [cx + HALF, top + HALF],
    [cx + HALF, bottom - HALF],
    [cx, bottom],
    [cx - HALF, bottom - HALF],
    [cx - HALF, top + HALF],
  ]
    .map(([x, y]) => `${x},${y}`)
    .join(' ')
}

const TOP = HALF
const MIDDLE = SEVEN_SEGMENT_H / 2
const BOTTOM = SEVEN_SEGMENT_H - HALF
const LEFT = HALF
const RIGHT = SEVEN_SEGMENT_W - HALF
const UPPER_TOP = HALF * 2 + GAP
const UPPER_BOTTOM = MIDDLE - HALF - GAP
const LOWER_TOP = MIDDLE + HALF + GAP
const LOWER_BOTTOM = SEVEN_SEGMENT_H - (HALF * 2 + GAP)

/** The standard seven-segment layout: a top, g middle, d bottom, f/b above, e/c below. */
const BAR_SHAPES: Record<SegmentId, string> = {
  a: horizontalBar(TOP),
  b: verticalBar(RIGHT, UPPER_TOP, UPPER_BOTTOM),
  c: verticalBar(RIGHT, LOWER_TOP, LOWER_BOTTOM),
  d: horizontalBar(BOTTOM),
  e: verticalBar(LEFT, LOWER_TOP, LOWER_BOTTOM),
  f: verticalBar(LEFT, UPPER_TOP, UPPER_BOTTOM),
  g: horizontalBar(MIDDLE),
}

type SevenSegmentProps = {
  segments: SegmentValues
  /** Board-space position of the display's top-left corner. */
  x?: number
  y?: number
  /** Outside the hint spotlight: fade it without moving it. */
  dimmed?: boolean
}

/**
 * A drawn seven-segment display. It is furniture, not a part: it reads the
 * level's output values and never accepts a pointer, a focus stop or a drag.
 */
export function SevenSegment({ segments, x = 0, y = 0, dimmed }: SevenSegmentProps) {
  const lit = SEGMENT_IDS.filter(id => segments[id] === 1)
  const label =
    lit.length === 0
      ? 'seven-segment display, all bars off'
      : `seven-segment display, bars ${lit.join(', ')} lit`

  return (
    <g
      transform={`translate(${x} ${y})`}
      role="img"
      aria-label={label}
      data-testid="seven-segment"
      data-dimmed={dimmed ? 'true' : 'false'}
      className={dimmed ? 'lab-dim' : undefined}
    >
      {SEGMENT_IDS.map(id => {
        const on = segments[id] === 1
        return (
          <polygon
            key={id}
            points={BAR_SHAPES[id]}
            data-testid={`segment-${id}`}
            data-lit={on ? 'true' : 'false'}
            className="lab-segment"
            fill={on ? 'var(--lab-bulb-on)' : 'var(--lab-bulb-off)'}
          />
        )
      })}
    </g>
  )
}
