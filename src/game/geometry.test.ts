import { describe, expect, it } from 'vitest'
import { intersectsAnyNode, nearestFreeSlot, nearestInputPin } from './geometry'
import type { Circuit, ChipMap } from '../engine/types'

/* ---------- fixtures ---------- */

/** A board big enough to move a 100x64 part around in. */
const level400 = { board: { w: 400, h: 400 } }

/** A board with no room for a 100x64 part at all. */
const tinyBoard = { board: { w: 120, h: 96 } }

const gateAt240: Circuit = {
  nodes: [{ id: 'g1', kind: 'gate', gate: 'AND', x: 240, y: 240 }],
  wires: [],
}

const fullCircuit: Circuit = {
  nodes: [{ id: 'g1', kind: 'gate', gate: 'AND', x: 0, y: 0 }],
  wires: [],
}

const gateCircuit: Circuit = {
  nodes: [
    { id: 'a', kind: 'input', label: 'A', x: 0, y: 100 },
    { id: 'g1', kind: 'gate', gate: 'AND', x: 100, y: 100 },
    { id: 'o', kind: 'output', label: 'Y', x: 260, y: 100 },
  ],
  wires: [],
}

/** Gate g1's first input pin sits at roughly (100, 121.3). */
const nearInput0 = { x: 102, y: 121 }
const farAway = { x: 100, y: 320 }
/** The gate's output pin sits at (200, 132). */
const onOutputPin = { x: 200, y: 132 }

const size = { w: 100, h: 64 }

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
    const slot = nearestFreeSlot(level400, gateAt240, { x: 250, y: 250 }, size)
    const d = Math.hypot(slot!.x - 250, slot!.y - 250)

    expect(d).toBeLessThan(200)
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
    expect(nearestFreeSlot(tinyBoard, { nodes: [], wires: [] }, { x: 0, y: 0 }, { w: 400, h: 40 })).toBeNull()
  })
})

/* ---------- nearestInputPin ---------- */

describe('nearestInputPin', () => {
  it('snaps to the nearest input pin within the radius', () => {
    expect(nearestInputPin(gateCircuit, nearInput0, 30)?.node).toBe('g1')
  })

  it('ignores input pins outside the radius', () => {
    expect(nearestInputPin(gateCircuit, farAway, 30)).toBeNull()
  })

  it('never snaps to an output pin', () => {
    expect(nearestInputPin(gateCircuit, onOutputPin, 30)).toBeNull()
  })

  it('snaps to a chip input when the chip map declares its pins', () => {
    const circuit: Circuit = {
      nodes: [{ id: 'c1', kind: 'chip', levelId: 'two-in', x: 100, y: 100 }],
      wires: [],
    }
    const chips: ChipMap = {
      'two-in': {
        nodes: [
          { id: 'in:A', kind: 'input', label: 'A', x: 0, y: 0 },
          { id: 'in:B', kind: 'input', label: 'B', x: 0, y: 48 },
          { id: 'out:Y', kind: 'output', label: 'Y', x: 200, y: 24 },
        ],
        wires: [],
      },
    }

    expect(nearestInputPin(circuit, { x: 101, y: 132 }, 20, chips)?.node).toBe('c1')
  })

  it('has no pins to snap to when a chip has no map', () => {
    const circuit: Circuit = {
      nodes: [{ id: 'c1', kind: 'chip', levelId: 'two-in', x: 100, y: 100 }],
      wires: [],
    }

    expect(nearestInputPin(circuit, { x: 101, y: 132 }, 40)).toBeNull()
  })
})
