import type { Circuit, CircuitNode, NodeId, Pin, Bit, Wire } from '../engine/types'
import { inputPinsOf, outputPinsOf, pinKey } from '../engine/graph'
import { gateInputCount } from '../engine/gates'

export type BoardState = {
  circuit: Circuit
  pendingWire: Pin | null
  selected: NodeId | null
  history: Circuit[]
}

export type BoardAction =
  | { type: 'ADD_NODE'; node: CircuitNode }
  | { type: 'MOVE_NODE'; id: NodeId; x: number; y: number }
  | { type: 'SELECT_NODE'; id: NodeId | null }
  | { type: 'DELETE_NODE'; id: NodeId }
  | { type: 'BEGIN_WIRE'; pin: Pin }
  | { type: 'COMPLETE_WIRE'; pin: Pin }
  | { type: 'CANCEL_WIRE' }
  | { type: 'SET_INPUT'; label: string; value: Bit }
  | { type: 'UNDO' }
  | { type: 'RESET'; circuit: Circuit }

const MAX_HISTORY = 50

/** Snap to nearest 24px grid, clamping negative values to 0 or above. */
export function snapToGrid(v: number): number {
  return Math.max(0, Math.round(v / 24) * 24)
}

/* ---------- SVG coordinate helpers ---------- */

export const GATE_W = 100
export const GATE_H_SINGLE = 48
export const GATE_H_DOUBLE = 64
export const NODE_W = 48
export const NODE_H = 24

/**
 * Return the SVG position (relative to the viewBox) of a specific pin on a node.
 * - Gate input pins are on the left edge, spaced evenly.
 * - Gate output pins (pin 0) are on the centre of the right edge.
 * - Input nodes have their output pin (pin 0) at centre-right.
 * - Output nodes have their input pin (pin 0) at centre-left.
 */
export function pinPoint(node: CircuitNode, pin: number, role: 'in' | 'out'): { x: number; y: number } {
  if (node.kind === 'input') {
    return { x: node.x + NODE_W, y: node.y + NODE_H / 2 }
  }
  if (node.kind === 'output') {
    return { x: node.x, y: node.y + NODE_H / 2 }
  }
  if (node.kind === 'gate') {
    const inputCount = gateInputCount(node.gate)
    const h = inputCount === 1 ? GATE_H_SINGLE : GATE_H_DOUBLE
    if (role === 'in') {
      const spacing = h / (inputCount + 1)
      return { x: node.x, y: node.y + spacing * (pin + 1) }
    }
    return { x: node.x + GATE_W, y: node.y + h / 2 }
  }
  // chip – treated like a 2-input gate until Task 14
  const chipH = GATE_H_DOUBLE
  if (role === 'in') {
    const spacing = chipH / 3
    return { x: node.x, y: node.y + spacing * (pin + 1) }
  }
  return { x: node.x + GATE_W, y: node.y + chipH / 2 }
}

function pushHistory(circuit: Circuit, history: Circuit[]): Circuit[] {
  const next = [...history, circuit]
  if (next.length > MAX_HISTORY) next.shift()
  return next
}

function snapNode(node: CircuitNode): CircuitNode {
  return { ...node, x: snapToGrid(node.x), y: snapToGrid(node.y) }
}

/**
 * Check whether completing the current pending wire to `target` would violate
 * wiring rules. Returns the reason string on failure, or null on success.
 * The reducer uses this; the UI calls it to show a shake message without
 * mutating state.
 */
export function wireError(state: BoardState, target: Pin): string | null {
  const from = state.pendingWire
  if (!from) return null

  const nodes = new Map(state.circuit.nodes.map(n => [n.id, n]))
  const sourceNode = nodes.get(from.node)
  const targetNode = nodes.get(target.node)
  if (!sourceNode) return 'Unknown source node.'
  if (!targetNode) return 'Unknown target node.'

  // Source must be an output pin
  if (!outputPinsOf(sourceNode).some(p => p.pin === from.pin)) {
    return 'Source is not an output pin.'
  }

  // Target must be an input pin
  if (!inputPinsOf(targetNode).some(p => p.pin === target.pin)) {
    return 'Target is an output pin; only input pins accept wires.'
  }

  // Single-driver: target input must not already have a wire
  const targetKey = pinKey(target)
  for (const wire of state.circuit.wires) {
    if (pinKey(wire.to) === targetKey) {
      return 'that input already has a wire'
    }
  }

  return null
}

export function boardReducer(state: BoardState, action: BoardAction): BoardState {
  switch (action.type) {
    case 'ADD_NODE': {
      return {
        ...state,
        circuit: {
          nodes: [...state.circuit.nodes, snapNode(action.node)],
          wires: state.circuit.wires,
        },
        history: pushHistory(state.circuit, state.history),
      }
    }

    case 'MOVE_NODE': {
      const nodes = state.circuit.nodes.map(n =>
        n.id === action.id ? { ...n, x: snapToGrid(action.x), y: snapToGrid(action.y) } : n,
      )
      return {
        ...state,
        circuit: { ...state.circuit, nodes },
        history: pushHistory(state.circuit, state.history),
      }
    }

    case 'SELECT_NODE': {
      /* Selection is UI state only: no circuit change and no undo step. */
      return { ...state, selected: action.id }
    }

    case 'DELETE_NODE': {
      const id = action.id
      const nodes = state.circuit.nodes.filter(n => n.id !== id)
      const wires = state.circuit.wires.filter(w => w.from.node !== id && w.to.node !== id)
      return {
        ...state,
        circuit: { nodes, wires },
        pendingWire: state.pendingWire?.node === id ? null : state.pendingWire,
        selected: state.selected === id ? null : state.selected,
        history: pushHistory(state.circuit, state.history),
      }
    }

    case 'BEGIN_WIRE': {
      return {
        ...state,
        pendingWire: action.pin,
        history: pushHistory(state.circuit, state.history),
      }
    }

    case 'COMPLETE_WIRE': {
      const from = state.pendingWire
      if (!from) return state
      const error = wireError(state, action.pin)
      if (error) return state
      const wire: Wire = { from, to: action.pin }
      return {
        ...state,
        circuit: {
          ...state.circuit,
          wires: [...state.circuit.wires, wire],
        },
        pendingWire: null,
        history: pushHistory(state.circuit, state.history),
      }
    }

    case 'CANCEL_WIRE': {
      return {
        ...state,
        pendingWire: null,
      }
    }

    case 'SET_INPUT': {
      return {
        ...state,
        history: pushHistory(state.circuit, state.history),
      }
    }

    case 'UNDO': {
      if (state.history.length === 0) return state
      const history = [...state.history]
      const previous = history.pop()!
      return {
        ...state,
        circuit: previous,
        selected: null,
        history,
      }
    }

    case 'RESET': {
      return {
        circuit: action.circuit,
        pendingWire: null,
        selected: null,
        history: [],
      }
    }

    default:
      return state
  }
}