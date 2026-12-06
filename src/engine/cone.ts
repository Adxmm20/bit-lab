import type { ChipOptions, Circuit, CircuitNode, NodeId, Spec, Wire } from './types'
import type { SpecResult } from './truth'
import { inputPinsOf, pinKey } from './graph'

/**
 * Bulbs whose simulated bit disagrees with the truth table on at least one row,
 * in the order the level declares its outputs. Pure and total: an incomplete
 * board simply reads 0 everywhere and every output it gets wrong is named.
 */
export function failingOutputs(result: SpecResult, spec: Spec): string[] {
  const wrong = new Set<number>()

  for (const row of result.rows) {
    for (let index = 0; index < spec.outputs.length; index++) {
      const expected = row.out[index] ?? 0
      const actual = row.actual[index] ?? 0
      if (actual !== expected) wrong.add(index)
    }
  }

  return spec.outputs.filter((_, index) => wrong.has(index))
}

/**
 * The bulb with `outputLabel` and every gate, switch and wire that can reach it.
 *
 * Walks the wires backwards, breadth first, so the result reads from the bulb
 * outwards. Nodes are visited once, which also makes a board that loops back on
 * itself safe to trace while the player is still building it.
 *
 * With a chip map the walk continues *through* a chip to the switches feeding
 * its inputs; without one a chip has no enumerable pins and the walk stops at
 * the chip.
 */
export function backwardCone(
  circuit: Circuit,
  outputLabel: string,
  opts?: ChipOptions,
): Set<NodeId> {
  const cone = new Set<NodeId>()
  const output = circuit.nodes.find(node => node.kind === 'output' && node.label === outputLabel)
  if (!output) return cone

  const nodeById = new Map<NodeId, CircuitNode>()
  for (const node of circuit.nodes) {
    if (!nodeById.has(node.id)) nodeById.set(node.id, node)
  }

  /* Every wire that lands on a pin, so a node's drivers can be found by pin. */
  const drivers = new Map<string, Wire[]>()
  for (const wire of circuit.wires) {
    const key = pinKey(wire.to)
    const group = drivers.get(key)
    if (group) group.push(wire)
    else drivers.set(key, [wire])
  }

  const queue: NodeId[] = [output.id]
  for (let head = 0; head < queue.length; head++) {
    const id = queue[head]
    if (cone.has(id)) continue
    cone.add(id)

    const node = nodeById.get(id)
    if (!node) continue

    for (const pin of inputPinsOf(node, opts)) {
      for (const wire of drivers.get(pinKey(pin)) ?? []) {
        if (!cone.has(wire.from.node)) queue.push(wire.from.node)
      }
    }
  }

  return cone
}

/**
 * The tier-2 spotlight: the union of the backward cones of every bulb that is
 * currently wrong. Derived from the player's own circuit — never compared to
 * the level's reference solution.
 */
export function spotlight(
  circuit: Circuit,
  result: SpecResult,
  spec: Spec,
  opts?: ChipOptions,
): Set<NodeId> {
  const lit = new Set<NodeId>()

  for (const label of failingOutputs(result, spec)) {
    for (const id of backwardCone(circuit, label, opts)) lit.add(id)
  }

  return lit
}
