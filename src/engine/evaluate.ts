import { applyGate, gateInputCount } from './gates'
import { effectiveWires, inputPinsOf, pinKey, topoSort } from './graph'
import type { Bit, Circuit, CircuitNode, NodeId, Pin, Wire } from './types'

export type EvalResult = {
  outputs: Record<string, Bit>
  floating: Pin[]
  error: null | { code: 'CYCLE'; message: string }
}

/**
 * Evaluates a circuit for one set of input values. Never throws for an
 * incomplete or structurally invalid board: invalid wires are ignored, missing
 * drivers read 0, and the only reported error is a combinational cycle.
 */
export function evaluateCircuit(circuit: Circuit, inputs: Record<string, Bit>): EvalResult {
  const nodes = new Map<NodeId, CircuitNode>()
  for (const node of circuit.nodes) {
    if (!nodes.has(node.id)) nodes.set(node.id, node)
  }

  // First wire wins per input pin; evaluateCircuit and validateCircuit agree on
  // what a duplicate driver means without the evaluator having to fail.
  const drivers = new Map<string, Wire>()
  for (const wire of effectiveWires(circuit)) {
    drivers.set(pinKey(wire.to), wire)
  }

  const floating: Pin[] = []
  for (const node of nodes.values()) {
    for (const pin of inputPinsOf(node)) {
      if (!drivers.has(pinKey(pin))) floating.push(pin)
    }
  }

  const order = topoSort(circuit)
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
      case 'chip':
        // Real chip evaluation arrives in Task 14; every output pin reads 0
        // because no value is ever written for it.
        break
    }
  }

  return { outputs, floating, error: null }
}
