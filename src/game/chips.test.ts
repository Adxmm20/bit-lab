import { describe, expect, it } from 'vitest'
import { evaluateCircuit } from '../engine/evaluate'
import { inputPinsOf, outputPinsOf, validateCircuit } from '../engine/graph'
import { allCombinations } from '../engine/truth'
import type { Bit, Circuit, CircuitNode, Wire } from '../engine/types'
import { chipCircuit, chipPins } from './chips'
import { LEVELS, chipCircuits, getLevel } from './levels'

const FA = 'full-adder'
const CHIP = 'chip'

const wire = (from: [string, number], to: [string, number]): Wire => ({
  from: { node: from[0], pin: from[1] },
  to: { node: to[0], pin: to[1] },
})

const input = (id: string, label: string): CircuitNode => ({ id, kind: 'input', label, x: 0, y: 0 })
const output = (id: string, label: string): CircuitNode => ({ id, kind: 'output', label, x: 0, y: 0 })
const chip = (levelId: string): CircuitNode => ({ id: CHIP, kind: 'chip', levelId, x: 0, y: 0 })

/**
 * A chip plus the switches and bulbs it needs. A chip's pins are one typed
 * list — inputs first (0..n-1), then outputs (n..n+m-1) — so the wiring here is
 * also the specification of that numbering.
 */
function harness(levelId: string): Circuit {
  const level = getLevel(levelId)!
  const inputs = level.spec.inputs.map((label, i) => input(`i${i}`, label))
  const outputs = level.spec.outputs.map((label, j) => output(`o${j}`, label))
  return {
    nodes: [chip(levelId), ...inputs, ...outputs],
    wires: [
      ...inputs.map((_, i) => wire([`i${i}`, 0], [CHIP, i])),
      ...outputs.map((_, j) => wire([CHIP, inputs.length + j], [`o${j}`, 0])),
    ],
  }
}

function runReference(circuit: Circuit, specInputs: string[], ins: Bit[]): Record<string, Bit> {
  const inputs: Record<string, Bit> = {}
  specInputs.forEach((label, i) => {
    inputs[label] = ins[i] ?? 0
  })
  return evaluateCircuit(circuit, inputs).outputs
}

function runChip(levelId: string, ins: Bit[]): Record<string, Bit> {
  const level = getLevel(levelId)!
  const inputs: Record<string, Bit> = {}
  level.spec.inputs.forEach((label, i) => {
    inputs[label] = ins[i] ?? 0
  })
  return evaluateCircuit(harness(levelId), inputs, { chips: chipCircuits() }).outputs
}

describe('chipCircuit', () => {
  it('is the level reference circuit, not a player board', () => {
    expect(chipCircuit(FA)).toBe(getLevel(FA)!.reference)
  })
})

describe('chipPins', () => {
  it('chip pins follow the spec order', () => {
    expect(chipPins(FA)).toEqual({
      inputs: [
        { node: 'a', pin: 0 },
        { node: 'b', pin: 0 },
        { node: 'cin', pin: 0 },
      ],
      outputs: [
        { node: 's', pin: 0 },
        { node: 'cout', pin: 0 },
      ],
    })
  })

  it('every reference lists its pins in the order the spec declares them', () => {
    // The engine maps a chip pin to the k-th input/output node by array order,
    // so a reference whose node order drifts from its spec would silently swap
    // pins. This test is the guard on that convention.
    for (const level of LEVELS) {
      const inputs = level.reference.nodes.filter(n => n.kind === 'input').map(n => n.label)
      const outputs = level.reference.nodes.filter(n => n.kind === 'output').map(n => n.label)
      expect(inputs).toEqual(level.spec.inputs)
      expect(outputs).toEqual(level.spec.outputs)
    }
  })
})

describe('chip evaluation', () => {
  it('a chip produces the same values as its circuit', () => {
    const fa = chipCircuit(FA)
    const specInputs = getLevel(FA)!.spec.inputs
    for (const ins of allCombinations(3)) {
      expect(runChip(FA, ins)).toEqual(runReference(fa, specInputs, ins))
    }
  })

  it('reads an unconnected chip input as 0 and reports it as floating', () => {
    const circuit = harness(FA)
    const cinPin = 2
    const open: Circuit = {
      ...circuit,
      wires: circuit.wires.filter(w => !(w.to.node === CHIP && w.to.pin === cinPin)),
    }

    const r = evaluateCircuit(open, { A: 1, B: 1 }, { chips: chipCircuits() })

    // 1 + 1 + 0 = 2: sum bit 0, carry 1.
    expect(r.outputs).toEqual({ S: 0, Cout: 1 })
    expect(r.floating).toContainEqual({ node: CHIP, pin: cinPin })
  })

  it('a chip folded into itself reports a cycle, not a hang', () => {
    const selfChip: Circuit = {
      nodes: [input('in', 'X'), chip('four-bit-adder'), output('out', 'Y')],
      wires: [wire(['in', 0], [CHIP, 0]), wire([CHIP, 1], ['out', 0])],
    }

    const r = evaluateCircuit(selfChip, {}, { chips: { 'four-bit-adder': selfChip } })

    expect(r.error?.code).toBe('CYCLE')
  })
})

describe('chip pins', () => {
  it('enumerates the declared pins when a chip map is supplied', () => {
    const node = chip(FA)
    const opts = { chips: chipCircuits() }

    expect(inputPinsOf(node, opts)).toEqual([
      { node: CHIP, pin: 0 },
      { node: CHIP, pin: 1 },
      { node: CHIP, pin: 2 },
    ])
    expect(outputPinsOf(node, opts)).toEqual([
      { node: CHIP, pin: 3 },
      { node: CHIP, pin: 4 },
    ])
  })

  it('keeps a chip pinless when no chip map is supplied', () => {
    expect(inputPinsOf(chip(FA))).toEqual([])
    expect(outputPinsOf(chip(FA))).toEqual([])
  })

  it('accepts a correctly wired chip', () => {
    expect(validateCircuit(harness(FA), { chips: chipCircuits() })).toEqual([])
  })

  it('rejects a chip pin beyond the declared count', () => {
    const sourceTooHigh = validateCircuit(
      { nodes: [chip(FA), output('y', 'Y')], wires: [wire([CHIP, 99], ['y', 0])] },
      { chips: chipCircuits() },
    )
    expect(sourceTooHigh.map(e => e.code)).toContain('BAD_PIN')

    const sinkTooHigh = validateCircuit(
      { nodes: [input('a', 'A'), chip(FA)], wires: [wire(['a', 0], [CHIP, 99])] },
      { chips: chipCircuits() },
    )
    expect(sinkTooHigh.map(e => e.code)).toContain('BAD_PIN')
  })

  it('rejects a chip pin used as both source and sink', () => {
    // Pin 0 is an input on a full-adder chip, so it can never drive a wire.
    const selfWired: Circuit = {
      nodes: [chip(FA)],
      wires: [wire([CHIP, 0], [CHIP, 0])],
    }

    const errs = validateCircuit(selfWired, { chips: chipCircuits() })

    expect(errs.length).toBeGreaterThan(0)
    expect(errs.map(e => e.code)).toContain('BAD_PIN')
  })
})
