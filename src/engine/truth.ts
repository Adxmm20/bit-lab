import { evaluateCircuit } from './evaluate'
import type { EvalResult } from './evaluate'
import type { Bit, Circuit, Spec, TruthRow } from './types'

export type SpecRow = { in: Bit[]; out: Bit[]; actual: Bit[]; pass: boolean }

export type SpecResult = {
  rows: SpecRow[]
  allPass: boolean
  error: EvalResult['error']
}

/** Every input tuple of width `n`, in ascending binary order. */
export function allCombinations(n: number): Bit[][] {
  const combinations: Bit[][] = []
  const total = 2 ** n
  for (let value = 0; value < total; value++) {
    const tuple: Bit[] = []
    for (let bit = n - 1; bit >= 0; bit--) {
      tuple.push((Math.floor(value / 2 ** bit) % 2) as Bit)
    }
    combinations.push(tuple)
  }
  return combinations
}

/**
 * Builds a complete truth table from a function, enumerating every input tuple.
 * Level files use this so their specs cannot drift from their reference circuit.
 */
export function rowsFromFn(
  inputs: string[],
  outputs: string[],
  fn: (ins: Bit[]) => number[],
): TruthRow[] {
  return allCombinations(inputs.length).map(ins => {
    const out = fn(ins)
    return { in: ins, out: outputs.map((_, i) => (out[i] ?? 0) as Bit) }
  })
}

/**
 * Runs every row of a spec against a circuit. Never throws for a half-built
 * board: structural problems read as 0 and only a combinational cycle is
 * reported in `error`. `allPass` is false whenever evaluation errored.
 */
export function evaluateSpec(
  circuit: Circuit,
  spec: Spec,
  opts?: { chips?: Record<string, Circuit> },
): SpecResult {
  // Chips stay inert (every output reads 0) until Task 14 wires them through.
  void opts

  let error: EvalResult['error'] = null
  const rows: SpecRow[] = spec.rows.map(row => {
    const inputs: Record<string, Bit> = {}
    spec.inputs.forEach((label, i) => {
      inputs[label] = row.in[i] === 1 ? 1 : 0
    })

    const result = evaluateCircuit(circuit, inputs)
    if (result.error) error = result.error

    const actual = spec.outputs.map(label => (result.outputs[label] === 1 ? 1 : 0))
    const pass = actual.length === row.out.length && actual.every((bit, i) => bit === row.out[i])

    return { in: [...row.in], out: [...row.out], actual, pass }
  })

  return { rows, allPass: error === null && rows.every(row => row.pass), error }
}
