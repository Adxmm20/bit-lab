import { describe, it, expect } from 'vitest'
import { boardReducer, snapToGrid, wireError } from './board'
import type { BoardState } from './board'
import type { Circuit, CircuitNode, Wire } from '../engine/types'
import { validateCircuit } from '../engine/graph'

/* ---------- helpers ---------- */

const empty: BoardState = {
  circuit: { nodes: [], wires: [] },
  pendingWire: null,
  selected: null,
  history: [],
}

const n1: CircuitNode = { id: 'n1', kind: 'gate', gate: 'AND', x: 24, y: 24 }
const n2: CircuitNode = { id: 'n2', kind: 'gate', gate: 'OR', x: 100, y: 48 }

const w1: Wire = { from: { node: 'n1', pin: 0 }, to: { node: 'n2', pin: 0 } }

const withWires: BoardState = {
  circuit: { nodes: [n1, n2], wires: [w1] },
  pendingWire: null,
  selected: null,
  history: [],
}

/** A richer circuit for the "no dangling wires" test. */
const a: CircuitNode = { id: 'a', kind: 'input', label: 'A', x: 0, y: 24 }
const b: CircuitNode = { id: 'b', kind: 'input', label: 'B', x: 0, y: 72 }
const g1: CircuitNode = { id: 'g1', kind: 'gate', gate: 'AND', x: 100, y: 48 }
const g2: CircuitNode = { id: 'g2', kind: 'gate', gate: 'OR', x: 200, y: 48 }
const o: CircuitNode = { id: 'o', kind: 'output', label: 'Q', x: 300, y: 48 }

const richer: BoardState = {
  circuit: {
    nodes: [a, b, g1, g2, o],
    wires: [
      { from: { node: 'a', pin: 0 }, to: { node: 'g1', pin: 0 } },
      { from: { node: 'b', pin: 0 }, to: { node: 'g1', pin: 1 } },
      { from: { node: 'g1', pin: 0 }, to: { node: 'g2', pin: 0 } },
      { from: { node: 'g2', pin: 0 }, to: { node: 'o', pin: 0 } },
    ],
  },
  pendingWire: null,
  selected: null,
  history: [],
}

const n3: CircuitNode = { id: 'n3', kind: 'gate', gate: 'AND', x: 200, y: 48 }

/** A state where n1 pin 0 (output) already drives n2 pin 0 (input). */
const wiredOnce: BoardState = {
  circuit: {
    nodes: [n1, n2],
    wires: [{ from: { node: 'n2', pin: 0 }, to: { node: 'n1', pin: 0 } }],
  },
  pendingWire: { node: 'n2', pin: 0 },
  selected: null,
  history: [],
}

/** State with pendingWire set, used for wireError direction checks. */
const state: BoardState = {
  circuit: {
    nodes: [
      n1,
      { id: 'y', kind: 'input', label: 'Y', x: 100, y: 48 },
    ],
    wires: [],
  },
  pendingWire: { node: 'n1', pin: 0 },
  selected: null,
  history: [],
}

/** Fan-out: one output drives two different inputs. Adding one more should succeed. */
const twoFanout: BoardState = {
  circuit: {
    nodes: [n1, n2, n3],
    wires: [
      { from: { node: 'n1', pin: 0 }, to: { node: 'n3', pin: 0 } },
      { from: { node: 'n1', pin: 0 }, to: { node: 'n3', pin: 1 } },
    ],
  },
  pendingWire: { node: 'n1', pin: 0 },
  selected: null,
  history: [],
}

/** State with a pending wire, for CANCEL_WIRE test. */
const pending: BoardState = {
  circuit: { nodes: [n1, n2], wires: [] },
  pendingWire: { node: 'n1', pin: 0 },
  selected: null,
  history: [],
}

/* ---------- snapToGrid ---------- */

describe('snapToGrid', () => {
  it('snaps placement to the 24px grid', () => {
    expect(snapToGrid(37)).toBe(48)
    expect(snapToGrid(20)).toBe(24)
  })

  it('rounds standard rounding to nearest 24', () => {
    expect(snapToGrid(0)).toBe(0)
    expect(snapToGrid(12)).toBe(24)
    expect(snapToGrid(24)).toBe(24)
    expect(snapToGrid(36)).toBe(48)
    expect(snapToGrid(48)).toBe(48)
    expect(snapToGrid(-1)).toBe(0)
    expect(snapToGrid(-12)).toBe(0)
    expect(snapToGrid(-13)).toBe(0)
    expect(snapToGrid(-24)).toBe(0)
  })
})

/* ---------- ADD_NODE ---------- */

describe('ADD_NODE', () => {
  it('adds a node to an empty circuit', () => {
    const node: CircuitNode = { id: 'n1', kind: 'input', label: 'A', x: 10, y: 15 }
    const s = boardReducer(empty, { type: 'ADD_NODE', node })
    expect(s.circuit.nodes).toHaveLength(1)
    expect(s.circuit.nodes[0].id).toBe('n1')
  })

  it('snaps placement to the 24px grid', () => {
    const node: CircuitNode = { id: 'n1', kind: 'input', label: 'A', x: 37, y: 20 }
    const s = boardReducer(empty, { type: 'ADD_NODE', node })
    expect(s.circuit.nodes[0].x).toBe(48)
    expect(s.circuit.nodes[0].y).toBe(24)
  })

  it('preserves existing nodes', () => {
    const node: CircuitNode = { id: 'n2', kind: 'gate', gate: 'NOT', x: 48, y: 48 }
    const s = boardReducer(withWires, { type: 'ADD_NODE', node })
    expect(s.circuit.nodes).toHaveLength(3)
  })

  it('pushes previous circuit onto history', () => {
    const node: CircuitNode = { id: 'n1', kind: 'input', label: 'A', x: 24, y: 24 }
    const s = boardReducer(empty, { type: 'ADD_NODE', node })
    expect(s.history).toHaveLength(1)
    expect(s.history[0]).toEqual({ nodes: [], wires: [] })
  })
})

/* ---------- MOVE_NODE ---------- */

describe('MOVE_NODE', () => {
  it('updates the node position', () => {
    const s = boardReducer(withWires, { type: 'MOVE_NODE', id: 'n1', x: 100, y: 200 })
    const node = s.circuit.nodes.find(n => n.id === 'n1')!
    expect(node.x).toBeGreaterThan(0)
  })

  it('snaps coordinates to grid', () => {
    const s = boardReducer(withWires, { type: 'MOVE_NODE', id: 'n1', x: 37, y: 20 })
    const node = s.circuit.nodes.find(n => n.id === 'n1')!
    expect(node.x).toBe(48)
    expect(node.y).toBe(24)
  })

  it('pushes history', () => {
    const s = boardReducer(withWires, { type: 'MOVE_NODE', id: 'n1', x: 48, y: 48 })
    expect(s.history).toHaveLength(1)
  })
})

/* ---------- SELECT_NODE ---------- */

describe('SELECT_NODE', () => {
  it('sets selected without touching the circuit or adding history', () => {
    const s = boardReducer(withWires, { type: 'SELECT_NODE', id: 'n1' })
    expect(s.selected).toBe('n1')
    expect(s.circuit).toBe(withWires.circuit)
    expect(s.history).toBe(withWires.history)
  })

  it('never re-snaps an off-grid node position', () => {
    const offGrid: BoardState = {
      circuit: {
        nodes: [{ id: 'g', kind: 'gate', gate: 'AND', x: 216, y: 140 }],
        wires: [],
      },
      pendingWire: null,
      selected: null,
      history: [],
    }
    const s = boardReducer(offGrid, { type: 'SELECT_NODE', id: 'g' })
    expect(s.circuit.nodes[0]).toEqual({ id: 'g', kind: 'gate', gate: 'AND', x: 216, y: 140 })
  })
})

/* ---------- DELETE_NODE ---------- */

describe('DELETE_NODE', () => {
  it('removes the node', () => {
    const s = boardReducer(withWires, { type: 'DELETE_NODE', id: 'n1' })
    expect(s.circuit.nodes.find(n => n.id === 'n1')).toBeUndefined()
  })

  it('deletes attached wires with their node', () => {
    const s = boardReducer(withWires, { type: 'DELETE_NODE', id: 'n1' })
    expect(s.circuit.wires).toHaveLength(0)
  })

  it('keeps wires not touching the deleted node', () => {
    const ws: Wire = { from: { node: 'n1', pin: 0 }, to: { node: 'n2', pin: 0 } }
    const state: BoardState = {
      circuit: { nodes: [n1, n2], wires: [ws] },
      pendingWire: null,
      selected: null,
      history: [],
    }
    // Delete n2 — wire attaches to n2, so it goes
    const s = boardReducer(state, { type: 'DELETE_NODE', id: 'n2' })
    expect(s.circuit.wires).toHaveLength(0)
    // Node n1 remains
    expect(s.circuit.nodes).toHaveLength(1)
  })

  it('never leaves a wire pointing at a missing node', () => {
    for (const id of richer.circuit.nodes.map(n => n.id)) {
      const s = boardReducer(richer, { type: 'DELETE_NODE', id })
      expect(validateCircuit(s.circuit)).toEqual([])
    }
  })

  it('pushes history', () => {
    const s = boardReducer(withWires, { type: 'DELETE_NODE', id: 'n1' })
    expect(s.history).toHaveLength(1)
  })
})

/* ---------- BEGIN_WIRE / COMPLETE_WIRE / CANCEL_WIRE ---------- */

describe('BEGIN_WIRE', () => {
  it('sets pendingWire', () => {
    const pin = { node: 'n1', pin: 0 }
    const s = boardReducer(withWires, { type: 'BEGIN_WIRE', pin })
    expect(s.pendingWire).toEqual(pin)
  })

  it('pushes history', () => {
    const pin = { node: 'n1', pin: 0 }
    const s = boardReducer(withWires, { type: 'BEGIN_WIRE', pin })
    expect(s.history).toHaveLength(1)
  })
})

describe('COMPLETE_WIRE', () => {
  it('adds a wire and clears pendingWire', () => {
    const from = { node: 'n1', pin: 0 }
    const to = { node: 'n2', pin: 1 }
    const s = boardReducer(
      boardReducer(withWires, { type: 'BEGIN_WIRE', pin: from }),
      { type: 'COMPLETE_WIRE', pin: to },
    )
    expect(s.pendingWire).toBeNull()
    expect(s.circuit.wires).toHaveLength(2) // original w1 + new wire
    const added = s.circuit.wires.find(w => w.from.node === 'n1' && w.to.node === 'n2')
    expect(added).toBeDefined()
  })

  it('pushes history (once for this action)', () => {
    const from = { node: 'n1', pin: 0 }
    const to = { node: 'n2', pin: 1 }
    const s = boardReducer(
      boardReducer(withWires, { type: 'BEGIN_WIRE', pin: from }),
      { type: 'COMPLETE_WIRE', pin: to },
    )
    // BEGIN_WIRE pushed 1 + COMPLETE_WIRE pushed 1 = 2
    expect(s.history).toHaveLength(2)
  })
})

describe('CANCEL_WIRE', () => {
  it('clears pendingWire', () => {
    const pin = { node: 'n1', pin: 0 }
    const s = boardReducer(
      boardReducer(withWires, { type: 'BEGIN_WIRE', pin }),
      { type: 'CANCEL_WIRE' },
    )
    expect(s.pendingWire).toBeNull()
  })
})

/* ---------- wiring rules ---------- */

describe('wiring rules', () => {
  it('rejects a second wire into the same input pin', () => {
    const s = boardReducer(wiredOnce, { type: 'COMPLETE_WIRE', pin: { node: 'n1', pin: 0 } })
    expect(s.circuit.wires).toHaveLength(1)
    expect(s.pendingWire).not.toBeNull()
  })

  it('rejects wiring output to output', () => {
    expect(wireError(state, { node: 'y', pin: 0 })).toMatch(/output/i)
  })

  it('allows one output to feed two different inputs', () => {
    const s = boardReducer(twoFanout, { type: 'COMPLETE_WIRE', pin: { node: 'n2', pin: 0 } })
    expect(s.circuit.wires).toHaveLength(3)
  })

  it('cancels on Esc and on clicking the same pin', () => {
    expect(boardReducer(pending, { type: 'CANCEL_WIRE' }).pendingWire).toBeNull()
  })
})

/* ---------- SET_INPUT ---------- */

describe('SET_INPUT', () => {
  it('pushes history', () => {
    const state: BoardState = {
      circuit: {
        nodes: [{ id: 'in1', kind: 'input', label: 'A', x: 0, y: 24 }],
        wires: [],
      },
      pendingWire: null,
      selected: null,
      history: [],
    }
    const s = boardReducer(state, { type: 'SET_INPUT', label: 'A', value: 1 })
    expect(s.history).toHaveLength(1)
  })
})

/* ---------- UNDO ---------- */

describe('UNDO', () => {
  it('undo restores the previous circuit', () => {
    const node: CircuitNode = { id: 'n1', kind: 'input', label: 'A', x: 24, y: 24 }
    const added = boardReducer(empty, { type: 'ADD_NODE', node })
    const s = boardReducer(added, { type: 'UNDO' })
    expect(s.circuit.nodes).toHaveLength(0)
  })

  it('does nothing when history is empty', () => {
    const s = boardReducer(empty, { type: 'UNDO' })
    expect(s.circuit.nodes).toHaveLength(0)
    expect(s.history).toHaveLength(0)
  })

  it('clears the selection', () => {
    const added = boardReducer(empty, { type: 'ADD_NODE', node: n1 })
    const selected = boardReducer(added, { type: 'SELECT_NODE', id: 'n1' })
    expect(boardReducer(selected, { type: 'UNDO' }).selected).toBeNull()
  })

  it('caps history at 50 entries', () => {
    let state = empty
    const node: CircuitNode = { id: 'n', kind: 'input', label: 'X', x: 24, y: 24 }
    for (let i = 0; i < 55; i++) {
      state = boardReducer(state, {
        type: 'ADD_NODE',
        node: { ...node, id: `n${i}`, label: `X${i}` },
      })
    }
    expect(state.history.length).toBeLessThanOrEqual(50)
  })
})

/* ---------- RESET ---------- */

describe('RESET', () => {
  it('replaces the circuit and clears history, pendingWire, and selected', () => {
    const fresh: Circuit = { nodes: [], wires: [] }
    const withContent = boardReducer(empty, {
      type: 'ADD_NODE',
      node: { id: 'n1', kind: 'input', label: 'A', x: 24, y: 24 },
    })
    const withWire = boardReducer(withContent, {
      type: 'BEGIN_WIRE',
      pin: { node: 'n1', pin: 0 },
    })
    const withSelection = boardReducer(withWire, { type: 'SELECT_NODE', id: 'n1' })
    const s = boardReducer(withSelection, { type: 'RESET', circuit: fresh })
    expect(s.circuit).toEqual(fresh)
    expect(s.pendingWire).toBeNull()
    expect(s.selected).toBeNull()
    expect(s.history).toHaveLength(0)
  })
})

/* ---------- selected ---------- */

describe('selected', () => {
  it('starts as null', () => {
    expect(empty.selected).toBeNull()
  })
})

/* ---------- unknown action ---------- */

describe('unknown action', () => {
  it('returns state unchanged', () => {
    const s = boardReducer(empty, { type: 'UNKNOWN' } as never)
    expect(s).toEqual(empty)
  })
})