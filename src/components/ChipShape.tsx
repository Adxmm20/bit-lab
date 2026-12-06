import type { ChipMap, CircuitNode } from '../engine/types'
import { inputPinsOf, outputPinsOf } from '../engine/graph'
import { CHIP_W, chipHeight, inputHitBand, pinPoint } from '../game/board'
import { HIT_OUT, PIN_R, PinTarget } from './GateShape'
import type { PinHandler, PinHoverHandler, PinStateFn } from './GateShape'

type ChipShapeProps = {
  node: CircuitNode & { kind: 'chip' }
  /** The level's title, e.g. `Full Adder` — never the raw level id. */
  title: string
  /**
   * The chip map that defines this chip's pins. Board always resolves an entry
   * for the chip it draws, so the pin lists below are never empty by accident.
   */
  chips: ChipMap
  highlight?: boolean
  /** Outside the hint spotlight: fade it without moving it. */
  dimmed?: boolean
  selected?: boolean
  onSelect?: (id: string) => void
  /** Pointer click on the body; falls back to `onSelect` when absent. */
  onBodyClick?: () => void
  onPinClick?: PinHandler
  pinState?: PinStateFn
  onPinHover?: PinHoverHandler
  /** The player is holding this chip. */
  dragging?: boolean
  /** The last drop was invalid: red border and a brief shake. */
  invalid?: boolean
  /** Held over the bin: dim it so the drop reads as destructive. */
  binTarget?: boolean
  onDragStart?: (event: React.PointerEvent<SVGGElement>) => void
}

/**
 * A chip is a part the player made, so it looks deliberately unlike a gate:
 * wider, with a heavier outline and the level's title where a gate prints its
 * name.
 *
 * Pins come straight from `inputPinsOf`/`outputPinsOf` — the same helpers the
 * engine and the wiring UI use — so the external numbering (inputs first, then
 * outputs) has one source of truth and cannot drift from the chip map.
 */
export function ChipShape({
  node,
  title,
  chips,
  highlight,
  dimmed,
  selected,
  onSelect,
  onBodyClick,
  onPinClick,
  pinState,
  onPinHover,
  dragging,
  invalid,
  binTarget,
  onDragStart,
}: ChipShapeProps) {
  const opts = { chips }
  const inputPins = inputPinsOf(node, opts)
  const outputPins = outputPinsOf(node, opts)
  const counts = { inputs: inputPins.length, outputs: outputPins.length }
  const h = chipHeight(counts)
  const strokeColor = invalid
    ? 'var(--lab-fail)'
    : selected || highlight
      ? 'var(--lab-accent)'
      : 'var(--lab-line-strong)'
  const strokeWidth = invalid ? 3.5 : selected || highlight ? 3 : 1
  const id = node.id.toUpperCase()

  return (
    <g
      role="button"
      aria-label={`chip ${title}`}
      tabIndex={0}
      data-testid={`chip-${node.id}`}
      data-dimmed={dimmed ? 'true' : 'false'}
      className={[
        dimmed ? 'lab-dim' : '',
        dragging ? 'lab-part-dragging' : '',
        invalid ? 'lab-shake' : '',
        binTarget ? 'lab-part-over-bin' : '',
      ]
        .filter(Boolean)
        .join(' ') || undefined}
      style={{
        cursor: dragging ? 'grabbing' : 'pointer',
        touchAction: onDragStart ? 'none' : undefined,
        userSelect: 'none',
      }}
      onPointerDown={onDragStart}
      onClick={() => (onBodyClick ? onBodyClick() : onSelect?.(node.id))}
      onKeyDown={event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          event.stopPropagation()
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
        fill="var(--lab-surface)"
        stroke={strokeColor}
        strokeWidth={strokeWidth}
        className="lab-part"
      />
      <text
        x={node.x + CHIP_W / 2}
        y={node.y + h / 2}
        textAnchor="middle"
        dominantBaseline="central"
        fill="var(--lab-ink)"
        fontSize={13}
        fontFamily="monospace"
        fontWeight={700}
      >
        {title}
      </text>

      {/* Input pins down the left edge, each with its own band. */}
      {inputPins.map((pin, ordinal) => {
        const point = pinPoint(node, pin.pin, 'in', counts)
        const band = inputHitBand(ordinal, counts.inputs, h)
        return (
          <PinTarget
            key={`in-${pin.pin}`}
            node={node.id}
            pin={pin.pin}
            role="in"
            x={point.x}
            y={point.y}
            label={`input pin ${id}${ordinal}`}
            onPinClick={onPinClick}
            pinState={pinState}
            onHover={onPinHover}
            hitArea={{
              x: point.x - HIT_OUT,
              y: node.y + band.top,
              width: HIT_OUT + PIN_R,
              height: band.height,
            }}
          />
        )
      })}

      {/* Output pins down the right edge, tiled the same way. */}
      {outputPins.map((pin, ordinal) => {
        const point = pinPoint(node, pin.pin, 'out', counts)
        const band = inputHitBand(ordinal, counts.outputs, h)
        return (
          <PinTarget
            key={`out-${pin.pin}`}
            node={node.id}
            pin={pin.pin}
            role="out"
            x={point.x}
            y={point.y}
            label={`output pin ${id}${ordinal}`}
            onPinClick={onPinClick}
            pinState={pinState}
            onHover={onPinHover}
            hitArea={{
              x: point.x - PIN_R,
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
