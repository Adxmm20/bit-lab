import { describe, expect, it } from 'vitest'
import { clampToBoardGrid, intersectsAnyNode, nearestFreeSlot, nearestInputPin } from './geometry'
import { pinPoint } from './board'
import type { Circuit, ChipMap } from '../engine/types'

/* ---------- fixtures ---------- */

/** A board big enough to move a 100x64 part around in. */
const level400 = { board: { w: 400, h: 400 } }

/** 800 - 100 = 700 and 500 - 64 = 436: neither wall is a 24px multiple. */
const level800 = { board: { w: 800, h: 500 } }

/** A board with no room for a 100x64 part at all. */
const tinyBoard = { board: { w: 120, h: 96 } }

const andGate = { id: 'g1', kind: 'gate' as const, gate: 'AND' as const, x: 100, y: 100 }

const gateAt240: Circuit = {
  nodes: [{ id: 'g1', kind: 'gate', gate: 'AND', x: 240, y: 240 }],
  wires: [],
}

const empty: Circuit = { nodes: [], wires: [] }

const fullCircuit: Circuit = {
  nodes: [{ id: 'g1', kind: 'gate', gate: 'AND', x: 0, y: 0 }],
  wires: [],
}

const gateCircuit: Circuit = {
  nodes: [
    { id: 'a', kind: 'input', label: 'A', x: 0, y: 100 },
    andGate,
    { id: 'o', kind: 'output', label: 'Y', x: 260, y: 100 },
  ],
  wires: [],
}

/** Gate g1's first input pin sits at (100, 100 + 64/3); the second below it. */
const nearInput0 = { x: 102, y: 121 }
const nearInput1 = { x: 100, y: 143 }
const farAway = { x: 100, y: 320 }
/** The gate's output pin sits at (200, 132). */
const onOutputPin = { x: 200, y: 132 }

const size = { w: 100, h: 64 }

const chipCircuit: Circuit = {
  nodes: [{ id: 'c1', kind: 'chip', levelId: 'two-in', x: 100, y: 100 }],
  wires: [],
}
const chipMap: ChipMap = {
  'two-in': {
    nodes: [
      { id: 'in:A', kind: 'input', label: 'A', x: 0, y: 0 },
      { id: 'in:B', kind: 'input', label: 'B', x: 0, y: 48 },
      { id: 'out:Y', kind: 'output', label: 'Y', x: 200, y: 24 },
    ],
    wires: [],
  },
}

/* ---------- nearestFreeSlot ---------- */

describe('nearestFreeSlot', () => {
  it('finds the nearest free slot when the target is occupied', () => {
    const slot = nearestFreeSlot(level400, gateAt240, { x: 240, y: 240 }, size)

    expect(slot).not.toBeNull()
    expect(slot).not.toEqual({ x: 240, y: 240 })
    expect(intersectsAnyNode(level400, gateAt240, slot!, size)).toBe(false)
  })

  it('returns null when the board has no room', () => {
    expect(nearestFreeSlot(tinyBoard, fullCircuit, { x: 48, y: 48 }, size)).toBeNull()
  })

  it('prefers the closest free slot', () => {
    /* (240,168) is the closest clear slot: 72px above the occupied target.
       The next clear candidates are 144px or more away. */
    expect(nearestFreeSlot(level400, gateAt240, { x: 250, y: 250 }, size)).toEqual({
      x: 240,
      y: 168,
    })
  })

  it('returns the target itself when it is already clear', () => {
    expect(nearestFreeSlot(level400, gateAt240, { x: 48, y: 48 }, size)).toEqual({ x: 48, y: 48 })
  })

  it('keeps every candidate on the 24px grid', () => {
    const slot = nearestFreeSlot(level400, gateAt240, { x: 247, y: 251 }, size)!

    expect(slot.x % 24).toBe(0)
    expect(slot.y % 24).toBe(0)
  })

  it('returns null when the part is wider than the board', () => {
    expect(nearestFreeSlot(tinyBoard, empty, { x: 0, y: 0 }, { w: 400, h: 40 })).toBeNull()
  })

  it('clamps a drop past a non-grid right wall to the slot it searches', () => {
    /* 800 - 100 = 700, which is not on the grid; the last column is 696. */
    const target = { x: 900, y: 96 }
    const slot = nearestFreeSlot(level800, empty, target, size)

    expect(slot).toEqual({ x: 696, y: 96 })
    expect(clampToBoardGrid(level800, target, size)).toEqual(slot)
  })

  it('clamps a drop past a non-grid bottom wall to the slot it searches', () => {
    /* 500 - 64 = 436, which is not on the grid; the last row is 432. */
    const target = { x: 96, y: 900 }
    const slot = nearestFreeSlot(level800, empty, target, size)

    expect(slot).toEqual({ x: 96, y: 432 })
    expect(clampToBoardGrid(level800, target, size)).toEqual(slot)
  })

  it('does not treat a wall drop as blocked when the wall is off the grid', () => {
    const target = { x: 740, y: 420 }

    expect(nearestFreeSlot(level800, empty, target, size)).toEqual(
      clampToBoardGrid(level800, target, size),
    )
  })
})

/* ---------- nearestInputPin ---------- */

describe('nearestInputPin', () => {
  it('snaps to the nearest input pin within the radius', () => {
    const hit = nearestInputPin(gateCircuit, nearInput0, 30)

    expect(hit).toEqual({ node: 'g1', pin: 0 })
    const centre = pinPoint(andGate, hit!.pin, 'in')
    expect(centre).toEqual({ x: 100, y: 100 + 64 / 3 })
    expect(Math.hypot(centre.x - nearInput0.x, centre.y - nearInput0.y)).toBeLessThanOrEqual(30)
  })

  it('picks pin 1 when the pointer is nearer pin 1', () => {
    expect(nearestInputPin(gateCircuit, nearInput1, 30)).toEqual({ node: 'g1', pin: 1 })
  })

  it('ignores input pins outside the radius', () => {
    expect(nearestInputPin(gateCircuit, farAway, 30)).toBeNull()
  })

  it('never snaps to an output pin', () => {
    expect(nearestInputPin(gateCircuit, onOutputPin, 30)).toBeNull()
  })

  it('snaps to a chip input when the chip map declares its pins', () => {
    expect(nearestInputPin(chipCircuit, { x: 101, y: 132 }, 20, chipMap)?.node).toBe('c1')
    expect(nearestInputPin(chipCircuit, { x: 101, y: 132 }, 20, { chips: chipMap })?.node).toBe('c1')
  })

  it('has no pins to snap to when a chip has no map', () => {
    expect(nearestInputPin(chipCircuit, { x: 101, y: 132 }, 40)).toBeNull()
  })
})

/* ---------- nearestInputPin: driven inputs ---------- */

describe('nearestInputPin driven inputs', () => {
  const driven: Circuit = {
    nodes: gateCircuit.nodes,
    wires: [{ from: { node: 'a', pin: 0 }, to: { node: 'g1', pin: 0 } }],
  }

  it('still snaps to a driven input by default', () => {
    expect(nearestInputPin(driven, nearInput0, 10)).toEqual({ node: 'g1', pin: 0 })
  })

  it('skips an input that already has a wire', () => {
    expect(nearestInputPin(driven, nearInput0, 10, { excludeDriven: true })).toBeNull()
  })

  it('still snaps to an undriven neighbour', () => {
    expect(nearestInputPin(driven, nearInput1, 10, { excludeDriven: true })).toEqual({
      node: 'g1',
      pin: 1,
    })
  })
})

/* ---------- nearestInputPin: the part the wire comes from ---------- */

describe('nearestInputPin excludes the source part', () => {
  it('never snaps onto an input of the part the wire started from', () => {
    expect(nearestInputPin(gateCircuit, nearInput0, 30, { excludeNode: 'g1' })).toBeNull()
  })

  it('still snaps to other parts while excluding the source', () => {
    expect(
      nearestInputPin(gateCircuit, { x: 262, y: 132 }, 30, { excludeNode: 'g1' })?.node,
    ).toBe('o')
  })
})
