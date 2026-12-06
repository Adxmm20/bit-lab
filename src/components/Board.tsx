import type React from 'react'
import type { BoardState, BoardAction } from '../game/board'
import { NODE_W, NODE_H, chipCountsOf, pinPoint, wireError } from '../game/board'
import { gateInputCount } from '../engine/gates'
import type { Bit, CircuitNode, NodeId, GateKind, Pin, ChipMap } from '../engine/types'
import type { Level } from '../game/levels/types'
import { getLevel } from '../game/levels'
import { GateShape, SwitchNode, BulbNode } from './GateShape'
import type { IOLabelSide } from './GateShape'
import { ChipShape } from './ChipShape'
import { WirePath } from './WirePath'

const PADDING = 40

/** I/O bodies grow to fill the board, but never crowd their labels. */
const MIN_IO_H = 24
const MAX_IO_H = 56
/** Vertical room a label needs between two stacked bodies. */
const LABEL_ROOM = 20
/** Room kept to the right of a bulb column whose names sit beside it. */
const LABEL_GUTTER = 56

/**
 * `wireError` speaks in engine terms ("Unknown source node."). Players only
 * ever see switches, bulbs, gates and wires, so translate at the UI boundary.
 */
function playerWireMessage(error: string): string {
  if (/unknown (source|target) node/i.test(error)) {
    return 'That wire has nothing on one end.'
  }
  return error
}

type BoardProps = {
  state: BoardState
  dispatch: React.Dispatch<BoardAction>
  level: Level
  highlight: Set<NodeId>
  /** Chip level ids mapped to the circuits they run, for rendering and wiring. */
  chips?: ChipMap
  /** Live values by label: switch states for inputs, simulated bits for bulbs. */
  values?: Record<string, Bit>
  /** Called when the player clicks a switch body. */
  onToggleInput?: (label: string) => void
  /** Called with a player-facing reason when a wire cannot be completed. */
  onWireRejected?: (msg: string) => void
  /** Brief amber pulse along every wire after a level is solved. */
  pulse?: boolean
  /** Tap-to-place: called with board coordinates when empty bench is tapped. */
  onPlaceAt?: (point: { x: number; y: number }) => void
  /** Keyboard placement: Enter/Space on the board while a part is armed. */
  onPlaceKey?: () => void
  /** Minimum width on phones so the fixed-grid board scrolls instead of shrinking. */
  minWidth?: number
}

/** A chip's label is the level title it was built from, never its raw id. */
function chipTitle(levelId: string): string {
  return getLevel(levelId)?.title ?? levelId
}

/**
 * A chip map that always resolves the chip being drawn. The level screen
 * passes the full map; if a Board is rendered without one, the level registry
 * still gives the chip its real pin list instead of a pinless, collapsed body.
 */
function chipContext(chips: ChipMap | undefined, levelId: string): ChipMap {
  if (chips?.[levelId]) return chips
  const reference = getLevel(levelId)?.reference
  return reference ? { ...(chips ?? {}), [levelId]: reference } : (chips ?? {})
}

/** Pin endpoint for a node, passing chip counts only where the type requires it. */
function pinAt(node: CircuitNode, pin: number, role: 'in' | 'out', chips?: ChipMap) {
  return node.kind === 'chip'
    ? pinPoint(node, pin, role, chipCountsOf(node, chips))
    : pinPoint(node, pin, role)
}

/**
 * Build positions for the spec-level inputs and outputs.
 * These are rendered as switches (left side) and bulbs (right side).
 *
 * The bodies are sized to the space available: a two-input level gets tall,
 * tactile switches, while level 8's eight switches shrink just enough that
 * their names move beside them instead of colliding.
 */
function specIO(level: Level) {
  const inputX = PADDING
  const outputX = level.board.w + PADDING - NODE_W
  const usableH = level.board.h - PADDING * 2

  function positions(labels: string[], x: number, prefix: string, kind: 'input' | 'output') {
    const count = labels.length
    if (count === 0) return []
    const spacing = count === 1 ? 0 : Math.min(80, usableH / (count + 1))
    const height =
      count === 1
        ? MAX_IO_H
        : Math.max(MIN_IO_H, Math.min(MAX_IO_H, spacing - LABEL_ROOM))
    const span = (count - 1) * spacing + height
    const top = PADDING + (usableH - span) / 2
    const labelFits = count === 1 || spacing - height >= LABEL_ROOM

    return labels.map((label, i) => {
      const bodyTop = top + i * spacing
      const centerY = bodyTop + height / 2
      const labelSide: IOLabelSide =
        kind === 'input'
          ? labelFits
            ? 'above'
            : 'left'
          : labelFits
            ? 'below'
            : 'right'
      return {
        id: `${prefix}:${label}`,
        label,
        x,
        /* The logical pin sits at the centre of the drawn body. */
        y: centerY - NODE_H / 2,
        height,
        labelSide,
      }
    })
  }

  const inputs = positions(level.spec.inputs, inputX, 'in', 'input')
  const outputs = positions(level.spec.outputs, outputX, 'out', 'output')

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

export function Board({
  state,
  dispatch,
  level,
  highlight,
  chips,
  values,
  onToggleInput,
  onWireRejected,
  pulse,
  onPlaceAt,
  onPlaceKey,
  minWidth,
}: BoardProps) {
  const { inputs, outputs } = specIO(level)
  const sx = -PADDING
  const sy = -PADDING
  const needsRightGutter = outputs.some(out => out.labelSide === 'right')
  const sw = level.board.w + 2 * PADDING + (needsRightGutter ? LABEL_GUTTER : 0)
  const sh = level.board.h + 2 * PADDING
  const spotlightOn = highlight.size > 0

  /* Build a lookup from node id → node for wire endpoint resolution. */
  const nodeMap = new Map<string, CircuitNode>()
  for (const n of state.circuit.nodes) {
    nodeMap.set(n.id, n)
  }

  /**
   * Click-to-wire: an output pin starts a wire, a second pin finishes it.
   * Clicking the same pin again cancels. Rejected targets still dispatch so the
   * reducer stays the single authority on wiring rules; the message only drives
   * the shake/flash in the level screen.
   */
  function handlePin(pin: Pin, role: 'in' | 'out') {
    const pending = state.pendingWire

    if (!pending) {
      if (role === 'out') {
        dispatch({ type: 'BEGIN_WIRE', pin })
      } else {
        onWireRejected?.('Start a wire from an output pin, then click where it should go.')
      }
      return
    }

    if (pending.node === pin.node && pending.pin === pin.pin) {
      dispatch({ type: 'CANCEL_WIRE' })
      return
    }

    const error = wireError(state, pin, chips)
    if (error) onWireRejected?.(playerWireMessage(error))
    dispatch({ type: 'COMPLETE_WIRE', pin })
  }

  function selectNode(node: CircuitNode) {
    dispatch({ type: 'SELECT_NODE', id: node.id })
  }

  function handleBoardKey(event: React.KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      if (state.pendingWire) {
        event.preventDefault()
        dispatch({ type: 'CANCEL_WIRE' })
      }
      return
    }

    if ((event.key === 'Enter' || event.key === ' ') && onPlaceKey) {
      event.preventDefault()
      onPlaceKey()
      return
    }

    if (event.key === 'Delete' || event.key === 'Backspace') {
      const selectedNode = state.circuit.nodes.find(node => node.id === state.selected)
      // Switches and bulbs are level furniture: only gates and chips are deletable.
      if (!selectedNode || (selectedNode.kind !== 'gate' && selectedNode.kind !== 'chip')) return
      event.preventDefault()
      dispatch({ type: 'DELETE_NODE', id: selectedNode.id })
    }
  }

  /** Tap on empty bench while a part is armed: place it where the player tapped. */
  function handleBoardClick(event: React.MouseEvent<HTMLDivElement>) {
    if (!onPlaceAt) return
    const target = event.target as Element
    const onBench =
      target.tagName.toLowerCase() === 'svg' || target.getAttribute('data-board-bg') === 'true'
    if (!onBench) return

    const svg = event.currentTarget.querySelector('svg')
    if (!svg) return
    const rect = svg.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return

    onPlaceAt({
      x: -PADDING + ((event.clientX - rect.left) / rect.width) * sw,
      y: -PADDING + ((event.clientY - rect.top) / rect.height) * sh,
    })
  }

  return (
    <div
      tabIndex={0}
      aria-label="circuit board area"
      data-pulse={pulse ? 'true' : 'false'}
      onKeyDown={handleBoardKey}
      onClick={handleBoardClick}
      style={{
        background: 'var(--lab-board)',
        borderRadius: 8,
        overflow: 'hidden',
        border: '1px solid var(--lab-line)',
        minWidth,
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
            <circle cx={12} cy={12} r={1.5} fill="var(--lab-grid)" />
          </pattern>
        </defs>
        <rect
          data-board-bg="true"
          x={sx}
          y={sy}
          width={sw}
          height={sh}
          fill="url(#dot-grid)"
        />

        {/* Wires (render first so they appear behind nodes) */}
        {state.circuit.wires.map((wire, i) => {
          const fromNode = nodeMap.get(wire.from.node)
          const toNode = nodeMap.get(wire.to.node)
          if (!fromNode || !toNode) return null
          const from = pinAt(fromNode, wire.from.pin, 'out', chips)
          const to = pinAt(toNode, wire.to.pin, 'in', chips)
          const inSpotlight = highlight.has(wire.from.node) && highlight.has(wire.to.node)
          return (
            <WirePath
              key={i}
              from={from}
              to={to}
              active={pulse}
              highlighted={spotlightOn && inSpotlight}
              dimmed={spotlightOn && !inSpotlight}
            />
          )
        })}

        {/* Spec inputs → switches */}
        {inputs.map(inp => (
          <SwitchNode
            key={inp.id}
            id={inp.id}
            label={inp.label}
            x={inp.x}
            y={inp.y}
            height={inp.height}
            labelSide={inp.labelSide}
            highlight={highlight.has(inp.id)}
            dimmed={spotlightOn && !highlight.has(inp.id)}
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
            height={out.height}
            labelSide={out.labelSide}
            highlight={highlight.has(out.id)}
            dimmed={spotlightOn && !highlight.has(out.id)}
            lit={values?.[out.label] === 1}
            onPinClick={handlePin}
          />
        ))}

        {/* Circuit nodes (gates and chips) */}
        {state.circuit.nodes
          .filter(n => n.kind === 'gate' || n.kind === 'chip')
          .map(node => {
            if (node.kind === 'gate') {
              return (
                <GateShape
                  key={node.id}
                  node={node}
                  highlight={highlight.has(node.id)}
                  dimmed={spotlightOn && !highlight.has(node.id)}
                  selected={state.selected === node.id}
                  onSelect={() => selectNode(node)}
                  onPinClick={handlePin}
                />
              )
            }

            const context = chipContext(chips, node.levelId)
            return (
              <ChipShape
                key={node.id}
                node={node}
                title={chipTitle(node.levelId)}
                chips={context}
                highlight={highlight.has(node.id)}
                dimmed={spotlightOn && !highlight.has(node.id)}
                selected={state.selected === node.id}
                onSelect={() => selectNode(node)}
                onPinClick={handlePin}
              />
            )
          })}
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
