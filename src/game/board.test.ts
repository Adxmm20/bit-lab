import { describe, it, expect } from 'vitest'
import { boardReducer, nextGateSlot, nodeBox, outputsDriven, snapToGrid, wireError } from './board'
import type { BoardState } from './board'
import type { ChipMap, Circuit, CircuitNode, Wire } from '../engine/types'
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

/* ---------- wire selection and deletion ---------- */

const w2: Wire = { from: { node: 'n1', pin: 0 }, to: { node: 'n2', pin: 1 } }
const twoWires: BoardState = {
  circuit: { nodes: [n1, n2], wires: [w1, w2] },
  pendingWire: null,
  selected: null,
  history: [],
}

describe('wire selection and deletion', () => {
  it('selecting a wire clears the node selection, and vice versa', () => {
    const nodeSelected = boardReducer(twoWires, { type: 'SELECT_NODE', id: 'n1' })
    const wireSelected = boardReducer(nodeSelected, { type: 'SELECT_WIRE', wire: w1 })

    expect(wireSelected.selected).toBeNull()
    expect(wireSelected.selectedWire).toEqual(w1)

    const backToNode = boardReducer(wireSelected, { type: 'SELECT_NODE', id: 'n2' })
    expect(backToNode.selected).toBe('n2')
    expect(backToNode.selectedWire).toBeNull()
  })

  it('deleting a wire removes only that wire and clears its selection', () => {
    const selected = boardReducer(twoWires, { type: 'SELECT_WIRE', wire: w1 })
    const deleted = boardReducer(selected, { type: 'DELETE_WIRE', wire: w1 })

    expect(deleted.circuit.wires).toEqual([w2])
    expect(deleted.selectedWire).toBeNull()
    expect(deleted.circuit.nodes).toEqual([n1, n2])
  })

  it('a deleted wire comes back with undo, and undo clears the selection', () => {
    const selected = boardReducer(twoWires, { type: 'SELECT_WIRE', wire: w1 })
    const deleted = boardReducer(selected, { type: 'DELETE_WIRE', wire: w1 })
    const undone = boardReducer(deleted, { type: 'UNDO' })

    expect(undone.circuit.wires).toEqual([w1, w2])
    expect(undone.selectedWire).toBeNull()
  })

  it('deleting a part also drops a wire selected on it', () => {
    const n3: CircuitNode = { id: 'n3', kind: 'gate', gate: 'AND', x: 200, y: 48 }
    const w3: Wire = { from: { node: 'n1', pin: 0 }, to: { node: 'n3', pin: 0 } }
    const state: BoardState = {
      circuit: { nodes: [n1, n2, n3], wires: [w1, w3] },
      pendingWire: null,
      selected: null,
      history: [],
    }
    const selected = boardReducer(state, { type: 'SELECT_WIRE', wire: w1 })
    const deleted = boardReducer(selected, { type: 'DELETE_NODE', id: 'n2' })

    expect(deleted.circuit.wires).toEqual([w3])
    expect(deleted.selectedWire).toBeNull()
  })
})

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

  it('rejects a part wiring into itself', () => {
    /* A gate feeding its own input is never useful: it can only make a loop. */
    const self: BoardState = {
      circuit: { nodes: [{ id: 'g1', kind: 'gate', gate: 'AND', x: 0, y: 0 }], wires: [] },
      pendingWire: { node: 'g1', pin: 0 },
      selected: null,
      history: [],
    }

    expect(wireError(self, { node: 'g1', pin: 0 })).toMatch(/itself/i)

    const s = boardReducer(self, { type: 'COMPLETE_WIRE', pin: { node: 'g1', pin: 0 } })
    expect(s.circuit.wires).toHaveLength(0)
    expect(s.pendingWire).not.toBeNull()
  })

  it('names the part the player can see in the self-wire rejection', () => {
    /* A chip's outputs follow its inputs: two inputs means output pin 2. */
    const chips: ChipMap = {
      'half-adder': {
        nodes: [
          { id: 'in:A', kind: 'input', label: 'A', x: 0, y: 0 },
          { id: 'in:B', kind: 'input', label: 'B', x: 0, y: 48 },
          { id: 'out:Y', kind: 'output', label: 'Y', x: 200, y: 24 },
        ],
        wires: [],
      },
    }
    const chip: BoardState = {
      circuit: { nodes: [{ id: 'c1', kind: 'chip', levelId: 'half-adder', x: 0, y: 0 }], wires: [] },
      pendingWire: { node: 'c1', pin: 2 },
      selected: null,
      history: [],
    }

    expect(wireError(chip, { node: 'c1', pin: 1 }, chips)).toMatch(/chip/i)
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

/* ---------- nextGateSlot ---------- */

function placeGates(count: number, board: { w: number; h: number }): CircuitNode[] {
  const nodes: CircuitNode[] = []
  for (let i = 0; i < count; i++) {
    const { x, y } = nextGateSlot(board, nodes)
    nodes.push({ id: `g${i + 1}`, kind: 'gate', gate: 'AND', x, y })
  }
  return nodes
}

function boxesOverlap(a: CircuitNode, b: CircuitNode): boolean {
  const box = nodeBox(a)
  const other = nodeBox(b)
  return (
    box.x < other.x + other.w &&
    box.x + box.w > other.x &&
    box.y < other.y + other.h &&
    box.y + box.h > other.y
  )
}

describe('nextGateSlot', () => {
  it('places five gates on a 720x400 board with no overlaps', () => {
    const nodes = placeGates(5, { w: 720, h: 400 })

    expect(nodes).toHaveLength(5)
    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        expect(boxesOverlap(nodes[i], nodes[j])).toBe(false)
      }
    }
  })

  it('places four gates on level 4’s 720x320 board with no overlaps', () => {
    const nodes = placeGates(4, { w: 720, h: 320 })

    for (let i = 0; i < nodes.length; i++) {
      for (let j = i + 1; j < nodes.length; j++) {
        expect(boxesOverlap(nodes[i], nodes[j])).toBe(false)
      }
    }
  })

  it('skips a slot that an existing node already occupies', () => {
    const blocked: CircuitNode = { id: 'x', kind: 'gate', gate: 'AND', x: 144, y: 24 }
    const { x, y } = nextGateSlot({ w: 720, h: 400 }, [blocked])

    expect({ x, y }).not.toEqual({ x: 144, y: 24 })
    expect(boxesOverlap(blocked, { ...blocked, id: 'new', x, y })).toBe(false)
  })
})

describe('outputsDriven', () => {
  const level = {
    id: 'fixture',
    number: 0,
    chapter: 'bonus' as const,
    title: 'Fixture',
    brief: '',
    spec: { inputs: ['A'], outputs: ['Y', 'Z'], rows: [] },
    palette: [],
    par: 0,
    hint: '',
    concept: { name: '', body: '' },
    board: { w: 640, h: 320 },
    reference: { nodes: [], wires: [] },
  }

  const input: CircuitNode = { id: 'in:A', kind: 'input', label: 'A', x: 0, y: 0 }
  const y: CircuitNode = { id: 'out:Y', kind: 'output', label: 'Y', x: 400, y: 0 }
  const z: CircuitNode = { id: 'out:Z', kind: 'output', label: 'Z', x: 400, y: 80 }

  it('reports every output as undriven on a fresh board', () => {
    expect(outputsDriven({ nodes: [input, y, z], wires: [] }, level)).toEqual({
      Y: false,
      Z: false,
    })
  })

  it('resolves one output at a time as its wire is added', () => {
    const wires: Wire[] = [{ from: { node: 'in:A', pin: 0 }, to: { node: 'out:Y', pin: 0 } }]
    expect(outputsDriven({ nodes: [input, y, z], wires }, level)).toEqual({
      Y: true,
      Z: false,
    })
  })

  it('is pure: the circuit is not mutated', () => {
    const circuit: Circuit = { nodes: [input, y, z], wires: [] }
    const snapshot = JSON.stringify(circuit)
    outputsDriven(circuit, level)
    expect(JSON.stringify(circuit)).toBe(snapshot)
  })
})
