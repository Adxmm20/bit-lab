import type { Circuit, CircuitNode, NodeId, Pin, Bit, Wire } from '../engine/types'

export type BoardState = {
  circuit: Circuit
  pendingWire: Pin | null
  selected: NodeId | null
  history: Circuit[]
}

export type BoardAction =
  | { type: 'ADD_NODE'; node: CircuitNode }
  | { type: 'MOVE_NODE'; id: NodeId; x: number; y: number }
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

function pushHistory(circuit: Circuit, history: Circuit[]): Circuit[] {
  const next = [...history, circuit]
  if (next.length > MAX_HISTORY) next.shift()
  return next
}

function snapNode(node: CircuitNode): CircuitNode {
  return { ...node, x: snapToGrid(node.x), y: snapToGrid(node.y) }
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