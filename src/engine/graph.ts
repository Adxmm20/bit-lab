import { gateInputCount } from './gates'
import type { Circuit, CircuitNode, NodeId, Pin, Wire } from './types'

export type ValidationError = {
  code: 'DUPLICATE_DRIVER' | 'BAD_PIN' | 'UNKNOWN_NODE'
  message: string
  pins?: Pin[]
}

/** A topological order of every node, or `{ cycle: true }` when the graph loops. */
export type TopoResult = NodeId[] | { cycle: true }

/** Stable key for a pin: `"nodeId:pinIndex"`. */
export function pinKey(pin: Pin): string {
  return `${pin.node}:${pin.pin}`
}

/** Pins that accept a wire, i.e. the pins on the left edge of a node. */
export function inputPinsOf(node: CircuitNode): Pin[] {
  switch (node.kind) {
    case 'input':
      return []
    case 'output':
      return [{ node: node.id, pin: 0 }]
    case 'gate':
      return Array.from({ length: gateInputCount(node.gate) }, (_, pin) => ({ node: node.id, pin }))
    case 'chip':
      // A chip's pins are its level's declared inputs and outputs, which a bare
      // Circuit does not carry. Task 14 supplies them; until then a chip has no
      // enumerable input pins.
      return []
  }
}

/** Pins that can drive a wire, i.e. the pins on the right edge of a node. */
export function outputPinsOf(node: CircuitNode): Pin[] {
  switch (node.kind) {
    case 'input':
      return [{ node: node.id, pin: 0 }]
    case 'output':
      return []
    case 'gate':
      return [{ node: node.id, pin: 0 }]
    case 'chip':
      return []
  }
}

function isPinIndex(pin: number): boolean {
  return Number.isInteger(pin) && pin >= 0
}

function isOutputPin(node: CircuitNode, pin: number): boolean {
  if (!isPinIndex(pin)) return false
  // Chip pin layouts arrive with Task 14; any non-negative index is accepted here.
  if (node.kind === 'chip') return true
  return outputPinsOf(node).some(p => p.pin === pin)
}

function isInputPin(node: CircuitNode, pin: number): boolean {
  if (!isPinIndex(pin)) return false
  if (node.kind === 'chip') return true
  return inputPinsOf(node).some(p => p.pin === pin)
}

/** First node wins if a circuit ever repeats an id. */
function nodeIndex(circuit: Circuit): Map<NodeId, CircuitNode> {
  const index = new Map<NodeId, CircuitNode>()
  for (const node of circuit.nodes) {
    if (!index.has(node.id)) index.set(node.id, node)
  }
  return index
}

/**
 * Structural problems only. A combinational cycle is legal while building and
 * is reported by `evaluateCircuit`, not here.
 */
export function validateCircuit(circuit: Circuit): ValidationError[] {
  const nodes = nodeIndex(circuit)
  const errors: ValidationError[] = []
  const drivers = new Map<string, Wire[]>()

  for (const wire of circuit.wires) {
    const from = nodes.get(wire.from.node)
    const to = nodes.get(wire.to.node)

    if (!from) {
      errors.push({
        code: 'UNKNOWN_NODE',
        message: `Wire starts at unknown node "${wire.from.node}".`,
        pins: [wire.from],
      })
    } else if (!isOutputPin(from, wire.from.pin)) {
      errors.push({
        code: 'BAD_PIN',
        message: `Pin "${pinKey(wire.from)}" is not an output pin.`,
        pins: [wire.from],
      })
    }

    if (!to) {
      errors.push({
        code: 'UNKNOWN_NODE',
        message: `Wire ends at unknown node "${wire.to.node}".`,
        pins: [wire.to],
      })
    } else if (!isInputPin(to, wire.to.pin)) {
      errors.push({
        code: 'BAD_PIN',
        message: `Pin "${pinKey(wire.to)}" is not an input pin.`,
        pins: [wire.to],
      })
    }

    const key = pinKey(wire.to)
    const group = drivers.get(key)
    if (group) group.push(wire)
    else drivers.set(key, [wire])
  }

  for (const [key, group] of drivers) {
    if (group.length < 2) continue
    errors.push({
      code: 'DUPLICATE_DRIVER',
      message: `Input pin "${key}" has ${group.length} drivers; only one wire may drive an input pin.`,
      pins: [group[0].to, ...group.map(wire => wire.from)],
    })
  }

  return errors
}

/**
 * The wires evaluation actually uses: structurally valid, and only the first
 * wire into each input pin. Invalid or duplicate wires are dropped rather than
 * thrown on, so a half-built board still evaluates.
 */
export function effectiveWires(circuit: Circuit): Wire[] {
  const nodes = nodeIndex(circuit)
  const seen = new Set<string>()
  const wires: Wire[] = []

  for (const wire of circuit.wires) {
    const from = nodes.get(wire.from.node)
    const to = nodes.get(wire.to.node)
    if (!from || !to) continue
    if (!isOutputPin(from, wire.from.pin) || !isInputPin(to, wire.to.pin)) continue

    const key = pinKey(wire.to)
    if (seen.has(key)) continue
    seen.add(key)
    wires.push(wire)
  }

  return wires
}

/** Kahn's algorithm over the effective wires. */
export function topoSort(circuit: Circuit): TopoResult {
  const nodes = nodeIndex(circuit)
  const ids = [...nodes.keys()]
  const indegree = new Map<NodeId, number>()
  const outgoing = new Map<NodeId, NodeId[]>()

  for (const id of ids) {
    indegree.set(id, 0)
    outgoing.set(id, [])
  }

  for (const wire of effectiveWires(circuit)) {
    outgoing.get(wire.from.node)!.push(wire.to.node)
    indegree.set(wire.to.node, (indegree.get(wire.to.node) ?? 0) + 1)
  }

  const queue = ids.filter(id => (indegree.get(id) ?? 0) === 0)
  const order: NodeId[] = []

  for (let i = 0; i < queue.length; i++) {
    const id = queue[i]
    order.push(id)
    for (const next of outgoing.get(id) ?? []) {
      const remaining = (indegree.get(next) ?? 0) - 1
      indegree.set(next, remaining)
      if (remaining === 0) queue.push(next)
    }
  }

  return order.length === ids.length ? order : { cycle: true }
}
