import { applyGate, gateInputCount } from './gates'
import {
  circuitInputs,
  circuitOutputs,
  effectiveWires,
  inputPinsOf,
  pinKey,
  topoSort,
} from './graph'
import type { Bit, ChipMap, ChipOptions, Circuit, CircuitNode, NodeId, Pin, Wire } from './types'

export type EvalResult = {
  outputs: Record<string, Bit>
  floating: Pin[]
  error: null | { code: 'CYCLE'; message: string }
}

/** How many chip expansions deep evaluation may go before calling it a loop. */
const MAX_CHIP_DEPTH = 4

/**
 * Evaluates a circuit for one set of input values. Never throws for an
 * incomplete or structurally invalid board: invalid wires are ignored, missing
 * drivers read 0, and the only reported error is a combinational cycle.
 *
 * A `chip` node expands into its level's stored circuit when a chip map is
 * supplied. Omitting the map keeps the original behaviour: a chip reads 0.
 */
export function evaluateCircuit(
  circuit: Circuit,
  inputs: Record<string, Bit>,
  opts?: ChipOptions,
): EvalResult {
  return evaluate(circuit, inputs, opts?.chips, 0)
}

function evaluate(
  circuit: Circuit,
  inputs: Record<string, Bit>,
  chips: ChipMap | undefined,
  depth: number,
): EvalResult {
  const opts: ChipOptions = { chips }
  const nodes = new Map<NodeId, CircuitNode>()
  for (const node of circuit.nodes) {
    if (!nodes.has(node.id)) nodes.set(node.id, node)
  }

  // First wire wins per input pin; evaluateCircuit and validateCircuit agree on
  // what a duplicate driver means without the evaluator having to fail.
  const drivers = new Map<string, Wire>()
  for (const wire of effectiveWires(circuit, opts)) {
    drivers.set(pinKey(wire.to), wire)
  }

  const floating: Pin[] = []
  for (const node of nodes.values()) {
    for (const pin of inputPinsOf(node, opts)) {
      if (!drivers.has(pinKey(pin))) floating.push(pin)
    }
  }

  const order = topoSort(circuit, opts)
  if (!Array.isArray(order)) {
    return {
      outputs: {},
      floating,
      error: { code: 'CYCLE', message: 'This circuit has a combinational loop and cannot settle.' },
    }
  }

  const values = new Map<string, Bit>()
  const outputs: Record<string, Bit> = {}

  const read = (pin: Pin): Bit => values.get(pinKey(pin)) ?? 0
  const inputBit = (node: NodeId, pin: number): Bit => {
    const wire = drivers.get(`${node}:${pin}`)
    return wire ? read(wire.from) : 0
  }

  for (const id of order) {
    const node = nodes.get(id)!
    switch (node.kind) {
      case 'input':
        values.set(pinKey({ node: id, pin: 0 }), inputs[node.label] === 1 ? 1 : 0)
        break
      case 'gate': {
        const ins = Array.from({ length: gateInputCount(node.gate) }, (_, pin) => inputBit(id, pin))
        values.set(pinKey({ node: id, pin: 0 }), applyGate(node.gate, ins))
        break
      }
      case 'output':
        outputs[node.label] = inputBit(id, 0)
        break
      case 'chip': {
        const sub = chips?.[node.levelId]
        if (!sub) break

        if (depth >= MAX_CHIP_DEPTH) {
          return {
            outputs: {},
            floating,
            error: {
              code: 'CYCLE',
              message: 'This chip is nested too deeply and cannot settle.',
            },
          }
        }

        // Input pin k feeds the k-th input node of the chip's reference circuit.
        const subInputs = circuitInputs(sub)
        const mapped: Record<string, Bit> = {}
        subInputs.forEach((inner, pin) => {
          mapped[inner.label] = inputBit(id, pin)
        })

        const result = evaluate(sub, mapped, chips, depth + 1)
        if (result.error) return { outputs: {}, floating, error: result.error }

        // Output pins continue the typed list after the inputs.
        const offset = subInputs.length
        circuitOutputs(sub).forEach((inner, output) => {
          values.set(
            pinKey({ node: id, pin: offset + output }),
            result.outputs[inner.label] === 1 ? 1 : 0,
          )
        })
        break
      }
    }
  }

  return { outputs, floating, error: null }
}
