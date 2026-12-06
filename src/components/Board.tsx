import type React from 'react'
import type { BoardState, BoardAction } from '../game/board'
import { NODE_W, pinPoint, wireError } from '../game/board'
import { gateInputCount } from '../engine/gates'
import type { Bit, CircuitNode, NodeId, GateKind, Pin } from '../engine/types'
import type { Level } from '../game/levels/types'
import { GateShape, SwitchNode, BulbNode } from './GateShape'
import { WirePath } from './WirePath'

const PADDING = 40

type BoardProps = {
  state: BoardState
  dispatch: React.Dispatch<BoardAction>
  level: Level
  highlight: Set<NodeId>
  /** Live values by label: switch states for inputs, simulated bits for bulbs. */
  values?: Record<string, Bit>
  /** Called when the player clicks a switch body. */
  onToggleInput?: (label: string) => void
}

/**
 * Build positions for the spec-level inputs and outputs.
 * These are rendered as switches (left side) and bulbs (right side).
 * Pins are spread evenly across the board height so they never overflow,
 * capped at 80px spacing so 1-3 pins still look reasonable.
 */
function specIO(level: Level) {
  const inputX = PADDING
  const outputX = level.board.w + PADDING - NODE_W
  const usableH = level.board.h - PADDING * 2

  function positions(labels: string[], x: number, prefix: string) {
    const count = labels.length
    if (count === 0) return []
    const spacing = count === 1 ? 0 : Math.min(80, usableH / (count + 1))
    const firstY = count === 1 ? PADDING + usableH / 2 - 12 : PADDING + spacing
    return labels.map((label, i) => ({
      id: `${prefix}:${label}`,
      label,
      x,
      y: firstY + i * spacing,
    }))
  }

  const inputs = positions(level.spec.inputs, inputX, 'in')
  const outputs = positions(level.spec.outputs, outputX, 'out')

  return { inputs, outputs }
}

/**
 * The spec's switches and bulbs as circuit nodes. They are rendered from
 * `level.spec`, but they must also exist in the circuit so wires can start and
 * end on them and so `evaluateCircuit` can read the inputs and publish outputs.
 */
export function specNodes(level: Level): CircuitNode[] {
  const { inputs, outputs } = specIO(level)
  return [
    ...inputs.map(i => ({ id: i.id, kind: 'input' as const, label: i.label, x: i.x, y: i.y })),
    ...outputs.map(o => ({ id: o.id, kind: 'output' as const, label: o.label, x: o.x, y: o.y })),
  ]
}

export function Board({ state, dispatch, level, highlight, values, onToggleInput }: BoardProps) {
  const { inputs, outputs } = specIO(level)
  const sx = -PADDING
  const sy = -PADDING
  const sw = level.board.w + 2 * PADDING
  const sh = level.board.h + 2 * PADDING

  /* Build a lookup from node id → node for wire endpoint resolution. */
  const nodeMap = new Map<string, CircuitNode>()
  for (const n of state.circuit.nodes) {
    nodeMap.set(n.id, n)
  }

  /**
   * Click-to-wire: an output pin starts a wire, an input pin finishes it.
   * Illegal targets are simply ignored — the pending wire stays live so the
   * player can pick a different pin.
   */
  function handlePin(pin: Pin, role: 'in' | 'out') {
    if (role === 'out') {
      dispatch({ type: 'BEGIN_WIRE', pin })
      return
    }
    if (!state.pendingWire) return
    if (wireError(state, pin) === null) {
      dispatch({ type: 'COMPLETE_WIRE', pin })
    }
  }

  return (
    <div
      style={{
        background: '#0f172a',
        borderRadius: 8,
        overflow: 'hidden',
        border: '1px solid #334155',
      }}
    >
      <svg
        viewBox={`${sx} ${sy} ${sw} ${sh}`}
        style={{ width: '100%', height: 'auto', display: 'block' }}
        role="img"
        aria-label="circuit board"
      >
        <defs>
          <pattern
            id="dot-grid"
            width={24}
            height={24}
            patternUnits="userSpaceOnUse"
          >
            <circle cx={12} cy={12} r={1.5} fill="#1e293b" />
          </pattern>
        </defs>
        <rect x={sx} y={sy} width={sw} height={sh} fill="url(#dot-grid)" />

        {/* Wires (render first so they appear behind nodes) */}
        {state.circuit.wires.map((wire, i) => {
          const fromNode = nodeMap.get(wire.from.node)
          const toNode = nodeMap.get(wire.to.node)
          if (!fromNode || !toNode) return null
          const from = pinPoint(fromNode, wire.from.pin, 'out')
          const to = pinPoint(toNode, wire.to.pin, 'in')
          return <WirePath key={i} from={from} to={to} />
        })}

        {/* Spec inputs → switches */}
        {inputs.map(inp => (
          <SwitchNode
            key={inp.id}
            id={inp.id}
            label={inp.label}
            x={inp.x}
            y={inp.y}
            highlight={highlight.has(inp.id)}
            value={values?.[inp.label]}
            onToggle={onToggleInput ? () => onToggleInput(inp.label) : undefined}
            onPinClick={handlePin}
          />
        ))}

        {/* Spec outputs → bulbs */}
        {outputs.map(out => (
          <BulbNode
            key={out.id}
            id={out.id}
            label={out.label}
            x={out.x}
            y={out.y}
            highlight={highlight.has(out.id)}
            lit={values?.[out.label] === 1}
            onPinClick={handlePin}
          />
        ))}

        {/* Circuit nodes (gates and chips) */}
        {state.circuit.nodes
          .filter(n => n.kind === 'gate' || n.kind === 'chip')
          .map(node => (
            <GateShape
              key={node.id}
              node={node as CircuitNode & { kind: 'gate' }}
              highlight={highlight.has(node.id)}
              onPinClick={handlePin}
            />
          ))}
      </svg>
    </div>
  )
}

/**
 * Determine whether a gate node at the given position would have 1 or 2 inputs.
 * Exported for use by palette / placement UI in later tasks.
 */
export function gateHeight(kind: GateKind): number {
  return gateInputCount(kind) === 1 ? 48 : 64
}

export { pinPoint } from '../game/board'