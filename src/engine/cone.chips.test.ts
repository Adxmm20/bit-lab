import { describe, expect, it } from 'vitest'
import { backwardCone, spotlight } from './cone'
import { evaluateSpec } from './truth'
import { chipCircuits } from '../game/levels'
import type { Circuit, Spec } from './types'

const chips = chipCircuits()

/**
 * One full-adder chip with only its A input wired and only its S output
 * observed. Everything else on the chip is left floating.
 */
const oneChip: Circuit = {
  nodes: [
    { id: 'a', kind: 'input', label: 'A', x: 0, y: 0 },
    { id: 'fa', kind: 'chip', levelId: 'full-adder', x: 0, y: 0 },
    { id: 'y', kind: 'output', label: 'S', x: 0, y: 0 },
  ],
  wires: [
    { from: { node: 'a', pin: 0 }, to: { node: 'fa', pin: 0 } },
    { from: { node: 'fa', pin: 3 }, to: { node: 'y', pin: 0 } },
  ],
}

describe('backwardCone through a chip', () => {
  it('walks through a chip into the switches feeding it', () => {
    expect([...backwardCone(oneChip, 'S', { chips })]).toEqual(['y', 'fa', 'a'])
  })

  it('stops at the chip when it has no chip map, as it did before', () => {
    const cone = backwardCone(oneChip, 'S')
    expect([...cone]).toEqual(['y', 'fa'])
    expect(cone.has('a')).toBe(false)
  })
})

describe('spotlight through a chip', () => {
  it('lights the chip and its upstream switches when the bulb is wrong', () => {
    // A full adder with B and Cin floating computes A alone: S is A, so the
    // two-row spec passes. Break it by observing Cout, which is always 0 here.
    const broken: Circuit = {
      ...oneChip,
      nodes: [
        { id: 'a', kind: 'input', label: 'A', x: 0, y: 0 },
        { id: 'fa', kind: 'chip', levelId: 'full-adder', x: 0, y: 0 },
        { id: 'y', kind: 'output', label: 'Cout', x: 0, y: 0 },
      ],
      wires: [
        { from: { node: 'a', pin: 0 }, to: { node: 'fa', pin: 0 } },
        { from: { node: 'fa', pin: 4 }, to: { node: 'y', pin: 0 } },
      ],
    }
    const coutSpec: Spec = {
      inputs: ['A'],
      outputs: ['Cout'],
      rows: [
        { in: [0], out: [0] },
        { in: [1], out: [1] },
      ],
    }
    const result = evaluateSpec(broken, coutSpec, { chips })

    expect([...spotlight(broken, result, coutSpec, { chips })]).toEqual(['y', 'fa', 'a'])
  })
})
