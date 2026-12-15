import type { Bit, GateKind } from '../engine/types'
import { applyGate, gateInputCount } from '../engine/gates'

export type GateInfo = {
  /** One plain-language sentence of what the gate does. */
  body: string
  /** The truth table's column labels: inputs, then the output. */
  columns: string[]
  /** Each row: the input bits in order, then the output bit. */
  rows: Bit[][]
}

/**
 * The hand-written words a player reads when they ask what a gate does.
 * The truth tables are NOT hand-written — they are computed from the
 * engine's `applyGate`, so the card can never disagree with the
 * simulation running on the board beside it.
 *
 * All six kinds are covered: the sandbox palette offers NAND and NOR even
 * though no level does, and the sandbox is exactly where a player meets
 * them with nothing else to explain the parts.
 */
const WORDS: Record<GateKind, string> = {
  NOT: 'Outputs the opposite of its one input: 1 becomes 0, and 0 becomes 1.',
  AND: 'Outputs 1 only when every input is 1. Any input at 0 makes the output 0.',
  OR: 'Outputs 1 when at least one input is 1. Only when every input is 0 does it give 0.',
  XOR: 'Outputs 1 when exactly one input is 1 — one or the other, but not both.',
  NAND: 'Outputs 0 only when every input is 1: an AND gate with its answer flipped.',
  NOR: 'Outputs 1 only when every input is 0: an OR gate with its answer flipped.',
}

/** Input labels shown in the truth table: A for one input, A and B for two. */
const INPUT_LABELS = ['A', 'B']

export function gateInfo(kind: GateKind): GateInfo | null {
  const body = WORDS[kind]
  if (!body) return null

  const n = gateInputCount(kind)
  const columns = [...INPUT_LABELS.slice(0, n), 'out']

  /* 0, 1 for NOT; 00, 01, 10, 11 for the two-input gates — the same order
     the level spec tables use, so the card reads as the same object. */
  const rows: Bit[][] = []
  for (let combo = 0; combo < 2 ** n; combo++) {
    const ins = Array.from({ length: n }, (_, i) =>
      ((combo >> (n - 1 - i)) & 1) as Bit,
    )
    rows.push([...ins, applyGate(kind, ins)])
  }

  return { body, columns, rows }
}
