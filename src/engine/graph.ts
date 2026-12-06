import { gateInputCount } from './gates'
import type { ChipOptions, Circuit, CircuitNode, NodeId, Pin, Wire } from './types'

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

type InputNode = Extract<CircuitNode, { kind: 'input' }>
type OutputNode = Extract<CircuitNode, { kind: 'output' }>

/**
 * The input nodes of a chip's stored circuit, in array order. A reference
 * lists its inputs in spec order, which is what gives chip pin `k` its meaning.
 * Repeated ids are ignored, matching the first-node-wins rule everywhere else.
 */
export function circuitInputs(circuit: Circuit): InputNode[] {
  const seen = new Set<NodeId>()
  const nodes: InputNode[] = []
  for (const node of circuit.nodes) {
    if (node.kind !== 'input' || seen.has(node.id)) continue
    seen.add(node.id)
    nodes.push(node)
  }
  return nodes
}

/** The output nodes of a chip's stored circuit, in array order. */
export function circuitOutputs(circuit: Circuit): OutputNode[] {
  const seen = new Set<NodeId>()
  const nodes: OutputNode[] = []
  for (const node of circuit.nodes) {
    if (node.kind !== 'output' || seen.has(node.id)) continue
    seen.add(node.id)
    nodes.push(node)
  }
  return nodes
}

/**
 * Pins that accept a wire, i.e. the pins on the left edge of a node.
 *
 * A chip's pins are one typed list: its declared inputs first, then its
 * declared outputs. Pin `k` of an input is input node `k` of the chip's
 * reference circuit. Without a chip map a chip has no enumerable pins, which
 * keeps every caller that has no chip context working as it did before.
 */
export function inputPinsOf(node: CircuitNode, opts?: ChipOptions): Pin[] {
  switch (node.kind) {
    case 'input':
      return []
    case 'output':
      return [{ node: node.id, pin: 0 }]
    case 'gate':
      return Array.from({ length: gateInputCount(node.gate) }, (_, pin) => ({ node: node.id, pin }))
    case 'chip': {
      const chip = opts?.chips?.[node.levelId]
      if (!chip) return []
      return circuitInputs(chip).map((_, pin) => ({ node: node.id, pin }))
    }
  }
}

/**
 * Pins that can drive a wire, i.e. the pins on the right edge of a node.
 * A chip's outputs continue the same typed list after its inputs, so no pin
 * index is ever both a source and a sink.
 */
export function outputPinsOf(node: CircuitNode, opts?: ChipOptions): Pin[] {
  switch (node.kind) {
    case 'input':
      return [{ node: node.id, pin: 0 }]
    case 'output':
      return []
    case 'gate':
      return [{ node: node.id, pin: 0 }]
    case 'chip': {
      const chip = opts?.chips?.[node.levelId]
      if (!chip) return []
      const offset = circuitInputs(chip).length
      return circuitOutputs(chip).map((_, output) => ({ node: node.id, pin: offset + output }))
    }
  }
}

function isPinIndex(pin: number): boolean {
  return Number.isInteger(pin) && pin >= 0
}

function isOutputPin(node: CircuitNode, pin: number, opts?: ChipOptions): boolean {
  if (!isPinIndex(pin)) return false
  // With no chip map there is no declared layout, so a chip keeps the old
  // permissive behaviour rather than suddenly rejecting every wire.
  if (node.kind === 'chip' && !opts?.chips) return true
  return outputPinsOf(node, opts).some(p => p.pin === pin)
}

function isInputPin(node: CircuitNode, pin: number, opts?: ChipOptions): boolean {
  if (!isPinIndex(pin)) return false
  if (node.kind === 'chip' && !opts?.chips) return true
  return inputPinsOf(node, opts).some(p => p.pin === pin)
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
export function validateCircuit(circuit: Circuit, opts?: ChipOptions): ValidationError[] {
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
    } else if (!isOutputPin(from, wire.from.pin, opts)) {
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
    } else if (!isInputPin(to, wire.to.pin, opts)) {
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
export function effectiveWires(circuit: Circuit, opts?: ChipOptions): Wire[] {
  const nodes = nodeIndex(circuit)
  const seen = new Set<string>()
  const wires: Wire[] = []

  for (const wire of circuit.wires) {
    const from = nodes.get(wire.from.node)
    const to = nodes.get(wire.to.node)
    if (!from || !to) continue
    if (!isOutputPin(from, wire.from.pin, opts) || !isInputPin(to, wire.to.pin, opts)) continue

    const key = pinKey(wire.to)
    if (seen.has(key)) continue
    seen.add(key)
    wires.push(wire)
  }

  return wires
}

/** Kahn's algorithm over the effective wires. */
export function topoSort(circuit: Circuit, opts?: ChipOptions): TopoResult {
  const nodes = nodeIndex(circuit)
  const ids = [...nodes.keys()]
  const indegree = new Map<NodeId, number>()
  const outgoing = new Map<NodeId, NodeId[]>()

  for (const id of ids) {
    indegree.set(id, 0)
    outgoing.set(id, [])
  }

  for (const wire of effectiveWires(circuit, opts)) {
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
