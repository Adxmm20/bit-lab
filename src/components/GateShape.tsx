import type { CircuitNode, Bit } from '../engine/types'
import { GATE_W, GATE_H_SINGLE, GATE_H_DOUBLE, NODE_W, NODE_H, pinPoint } from '../game/board'
import { gateInputCount } from '../engine/gates'

export const PIN_R = 5
export const TOUCH_R = 22

const LABEL_OFFSET = 4

type GateShapeProps = {
  node: CircuitNode & { kind: 'gate' }
  highlight?: boolean
  onPinClick?: (pin: { node: string; pin: number }, role: 'in' | 'out') => void
}

export function GateShape({ node, highlight, onPinClick }: GateShapeProps) {
  const inputCount = gateInputCount(node.gate)
  const h = inputCount === 1 ? GATE_H_SINGLE : GATE_H_DOUBLE
  const strokeColor = highlight ? '#f59e0b' : '#666'
  const strokeWidth = highlight ? 3 : 1.5

  const inputPins = Array.from({ length: inputCount }, (_, i) => {
    const pt = pinPoint(node, i, 'in')
    return { pin: i, x: pt.x, y: pt.y }
  })
  const outputPt = pinPoint(node, 0, 'out')
  const outputPins = [{ pin: 0, x: outputPt.x, y: outputPt.y }]

  function handlePin(pin: number, role: 'in' | 'out') {
    if (onPinClick) onPinClick({ node: node.id, pin }, role)
  }

  return (
    <g role="img" aria-label={`gate ${node.gate}`}>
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
      {inputPins.map(p => (
        <g key={`in-${p.pin}`}>
          <circle cx={p.x} cy={p.y} r={TOUCH_R} fill="transparent" style={{ cursor: 'pointer' }}
            data-testid={`pin-${node.id}-in-${p.pin}`}
            onClick={() => handlePin(p.pin, 'in')} />
          <circle cx={p.x} cy={p.y} r={PIN_R} fill="#94a3b8" />
        </g>
      ))}

      {/* Output pins */}
      {outputPins.map(p => (
        <g key={`out-${p.pin}`}>
          <circle cx={p.x} cy={p.y} r={TOUCH_R} fill="transparent" style={{ cursor: 'pointer' }}
            data-testid={`pin-${node.id}-out-${p.pin}`}
            onClick={() => handlePin(p.pin, 'out')} />
          <circle cx={p.x} cy={p.y} r={PIN_R} fill="#94a3b8" />
        </g>
      ))}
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
  value?: Bit
  onToggle?: () => void
  onPinClick?: (pin: { node: string; pin: number }, role: 'in' | 'out') => void
}

export function SwitchNode({ id, label, x, y, highlight, value, onToggle, onPinClick }: SwitchNodeProps) {
  const strokeColor = highlight ? '#f59e0b' : '#666'
  const outputPt = pinPoint({ id, kind: 'input', label, x, y }, 0, 'out')
  const on = value === 1

  return (
    <g
      role="button"
      aria-label={`switch ${label}`}
      aria-pressed={on}
      tabIndex={0}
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
      <g>
        <circle
          cx={outputPt.x}
          cy={outputPt.y}
          r={TOUCH_R}
          fill="transparent"
          style={{ cursor: 'pointer' }}
          data-testid={`pin-${id}-out-0`}
          onClick={event => {
            event.stopPropagation()
            onPinClick?.({ node: id, pin: 0 }, 'out')
          }}
        />
        <circle cx={outputPt.x} cy={outputPt.y} r={PIN_R} fill="#94a3b8" />
      </g>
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
  lit?: boolean
  onPinClick?: (pin: { node: string; pin: number }, role: 'in' | 'out') => void
}

export function BulbNode({ id, label, x, y, highlight, lit, onPinClick }: BulbNodeProps) {
  const strokeColor = highlight ? '#f59e0b' : '#666'
  const inputPt = pinPoint({ id, kind: 'output', label, x, y }, 0, 'in')

  return (
    <g role="img" aria-label={`bulb ${label}`} data-testid={`bulb-${id}`} data-lit={lit ? 'true' : 'false'}>
      {/* Input pin */}
      <g>
        <circle cx={inputPt.x} cy={inputPt.y} r={TOUCH_R} fill="transparent" style={{ cursor: 'pointer' }}
          data-testid={`pin-${id}-in-0`}
          onClick={() => onPinClick?.({ node: id, pin: 0 }, 'in')} />
        <circle cx={inputPt.x} cy={inputPt.y} r={PIN_R} fill="#94a3b8" />
      </g>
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