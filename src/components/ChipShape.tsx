import type { CircuitNode } from '../engine/types'
import { CHIP_W, chipHeight, inputHitBand, pinPoint } from '../game/board'
import type { ChipPinCounts } from '../game/board'
import { HIT_OUT, PIN_R, PinTarget } from './GateShape'
import type { PinHandler } from './GateShape'

type ChipShapeProps = {
  node: CircuitNode & { kind: 'chip' }
  /** The level's title, e.g. `Full Adder` — never the raw level id. */
  title: string
  /** Declared input count. Pins are 0..inputs-1. */
  inputs: number
  /** Declared output count. Pins are inputs..inputs+outputs-1. */
  outputs: number
  highlight?: boolean
  /** Outside the hint spotlight: fade it without moving it. */
  dimmed?: boolean
  selected?: boolean
  onSelect?: (id: string) => void
  onPinClick?: PinHandler
}

/**
 * A chip is a part the player made, so it looks deliberately unlike a gate:
 * wider, with a heavier outline and the level's title where a gate prints its
 * name. Pins follow the same external numbering the engine wires with —
 * inputs first, then outputs — not the reference circuit's own pin numbers.
 */
export function ChipShape({
  node,
  title,
  inputs,
  outputs,
  highlight,
  dimmed,
  selected,
  onSelect,
  onPinClick,
}: ChipShapeProps) {
  const counts: ChipPinCounts = { inputs, outputs }
  const h = chipHeight(counts)
  const strokeColor = selected || highlight ? '#f59e0b' : '#666'
  const strokeWidth = selected || highlight ? 3.5 : 2
  const id = node.id.toUpperCase()

  const inputPins = Array.from({ length: inputs }, (_, ordinal) => ({
    ordinal,
    pin: ordinal,
    ...pinPoint(node, ordinal, 'in', counts),
  }))

  /*
   * Outputs continue the chip's one typed pin list after the inputs. This is
   * the numbering `outputPinsOf` returns; `chipPins` reports reference-circuit
   * pins (0, 1, …) and must never be used to wire a chip in a level.
   */
  const outputPins = Array.from({ length: outputs }, (_, ordinal) => ({
    ordinal,
    pin: inputs + ordinal,
    ...pinPoint(node, inputs + ordinal, 'out', counts),
  }))

  return (
    <g
      role="button"
      aria-label={`chip ${title}`}
      tabIndex={0}
      data-testid={`chip-${node.id}`}
      data-dimmed={dimmed ? 'true' : 'false'}
      className={dimmed ? 'lab-dim' : undefined}
      style={{ cursor: 'pointer' }}
      onClick={() => onSelect?.(node.id)}
      onKeyDown={event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onSelect?.(node.id)
        }
      }}
    >
      {/* Chip body: wider than a gate, with a heavier outline. */}
      <rect
        x={node.x}
        y={node.y}
        width={CHIP_W}
        height={h}
        rx={10}
        ry={10}
        fill="#1e293b"
        stroke={strokeColor}
        strokeWidth={strokeWidth}
      />
      <text
        x={node.x + CHIP_W / 2}
        y={node.y + h / 2}
        textAnchor="middle"
        dominantBaseline="central"
        fill="#e2e8f0"
        fontSize={13}
        fontFamily="monospace"
        fontWeight={700}
      >
        {title}
      </text>

      {/* Input pins down the left edge, each with its own band. */}
      {inputPins.map(p => {
        const band = inputHitBand(p.ordinal, inputs, h)
        return (
          <PinTarget
            key={`in-${p.ordinal}`}
            node={node.id}
            pin={p.pin}
            role="in"
            x={p.x}
            y={p.y}
            label={`input pin ${id}${p.ordinal}`}
            onPinClick={onPinClick}
            hitArea={{
              x: p.x - HIT_OUT,
              y: node.y + band.top,
              width: HIT_OUT + PIN_R,
              height: band.height,
            }}
          />
        )
      })}

      {/* Output pins down the right edge, tiled the same way. */}
      {outputPins.map(p => {
        const band = inputHitBand(p.ordinal, outputs, h)
        return (
          <PinTarget
            key={`out-${p.ordinal}`}
            node={node.id}
            pin={p.pin}
            role="out"
            x={p.x}
            y={p.y}
            label={`output pin ${id}${p.ordinal}`}
            onPinClick={onPinClick}
            hitArea={{
              x: p.x - PIN_R,
              y: node.y + band.top,
              width: HIT_OUT + PIN_R,
              height: band.height,
            }}
          />
        )
      })}
    </g>
  )
}
