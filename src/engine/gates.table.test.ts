import { applyGate, gateInputCount } from './gates';
import type { Bit, GateKind } from './types';

type Row = { kind: GateKind; ins: Bit[]; out: Bit };

// Every row of every gate's truth table, exhaustively.
const TABLE: Row[] = [
  { kind: 'NOT', ins: [0], out: 1 },
  { kind: 'NOT', ins: [1], out: 0 },

  { kind: 'AND', ins: [0, 0], out: 0 },
  { kind: 'AND', ins: [0, 1], out: 0 },
  { kind: 'AND', ins: [1, 0], out: 0 },
  { kind: 'AND', ins: [1, 1], out: 1 },

  { kind: 'OR', ins: [0, 0], out: 0 },
  { kind: 'OR', ins: [0, 1], out: 1 },
  { kind: 'OR', ins: [1, 0], out: 1 },
  { kind: 'OR', ins: [1, 1], out: 1 },

  { kind: 'XOR', ins: [0, 0], out: 0 },
  { kind: 'XOR', ins: [0, 1], out: 1 },
  { kind: 'XOR', ins: [1, 0], out: 1 },
  { kind: 'XOR', ins: [1, 1], out: 0 },

  { kind: 'NAND', ins: [0, 0], out: 1 },
  { kind: 'NAND', ins: [0, 1], out: 1 },
  { kind: 'NAND', ins: [1, 0], out: 1 },
  { kind: 'NAND', ins: [1, 1], out: 0 },

  { kind: 'NOR', ins: [0, 0], out: 1 },
  { kind: 'NOR', ins: [0, 1], out: 0 },
  { kind: 'NOR', ins: [1, 0], out: 0 },
  { kind: 'NOR', ins: [1, 1], out: 0 },
];

const KINDS: GateKind[] = ['NOT', 'AND', 'OR', 'XOR', 'NAND', 'NOR'];

describe('gate truth tables', () => {
  it.each(TABLE)('$kind($ins) = $out', ({ kind, ins, out }) => {
    expect(applyGate(kind, ins)).toBe(out);
  });

  it('covers every row of every gate', () => {
    expect([...new Set(TABLE.map(r => r.kind))].sort()).toEqual([...KINDS].sort());

    for (const kind of KINDS) {
      const rows = TABLE.filter(r => r.kind === kind);
      const expectedRows = kind === 'NOT' ? 2 : 4;
      expect(rows).toHaveLength(expectedRows);
      expect(new Set(rows.map(r => r.ins.join(''))).size).toBe(expectedRows);
      for (const row of rows) {
        expect(row.ins).toHaveLength(gateInputCount(kind));
      }
    }
  });
});
