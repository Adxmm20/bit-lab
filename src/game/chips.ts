import type { Circuit, Pin } from '../engine/types'
import { circuitInputs, circuitOutputs } from '../engine/graph'
import { getLevel } from './levels'

export type ChipPinLayout = { inputs: Pin[]; outputs: Pin[] }

/**
 * A chip always runs the level's verified reference circuit, never a player's
 * saved board. That is what keeps a sloppy earlier attempt from corrupting a
 * later level that reuses it.
 */
export function chipCircuit(levelId: string): Circuit {
  return levelFor(levelId).reference
}

/**
 * A level's chip pins in the order its spec declares them. The pins name nodes
 * inside the reference circuit, so pin `k` of the chip stands for the `k`-th
 * declared input (or output) of that level.
 *
 * On a chip node the two lists share one typed pin space: inputs are pins
 * 0..n-1 and outputs are pins n..n+m-1. Keeping them disjoint is what stops a
 * pin index from being both a source and a sink.
 *
 * These are reference-circuit pins, NOT the external pin numbers of a chip node
 * placed in a level: a full adder's outputs here are pins 0 and 1, while on a
 * chip node they are pins 3 and 4. Use `inputPinsOf`/`outputPinsOf` for
 * anything that renders or wires a chip; treat this as descriptive metadata
 * (how many pins there are, and their order).
 */
export function chipPins(levelId: string): ChipPinLayout {
  const level = levelFor(levelId)
  return {
    inputs: level.spec.inputs.map(label => pinFor(level.reference, 'input', label, levelId)),
    outputs: level.spec.outputs.map(label => pinFor(level.reference, 'output', label, levelId)),
  }
}

/**
 * The player-facing names of a chip's pins, in the same order as the typed pin
 * list `inputPinsOf`/`outputPinsOf` report. A chip made from the full adder has
 * inputs A, B, Cin (pins 0-2) and outputs S, Cout (pins 3-4).
 *
 * The names come from the reference circuit itself, so a chip can never show a
 * stale label from a different level or a hard-coded list.
 */
export function chipPinNames(circuit: Circuit): { inputs: string[]; outputs: string[] } {
  return {
    inputs: circuitInputs(circuit).map(node => node.label),
    outputs: circuitOutputs(circuit).map(node => node.label),
  }
}

function levelFor(levelId: string) {
  const level = getLevel(levelId)
  if (!level) throw new Error(`No level "${levelId}" to use as a chip.`)
  return level
}

function pinFor(
  circuit: Circuit,
  kind: 'input' | 'output',
  label: string,
  levelId: string,
): Pin {
  for (const node of circuit.nodes) {
    if ((node.kind === 'input' || node.kind === 'output') && node.kind === kind && node.label === label) {
      return { node: node.id, pin: 0 }
    }
  }
  throw new Error(
    `Level "${levelId}" declares ${kind} "${label}" but its reference circuit has no such node.`,
  )
}
