import { describe, expect, it } from 'vitest'
import type { Circuit, Spec } from './types'
import { evaluateSpec } from './truth'
import { backwardCone, failingOutputs, spotlight } from './cone'

/**
 * A half adder whose node ids say nothing about their role. `y` and `s` are
 * bulbs; the labels are the only way to ask for one, which is exactly how the
 * level screen asks.
 */
const halfAdder: Circuit = {
  nodes: [
    { id: 'inA', kind: 'input', label: 'A', x: 0, y: 0 },
    { id: 'inB', kind: 'input', label: 'B', x: 0, y: 0 },
    { id: 'a1', kind: 'gate', gate: 'AND', x: 0, y: 0 },
    { id: 'x1', kind: 'gate', gate: 'XOR', x: 0, y: 0 },
    { id: 'y', kind: 'output', label: 'C', x: 0, y: 0 },
    { id: 's', kind: 'output', label: 'S', x: 0, y: 0 },
  ],
  wires: [
    { from: { node: 'inA', pin: 0 }, to: { node: 'a1', pin: 0 } },
    { from: { node: 'inB', pin: 0 }, to: { node: 'a1', pin: 1 } },
    { from: { node: 'a1', pin: 0 }, to: { node: 'y', pin: 0 } },
    { from: { node: 'inA', pin: 0 }, to: { node: 'x1', pin: 0 } },
    { from: { node: 'inB', pin: 0 }, to: { node: 'x1', pin: 1 } },
    { from: { node: 'x1', pin: 0 }, to: { node: 's', pin: 0 } },
  ],
}

const halfAdderSpec: Spec = {
  inputs: ['A', 'B'],
  outputs: ['S', 'C'],
  rows: [
    { in: [0, 0], out: [0, 0] },
    { in: [0, 1], out: [1, 0] },
    { in: [1, 0], out: [1, 0] },
    { in: [1, 1], out: [0, 1] },
  ],
}

/** Leave B off the carry gate so S stays right and C goes wrong. */
const brokenCarry: Circuit = {
  ...halfAdder,
  wires: halfAdder.wires.filter(wire => !(wire.from.node === 'inB' && wire.to.node === 'a1')),
}

describe('backwardCone', () => {
  it('finds the nodes feeding a failing output', () => {
    expect([...backwardCone(halfAdder, 'C')]).toEqual(['y', 'a1', 'inA', 'inB'])
  })

  it('does not include unrelated nodes', () => {
    expect(backwardCone(halfAdder, 'S').has('a1')).toBe(false)
  })

  it('includes the bulb itself', () => {
    expect(backwardCone(halfAdder, 'C').has('y')).toBe(true)
  })

  it('returns an empty set for a label that is not on the board', () => {
    expect(backwardCone(halfAdder, 'Q').size).toBe(0)
  })

  it('terminates on a circuit that loops back on itself', () => {
    const looped: Circuit = {
      nodes: [
        { id: 'a', kind: 'input', label: 'A', x: 0, y: 0 },
        { id: 'g1', kind: 'gate', gate: 'NOT', x: 0, y: 0 },
        { id: 'g2', kind: 'gate', gate: 'NOT', x: 0, y: 0 },
        { id: 'y', kind: 'output', label: 'Y', x: 0, y: 0 },
      ],
      wires: [
        { from: { node: 'a', pin: 0 }, to: { node: 'g1', pin: 0 } },
        { from: { node: 'g1', pin: 0 }, to: { node: 'g2', pin: 0 } },
        { from: { node: 'g2', pin: 0 }, to: { node: 'g1', pin: 0 } },
        { from: { node: 'g2', pin: 0 }, to: { node: 'y', pin: 0 } },
      ],
    }

    expect([...backwardCone(looped, 'Y')]).toEqual(['y', 'g2', 'g1', 'a'])
  })
})

describe('failingOutputs', () => {
  it('names only the bulbs that disagree with the truth table', () => {
    const result = evaluateSpec(brokenCarry, halfAdderSpec)
    expect(failingOutputs(result, halfAdderSpec)).toEqual(['C'])
  })

  it('names every wrong bulb, in spec order', () => {
    const empty: Circuit = {
      nodes: halfAdder.nodes,
      wires: [],
    }
    const result = evaluateSpec(empty, halfAdderSpec)
    expect(failingOutputs(result, halfAdderSpec)).toEqual(['S', 'C'])
  })

  it('is empty when the circuit already matches', () => {
    const result = evaluateSpec(halfAdder, halfAdderSpec)
    expect(failingOutputs(result, halfAdderSpec)).toEqual([])
  })
})

describe('spotlight', () => {
  it('is the union of the cones of every wrong bulb', () => {
    const result = evaluateSpec(brokenCarry, halfAdderSpec)
    expect([...spotlight(brokenCarry, result, halfAdderSpec)]).toEqual(['y', 'a1', 'inA'])
  })

  it('leaves the working half of the circuit alone', () => {
    const result = evaluateSpec(brokenCarry, halfAdderSpec)
    const lit = spotlight(brokenCarry, result, halfAdderSpec)
    expect(lit.has('x1')).toBe(false)
    expect(lit.has('s')).toBe(false)
  })

  it('is empty once nothing is wrong', () => {
    const result = evaluateSpec(halfAdder, halfAdderSpec)
    expect(spotlight(halfAdder, result, halfAdderSpec).size).toBe(0)
  })
})
