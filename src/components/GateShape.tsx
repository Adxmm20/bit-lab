import type React from 'react'
import type { CircuitNode, Bit, Pin } from '../engine/types'
import { GATE_W, GATE_H_SINGLE, GATE_H_DOUBLE, NODE_W, NODE_H, PIN_REACH, pinPoint, inputHitBand } from '../game/board'
import { gateInputCount } from '../engine/gates'

export const PIN_R = 5
export const TOUCH_R = 22

/** How far an input pin's hit band reaches out from the gate's left edge. */
export const HIT_OUT = PIN_REACH

const LABEL_OFFSET = 4

export type PinHandler = (pin: Pin, role: 'in' | 'out') => void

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
}

export function PinTarget({ node, pin, role, x, y, label, onPinClick, hitArea }: PinTargetProps) {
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

  return (
    <g>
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
          onClick={stopAndActivate}
          onKeyDown={handleKey}
        />
      )}
      <circle
        cx={x}
        cy={y}
        r={PIN_R}
        fill="#94a3b8"
        style={{ cursor: 'pointer' }}
        data-testid={`pin-dot-${node}-${role}-${pin}`}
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
  onPinClick?: PinHandler
}

export function GateShape({ node, highlight, dimmed, selected, onSelect, onPinClick }: GateShapeProps) {
  const inputCount = gateInputCount(node.gate)
  const h = inputCount === 1 ? GATE_H_SINGLE : GATE_H_DOUBLE
  const strokeColor = selected || highlight ? '#f59e0b' : '#666'
  const strokeWidth = selected || highlight ? 3 : 1.5

  const inputPins = Array.from({ length: inputCount }, (_, i) => {
    const pt = pinPoint(node, i, 'in')
    return { pin: i, x: pt.x, y: pt.y }
  })
  const outputPt = pinPoint(node, 0, 'out')

  return (
    <g
      role="button"
      aria-label={`gate ${node.gate}`}
      tabIndex={0}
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
      {/* Gate body */}
      <rect
        x={node.x}
        y={node.y}
        width={GATE_W}
        height={h}
        rx={8}
        ry={8}
        fill="#1e293b"
        stroke={strokeColor}
        strokeWidth={strokeWidth}
      />
      {/* Label */}
      <text
        x={node.x + GATE_W / 2}
        y={node.y + h / 2}
        textAnchor="middle"
        dominantBaseline="central"
        fill="#e2e8f0"
        fontSize={14}
        fontFamily="monospace"
        fontWeight={700}
      >
        {node.gate}
      </text>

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
            hitArea={{
              x: p.x - HIT_OUT,
              y: node.y + band.top,
              width: HIT_OUT + PIN_R,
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
      />
    </g>
  )
}

/**
 * Render an input node as a switch. The output pin is on the right edge.
 */
type SwitchNodeProps = {
  id: string
  label: string
  x: number
  y: number
  highlight?: boolean
  /** Outside the hint spotlight: fade it without moving it. */
  dimmed?: boolean
  value?: Bit
  onToggle?: () => void
  onPinClick?: PinHandler
}

export function SwitchNode({ id, label, x, y, highlight, dimmed, value, onToggle, onPinClick }: SwitchNodeProps) {
  const strokeColor = highlight ? '#f59e0b' : '#666'
  const outputPt = pinPoint({ id, kind: 'input', label, x, y }, 0, 'out')
  const on = value === 1

  return (
    <g
      role="button"
      aria-label={`switch ${label}`}
      aria-pressed={on}
      tabIndex={0}
      data-dimmed={dimmed ? 'true' : 'false'}
      className={dimmed ? 'lab-dim' : undefined}
      style={{ cursor: 'pointer' }}
      onClick={onToggle}
      onKeyDown={event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault()
          onToggle?.()
        }
      }}
    >
      <rect
        x={x}
        y={y}
        width={NODE_W}
        height={NODE_H}
        rx={4}
        ry={4}
        fill={on ? '#475569' : '#334155'}
        stroke={strokeColor}
        strokeWidth={highlight ? 3 : 1.5}
      />
      {/* Current bit, so the switch never relies on colour alone. */}
      <text
        x={x + NODE_W / 2}
        y={y + NODE_H / 2}
        textAnchor="middle"
        dominantBaseline="central"
        fill="#e2e8f0"
        fontSize={13}
        fontFamily="monospace"
        fontWeight={700}
      >
        {on ? 1 : 0}
      </text>
      <text
        x={x + NODE_W + LABEL_OFFSET}
        y={y + NODE_H / 2}
        textAnchor="start"
        dominantBaseline="central"
        fill="#e2e8f0"
        fontSize={13}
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
      />
    </g>
  )
}

/**
 * Render an output node as a bulb. The input pin is on the left edge.
 */
type BulbNodeProps = {
  id: string
  label: string
  x: number
  y: number
  highlight?: boolean
  /** Outside the hint spotlight: fade it without moving it. */
  dimmed?: boolean
  lit?: boolean
  onPinClick?: PinHandler
}

/**
 * A bulb is level furniture: it never selects and never deletes. Only its
 * input pin is interactive, so a stray Delete cannot remove the level output.
 */
export function BulbNode({ id, label, x, y, highlight, dimmed, lit, onPinClick }: BulbNodeProps) {
  const strokeColor = highlight ? '#f59e0b' : '#666'
  const inputPt = pinPoint({ id, kind: 'output', label, x, y }, 0, 'in')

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
      />
      <text
        x={x - LABEL_OFFSET}
        y={y + NODE_H / 2}
        textAnchor="end"
        dominantBaseline="central"
        fill="#e2e8f0"
        fontSize={13}
        fontFamily="monospace"
      >
        {label}
      </text>
      {/* Bulb circle */}
      <circle
        cx={x + NODE_W / 2}
        cy={y + NODE_H / 2}
        r={NODE_H / 2 - 2}
        fill={lit ? '#fbbf24' : '#1e293b'}
        stroke={strokeColor}
        strokeWidth={highlight ? 3 : 1.5}
      />
    </g>
  )
}
