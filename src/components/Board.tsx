import type { BoardState, BoardAction } from '../game/board'
import { NODE_W, pinPoint } from '../game/board'
import { gateInputCount } from '../engine/gates'
import type { CircuitNode, NodeId, GateKind } from '../engine/types'
import type { Level } from '../game/levels/types'
import { GateShape, SwitchNode, BulbNode } from './GateShape'
import { WirePath } from './WirePath'

const PADDING = 40

type BoardProps = {
  state: BoardState
  dispatch: React.Dispatch<BoardAction>
  level: Level
  highlight: Set<NodeId>
}

/**
 * Build positions for the spec-level inputs and outputs.
 * These are rendered as switches (left side) and bulbs (right side).
 */
function specIO(level: Level) {
  const spacing = 80
  const startY = 80
  const inputX = PADDING
  const outputX = level.board.w + PADDING - NODE_W

  const inputs = level.spec.inputs.map((label, i) => ({
    id: `in:${label}`,
    label,
    x: inputX,
    y: startY + i * spacing,
  }))
  const outputs = level.spec.outputs.map((label, i) => ({
    id: `out:${label}`,
    label,
    x: outputX,
    y: startY + i * spacing,
  }))

  return { inputs, outputs }
}

export function Board({ state, dispatch, level, highlight }: BoardProps) {
  void dispatch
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