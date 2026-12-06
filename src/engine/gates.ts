import type { Bit, GateKind } from './types'

export function gateInputCount(kind: GateKind): 1 | 2 {
  return kind === 'NOT' ? 1 : 2
}

export function applyGate(kind: GateKind, ins: Bit[]): Bit {
  const [a, b] = ins

  switch (kind) {
    case 'NOT':
      return a === 1 ? 0 : 1
    case 'AND':
      return a === 1 && b === 1 ? 1 : 0
    case 'OR':
      return a === 1 || b === 1 ? 1 : 0
    case 'XOR':
      return a !== b ? 1 : 0
    case 'NAND':
      return a === 1 && b === 1 ? 0 : 1
    case 'NOR':
      return a === 1 || b === 1 ? 0 : 1
  }
}
