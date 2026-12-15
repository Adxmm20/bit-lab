import type React from 'react'
import type { CircuitNode, Bit, Pin } from '../engine/types'
import { GATE_W, GATE_H_SINGLE, GATE_H_DOUBLE, NODE_W, NODE_H, PIN_REACH, pinPoint, inputHitBand } from '../game/board'
import { gateInputCount } from '../engine/gates'
import { gateDrawing } from '../game/gateShapes'

export const PIN_R = 5
export const TOUCH_R = 22

/** How far an input pin's hit band reaches out from the gate's left edge. */
export const HIT_OUT = PIN_REACH

/**
 * How far an input band reaches *into* the part's body. Wiring needed sniper
 * aim when the band stopped at the edge; the left strip of a gate is input
 * territory, so the band claims it. Outward reach is unchanged — the placement
 * clearances only guarantee air past the edges, and growing outward would eat
 * the neighbour's pin target and shrink level 9's board.
 */
export const PIN_BODY_REACH = 24

/**
 * Space between an I/O shape and its name. The name always lives outside the
 * shape: above a switch, below a bulb, or to the side when a dense column
 * leaves no vertical room.
 */
const LABEL_GAP = 10
/** Baseline offset for a switch name sitting above its body. */
const LABEL_ABOVE = 8

/** The four places an I/O label may sit relative to its shape. */
export type IOLabelSide = 'above' | 'below' | 'left' | 'right'

export type PinHandler = (pin: Pin, role: 'in' | 'out') => void

/** Called with the pin under the pointer, or null when the pointer leaves. */
export type PinHoverHandler = (pin: Pin | null, role: 'in' | 'out') => void

/**
 * How one pin should look right now. `connectable` is the grey halo that says
 * "a wire may land here"; `pending` marks the pin the wire started from;
 * `hovered` is the pointer resting on an output pin.
 */
export type PinState = { connectable: boolean; pending: boolean; hovered: boolean }
export type PinStateFn = (pin: Pin, role: 'in' | 'out') => PinState

const NO_PIN_STATE: PinState = { connectable: false, pending: false, hovered: false }

/** The halo radius, comfortably outside the 5px visible dot. */
const HALO_R = PIN_R + 7

/**
 * One pin with a generous hit area. The visible dot shares the target's click
 * handler, so tapping the dot wires instead of bubbling to the switch body.
 * Gate inputs use a tiled band (see `inputHitBand`); everything else keeps a
 * circle. The hit area is focusable and treats Enter/Space as a click, which
 * is what makes the board playable without a pointer.
 */
type PinTargetProps = {
  node: string
  pin: number
  role: 'in' | 'out'
  x: number
  y: number
  label: string
  onPinClick?: PinHandler
  /** A tiled band instead of a circle, used for gate inputs. */
  hitArea?: { x: number; y: number; width: number; height: number }
  /** Read the pin's halo state from the board. */
  pinState?: PinStateFn
  /** Hover reporting; omitted on touch, where nothing hovers. */
  onHover?: PinHoverHandler
  /** No wire reaches this input pin: draw it hollow and announce it as floating. */
  hollow?: boolean
}

export function PinTarget({
  node,
  pin,
  role,
  x,
  y,
  label,
  onPinClick,
  hitArea,
  pinState,
  onHover,
  hollow,
}: PinTargetProps) {
  const activate = () => onPinClick?.({ node, pin }, role)
  const stopAndActivate = (event: React.MouseEvent) => {
    event.stopPropagation()
    activate()
  }
  const handleKey = (event: React.KeyboardEvent) => {
    if (event.key !== 'Enter' && event.key !== ' ') return
    event.preventDefault()
    event.stopPropagation()
    activate()
  }
  /* A pin is never a drag handle: the part's body owns the drag. */
  const stopPointer = (event: React.PointerEvent) => event.stopPropagation()

  const state = pinState?.({ node, pin }, role) ?? NO_PIN_STATE
  const lit = state.pending || state.hovered
  const showHalo = lit || state.connectable
  const hoverProps = onHover
    ? {
        onPointerEnter: () => onHover({ node, pin }, role),
        onPointerLeave: () => onHover(null, role),
      }
    : {}

  return (
    <g {...hoverProps}>
      {showHalo ? (
        <circle
          cx={x}
          cy={y}
          r={HALO_R}
          fill={lit ? 'var(--lab-halo-accent)' : 'var(--lab-halo-grey)'}
          stroke={lit ? 'var(--lab-accent)' : 'var(--lab-line-strong)'}
          strokeWidth={lit ? 1.5 : 1}
          className="lab-pin-halo"
        />
      ) : null}
      {hitArea ? (
        <rect
          x={hitArea.x}
          y={hitArea.y}
          width={hitArea.width}
          height={hitArea.height}
          fill="transparent"
          style={{ cursor: 'pointer' }}
          role="button"
          tabIndex={0}
          aria-label={label}
          data-testid={`pin-${node}-${role}-${pin}`}
          data-connectable={state.connectable ? 'true' : 'false'}
          data-pending={state.pending ? 'true' : 'false'}
          onPointerDown={stopPointer}
          onClick={stopAndActivate}
          onKeyDown={handleKey}
        />
      ) : (
        <circle
          cx={x}
          cy={y}
          r={TOUCH_R}
          fill="transparent"
          style={{ cursor: 'pointer' }}
          role="button"
          tabIndex={0}
          aria-label={label}
          data-testid={`pin-${node}-${role}-${pin}`}
          data-connectable={state.connectable ? 'true' : 'false'}
          data-pending={state.pending ? 'true' : 'false'}
          onPointerDown={stopPointer}
          onClick={stopAndActivate}
          onKeyDown={handleKey}
        />
      )}
      <circle
        cx={x}
        cy={y}
        r={PIN_R}
        fill={hollow ? 'var(--lab-board)' : lit ? 'var(--lab-accent)' : 'var(--lab-ink-dim)'}
        stroke={hollow ? 'var(--lab-ink-dim)' : undefined}
        strokeWidth={hollow ? 1.5 : undefined}
        data-hollow={hollow ? 'true' : 'false'}
        style={{ cursor: 'pointer' }}
        data-testid={`pin-dot-${node}-${role}-${pin}`}
        onPointerDown={stopPointer}
        onClick={stopAndActivate}
      />
    </g>
  )
}

type GateShapeProps = {
  node: CircuitNode & { kind: 'gate' }
  highlight?: boolean
  /** Outside the hint spotlight: fade it without moving it. */
  dimmed?: boolean
  selected?: boolean
  onSelect?: (id: string) => void
  /** Pointer click on the body; falls back to `onSelect` when absent. */
  onBodyClick?: () => void
  onPinClick?: PinHandler
  /** Halo state for each pin, read from the board. */
  pinState?: PinStateFn
  onPinHover?: PinHoverHandler
  /** Input pins with no wire, keyed `${nodeId}:${pin}`. */
  floating?: ReadonlySet<string>
  /** The player is holding this part. */
  dragging?: boolean
  /** The last drop was invalid: red border and a brief shake. */
  invalid?: boolean
  /** Held over the bin: dim it so the drop reads as destructive. */
  binTarget?: boolean
  onDragStart?: (event: React.PointerEvent<SVGGElement>) => void
}

export function GateShape({
  node,
  highlight,
  dimmed,
  selected,
  onSelect,
  onBodyClick,
  onPinClick,
  pinState,
  onPinHover,
  floating,
  dragging,
  invalid,
  binTarget,
  onDragStart,
}: GateShapeProps) {
  const inputCount = gateInputCount(node.gate)
  const h = inputCount === 1 ? GATE_H_SINGLE : GATE_H_DOUBLE
  const strokeColor = invalid
    ? 'var(--lab-fail)'
    : selected || highlight
      ? 'var(--lab-accent)'
      : 'var(--lab-line-strong)'
  const strokeWidth = invalid || selected || highlight ? 2.5 : 1

  const inputPins = Array.from({ length: inputCount }, (_, i) => {
    const pt = pinPoint(node, i, 'in')
    return { pin: i, x: pt.x, y: pt.y }
  })
  const outputPt = pinPoint(node, 0, 'out')
  const drawing = gateDrawing(node.gate, h)
  const shapeAt = `translate(${node.x} ${node.y})`

  return (
    <g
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
    >
      {/* The gate as its symbol: a D, a shield, a triangle, plus any bubble. */}
      <g className="lab-part" aria-hidden="true">
        {drawing.extra ? (
          <path
            d={drawing.extra}
            transform={shapeAt}
            fill="none"
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            data-testid={`gate-extra-${node.id}`}
          />
        ) : null}
        {drawing.leads ? (
          <path
            d={drawing.leads}
            transform={shapeAt}
            fill="none"
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            strokeLinecap="round"
            data-testid={`gate-leads-${node.id}`}
          />
        ) : null}
        <path
          d={drawing.body}
          transform={shapeAt}
          fill="var(--lab-surface)"
          stroke={strokeColor}
          strokeWidth={strokeWidth}
          strokeLinejoin="round"
          data-testid={`gate-shape-${node.id}`}
          data-gate={node.gate}
        />
        {drawing.bubble ? (
          <circle
            cx={node.x + drawing.bubble.cx}
            cy={node.y + drawing.bubble.cy}
            r={drawing.bubble.r}
            fill="var(--lab-surface)"
            stroke={strokeColor}
            strokeWidth={strokeWidth}
            data-testid={`gate-bubble-${node.id}`}
          />
        ) : null}
      </g>
      {/*
        The labelled body: invisible, but it is what the pointer drags, what
        the keyboard focuses, and what every test reaches the gate through.
      */}
      <rect
        x={node.x}
        y={node.y}
        width={GATE_W}
        height={h}
        fill="transparent"
        role="button"
        tabIndex={0}
        aria-label={`gate ${node.gate}`}
        data-dimmed={dimmed ? 'true' : 'false'}
        onKeyDown={event => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            event.stopPropagation()
            onSelect?.(node.id)
          }
        }}
      />

      {/* Input pins */}
      {inputPins.map(p => {
        const band = inputHitBand(p.pin, inputCount, h)
        return (
          <PinTarget
            key={`in-${p.pin}`}
            node={node.id}
            pin={p.pin}
            role="in"
            x={p.x}
            y={p.y}
            label={`input pin ${node.id.toUpperCase()}${p.pin}`}
            onPinClick={onPinClick}
            pinState={pinState}
            onHover={onPinHover}
            hollow={floating?.has(`${node.id}:${p.pin}`)}
            hitArea={{
              x: p.x - HIT_OUT,
              y: node.y + band.top,
              width: HIT_OUT + PIN_BODY_REACH,
              height: band.height,
            }}
          />
        )
      })}

      {/* Output pin */}
      <PinTarget
        node={node.id}
        pin={0}
        role="out"
        x={outputPt.x}
        y={outputPt.y}
        label={`output pin ${node.id.toUpperCase()}`}
        onPinClick={onPinClick}
        pinState={pinState}
        onHover={onPinHover}
      />
    </g>
  )
}

/**
 * Render an input node as a switch. The output pin is on the right edge.
 *
 * The bit lives inside the body; the name sits outside it, above the switch
 * when the column has room and to its left when it does not.
 */
type SwitchNodeProps = {
  id: string
  label: string
  x: number
  y: number
  /** Drawn body height; the logical pin stays on the body's centre line. */
  height?: number
  labelSide?: IOLabelSide
  highlight?: boolean
  /** Outside the hint spotlight: fade it without moving it. */
  dimmed?: boolean
  value?: Bit
  onToggle?: () => void
  onPinClick?: PinHandler
  pinState?: PinStateFn
  onPinHover?: PinHoverHandler
}

export function SwitchNode({
  id,
  label,
  x,
  y,
  height = NODE_H,
  labelSide = 'above',
  highlight,
  dimmed,
  value,
  onToggle,
  onPinClick,
  pinState,
  onPinHover,
}: SwitchNodeProps) {
  const strokeColor = highlight ? 'var(--lab-accent)' : 'var(--lab-line-strong)'
  const outputPt = pinPoint({ id, kind: 'input', label, x, y }, 0, 'out')
  const on = value === 1
  const bodyH = Math.max(NODE_H, height)
  const centerY = y + NODE_H / 2
  const bodyY = centerY - bodyH / 2
  const above = labelSide === 'above'
  const labelX = above ? x + NODE_W / 2 : x - LABEL_GAP
  const labelY = above ? bodyY - LABEL_ABOVE : centerY

  return (
    <g
      data-dimmed={dimmed ? 'true' : 'false'}
      className={dimmed ? 'lab-dim' : undefined}
      style={{ cursor: 'pointer' }}
      onClick={onToggle}
    >
      {/* A 44px touch target behind the visible body. */}
      <rect
        x={x}
        y={centerY - Math.max(bodyH, 44) / 2}
        width={NODE_W}
        height={Math.max(bodyH, 44)}
        fill="transparent"
      />
      <rect
        data-testid={`switch-shape-${id}`}
        x={x}
        y={bodyY}
        width={NODE_W}
        height={bodyH}
        rx={8}
        ry={8}
        fill={on ? 'var(--lab-bulb-on)' : 'var(--lab-surface)'}
        stroke={strokeColor}
        strokeWidth={highlight ? 2.5 : 1}
        className={on ? 'lab-part lab-switch-on' : 'lab-part'}
        role="button"
        tabIndex={0}
        aria-label={`switch ${label}`}
        aria-pressed={on}
        data-dimmed={dimmed ? 'true' : 'false'}
        onKeyDown={event => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            event.stopPropagation()
            onToggle?.()
          }
        }}
      />
      {/* Current bit, inside the switch, so it never relies on colour alone. */}
      <text
        data-testid={`switch-value-${id}`}
        className="io-value"
        x={x + NODE_W / 2}
        y={centerY}
        textAnchor="middle"
        dominantBaseline="central"
        fill="var(--lab-ink)"
        fontSize={bodyH >= 32 ? 18 : 13}
        fontFamily="monospace"
        fontWeight={700}
      >
        {on ? 1 : 0}
      </text>
      {/* The switch's name, outside the body and clear of every pin. */}
      <text
        data-testid={`switch-label-${id}`}
        className="io-label"
        x={labelX}
        y={labelY}
        textAnchor={above ? 'middle' : 'end'}
        dominantBaseline={above ? 'auto' : 'central'}
        fill="var(--lab-ink)"
        fontSize={12}
        fontFamily="monospace"
      >
        {label}
      </text>
      {/* Output pin */}
      <PinTarget
        node={id}
        pin={0}
        role="out"
        x={outputPt.x}
        y={outputPt.y}
        label={`output pin ${label}`}
        onPinClick={onPinClick}
        pinState={pinState}
        onHover={onPinHover}
      />
    </g>
  )
}

/**
 * Render an output node as a bulb. The input pin is on the left edge.
 *
 * The bulb's name sits below the circle when the column has room and to its
 * right when it does not.
 */
type BulbNodeProps = {
  id: string
  label: string
  x: number
  y: number
  /** Drawn bulb diameter; the logical pin stays on the centre line. */
  height?: number
  labelSide?: IOLabelSide
  highlight?: boolean
  /** Outside the hint spotlight: fade it without moving it. */
  dimmed?: boolean
  lit?: boolean
  onPinClick?: PinHandler
  pinState?: PinStateFn
  onPinHover?: PinHoverHandler
  /** The bulb's input pin has no wire yet. */
  floating?: boolean
}

/**
 * A bulb is level furniture: it never selects and never deletes. Only its
 * input pin is interactive, so a stray Delete cannot remove the level output.
 */
export function BulbNode({
  id,
  label,
  x,
  y,
  height = NODE_H,
  labelSide = 'below',
  highlight,
  dimmed,
  lit,
  onPinClick,
  pinState,
  onPinHover,
  floating,
}: BulbNodeProps) {
  const strokeColor = highlight ? 'var(--lab-accent)' : 'var(--lab-line-strong)'
  const inputPt = pinPoint({ id, kind: 'output', label, x, y }, 0, 'in')
  const bodyH = Math.max(NODE_H, height)
  const centerY = y + NODE_H / 2
  const cx = x + NODE_W / 2
  const r = bodyH / 2
  const below = labelSide === 'below'
  const labelX = below ? cx : x + NODE_W + LABEL_GAP
  const labelY = below ? centerY + r + 12 : centerY

  return (
    <g
      aria-label={`bulb ${label}`}
      data-testid={`bulb-${id}`}
      data-lit={lit ? 'true' : 'false'}
      data-dimmed={dimmed ? 'true' : 'false'}
      className={dimmed ? 'lab-dim' : undefined}
    >
      {/* Input pin */}
      <PinTarget
        node={id}
        pin={0}
        role="in"
        x={inputPt.x}
        y={inputPt.y}
        label={`input pin ${label}`}
        onPinClick={onPinClick}
        pinState={pinState}
        onHover={onPinHover}
        hollow={floating}
      />
      {/* Bulb circle. Furniture only: taps belong to the pin underneath. */}
      <circle
        data-testid={`bulb-shape-${id}`}
        cx={cx}
        cy={centerY}
        r={r}
        fill={lit ? 'var(--lab-bulb-on)' : 'var(--lab-bulb-off)'}
        stroke={strokeColor}
        strokeWidth={highlight ? 2.5 : 1}
        className={lit ? 'lab-part lab-bulb-lit' : 'lab-part'}
        style={{ pointerEvents: 'none' }}
      />
      {/* The bulb's name, outside the circle. */}
      <text
        data-testid={`bulb-label-${id}`}
        className="io-label"
        x={labelX}
        y={labelY}
        textAnchor={below ? 'middle' : 'start'}
        dominantBaseline={below ? 'auto' : 'central'}
        fill="var(--lab-ink)"
        fontSize={12}
        fontFamily="monospace"
        style={{ pointerEvents: 'none' }}
      >
        {label}
      </text>
    </g>
  )
}
