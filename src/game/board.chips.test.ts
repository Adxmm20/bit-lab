import { describe, expect, it } from 'vitest'
import {
  CHIP_STEP_X,
  CHIP_W,
  boardReducerWith,
  chipCountsOf,
  chipHeight,
  nextGateSlot,
  nodeBox,
  pinPoint,
  wireError,
} from './board'
import type { BoardState } from './board'
import { chipCircuits } from './levels'
import type { CircuitNode } from '../engine/types'

const chips = chipCircuits()
const counts = { inputs: 3, outputs: 2 }

const chip: CircuitNode = { id: 'fa', kind: 'chip', levelId: 'full-adder', x: 120, y: 48 }
const switchA: CircuitNode = { id: 'a', kind: 'input', label: 'A', x: 0, y: 48 }
const bulb: CircuitNode = { id: 'y', kind: 'output', label: 'Y', x: 400, y: 48 }

const state: BoardState = {
  circuit: { nodes: [switchA, chip, bulb], wires: [] },
  pendingWire: null,
  selected: null,
  history: [],
}

describe('chipCountsOf', () => {
  it('reads the declared pin counts from the chip map', () => {
    expect(chipCountsOf(chip as CircuitNode & { kind: 'chip' }, chips)).toEqual({
      inputs: 3,
      outputs: 2,
    })
  })

  it('falls back to the level registry when the chip map has no entry', () => {
    // A Board rendered without a `chips` prop must still know a full adder has
    // three inputs and two outputs, or its pins and wire endpoints collapse.
    expect(chipCountsOf(chip as CircuitNode & { kind: 'chip' })).toEqual({
      inputs: 3,
      outputs: 2,
    })
  })
})

describe('chipHeight', () => {
  it('is taller than a gate and grows with the pin count', () => {
    expect(chipHeight(counts)).toBeGreaterThan(64)
    expect(chipHeight({ inputs: 4, outputs: 1 })).toBeGreaterThan(chipHeight(counts))
  })
})

describe('pinPoint for a chip', () => {
  const h = chipHeight(counts)

  it('spreads the declared inputs down the left edge, centred vertically', () => {
    const points = [0, 1, 2].map(pin => pinPoint(chip, pin, 'in', counts))

    for (const point of points) expect(point.x).toBe(chip.x)
    for (let i = 1; i < points.length; i++) {
      expect(points[i].y).toBeGreaterThan(points[i - 1].y)
    }
    expect(points[0].y).toBeGreaterThan(chip.y)
    expect(points[points.length - 1].y).toBeLessThan(chip.y + h)
    // Even spacing leaves the same gap above the first pin and below the last.
    expect(points[0].y - chip.y).toBeCloseTo(chip.y + h - points[points.length - 1].y)
  })

  it('spreads the declared outputs down the right edge using external pin numbers', () => {
    // Outputs are pins 3 and 4 on a full-adder chip, not 0 and 1.
    const first = pinPoint(chip, 3, 'out', counts)
    const second = pinPoint(chip, 4, 'out', counts)

    expect(first.x).toBe(chip.x + CHIP_W)
    expect(second.x).toBe(chip.x + CHIP_W)
    expect(first.y).toBeLessThan(second.y)
    expect(first.y).toBeGreaterThan(chip.y)
    expect(second.y).toBeLessThan(chip.y + h)
    // The two outputs never share a point.
    expect(first.y).not.toBe(second.y)
  })
})

describe('nodeBox for a chip', () => {
  it('covers the chip body, not a gate body', () => {
    const box = nodeBox(chip, chips)
    expect(box).toEqual({ x: chip.x, y: chip.y, w: CHIP_W, h: chipHeight(counts) })
  })
})

describe('chip placement', () => {
  it('places four full-adder chips without overlapping', () => {
    const placed: CircuitNode[] = []
    for (let i = 0; i < 4; i++) {
      const { x, y } = nextGateSlot(
        { w: 1040, h: 520 },
        placed,
        { chips, size: { w: CHIP_W, h: chipHeight(counts) }, step: { x: CHIP_STEP_X } },
      )
      placed.push({ id: `c${i + 1}`, kind: 'chip', levelId: 'full-adder', x, y })
    }

    for (let i = 0; i < placed.length; i++) {
      for (let j = i + 1; j < placed.length; j++) {
        const a = nodeBox(placed[i], chips)
        const b = nodeBox(placed[j], chips)
        const overlap =
          a.x < b.x + b.w && a.x + a.w > b.x && a.y < b.y + b.h && a.y + a.h > b.y
        expect(overlap).toBe(false)
      }
    }
  })

  it('leaves room between neighbouring chips for both pin hit bands', () => {
    // A chip's pin targets reach 22px past each edge. Chips closer than 44px
    // would put one chip's output band on top of the next chip's input band,
    // which is invisible in jsdom but steals clicks in a real browser.
    const placed: CircuitNode[] = []
    for (let i = 0; i < 4; i++) {
      const { x, y } = nextGateSlot(
        { w: 1040, h: 520 },
        placed,
        { chips, size: { w: CHIP_W, h: chipHeight(counts) }, step: { x: CHIP_STEP_X } },
      )
      placed.push({ id: `c${i + 1}`, kind: 'chip', levelId: 'full-adder', x, y })
    }

    for (let i = 0; i < placed.length - 1; i++) {
      const left = nodeBox(placed[i], chips)
      const right = nodeBox(placed[i + 1], chips)
      expect(right.x - (left.x + left.w)).toBeGreaterThanOrEqual(44)
    }
  })
})

describe('wireError with a chip map', () => {
  const pendingOnA: BoardState = { ...state, pendingWire: { node: 'a', pin: 0 } }

  it('accepts a wire onto a declared chip input', () => {
    expect(wireError(pendingOnA, { node: 'fa', pin: 2 }, chips)).toBeNull()
  })

  it('rejects a pin beyond the declared input count', () => {
    expect(wireError(pendingOnA, { node: 'fa', pin: 99 }, chips)).toMatch(/output pin/i)
  })

  it('treats a chip input as an input, not an output', () => {
    const fromChip: BoardState = { ...state, pendingWire: { node: 'fa', pin: 3 } }
    expect(wireError(fromChip, { node: 'y', pin: 0 }, chips)).toBeNull()
    // Pin 3 is an output, so it cannot also be a sink.
    expect(wireError(pendingOnA, { node: 'fa', pin: 3 }, chips)).toMatch(/output pin/i)
  })
})

describe('boardReducer with a chip map', () => {
  const reduce = boardReducerWith(chips)

  it('commits a wire onto a chip input', () => {
    const begun = reduce(
      { ...state, pendingWire: null },
      { type: 'BEGIN_WIRE', pin: { node: 'a', pin: 0 } },
    )
    const wired = reduce(begun, { type: 'COMPLETE_WIRE', pin: { node: 'fa', pin: 0 } })

    expect(wired.circuit.wires).toEqual([
      { from: { node: 'a', pin: 0 }, to: { node: 'fa', pin: 0 } },
    ])
  })

  it('still refuses a chip pin that does not exist', () => {
    const begun = reduce(
      { ...state, pendingWire: null },
      { type: 'BEGIN_WIRE', pin: { node: 'a', pin: 0 } },
    )
    const wired = reduce(begun, { type: 'COMPLETE_WIRE', pin: { node: 'fa', pin: 99 } })

    expect(wired.circuit.wires).toEqual([])
    expect(wired.pendingWire).not.toBeNull()
  })
})
