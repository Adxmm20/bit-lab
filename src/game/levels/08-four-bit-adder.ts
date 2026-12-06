import type { Level } from './types';
import { rowsFromFn } from '../../engine/truth';

/**
 * Level 8: the boss. The player adds two four-bit numbers, but not by wiring
 * twenty gates — they place four copies of the full adder they built in level 7
 * and chain the carries. Hierarchical design, in one move.
 *
 * A chip's pins are one typed list: inputs first, then outputs. A full-adder
 * chip therefore has A on pin 0, B on pin 1, Cin on pin 2, S on pin 3 and Cout
 * on pin 4. The lowest chip's Cin is deliberately unconnected: an open input
 * pin reads 0, which is exactly the carry into the units column.
 */
const PIN_A = 0;
const PIN_B = 1;
const PIN_CIN = 2;
const PIN_S = 3;
const PIN_COUT = 4;

export const l8: Level = {
  id: 'four-bit-adder',
  number: 8,
  chapter: 'machine',
  title: 'Four-Bit Adder',
  brief:
    'Two four-bit numbers, A and B. Add them and show the five-bit answer. You already built the part that does this one column at a time — now use four of them.',
  spec: {
    inputs: ['A0', 'A1', 'A2', 'A3', 'B0', 'B1', 'B2', 'B3'],
    outputs: ['S0', 'S1', 'S2', 'S3', 'Cout'],
    rows: rowsFromFn(
      ['A0', 'A1', 'A2', 'A3', 'B0', 'B1', 'B2', 'B3'],
      ['S0', 'S1', 'S2', 'S3', 'Cout'],
      ([a0, a1, a2, a3, b0, b1, b2, b3]) => {
        const a = a0 + 2 * a1 + 4 * a2 + 8 * a3;
        const b = b0 + 2 * b1 + 4 * b2 + 8 * b3;
        const sum = a + b;
        return [sum % 2, (sum >> 1) % 2, (sum >> 2) % 2, (sum >> 3) % 2, (sum >> 4) % 2];
      },
    ),
  },
  palette: ['NOT', 'AND', 'OR', 'XOR'],
  chips: ['full-adder'],
  par: 4,
  hint: 'Each column of the addition is one full adder. The carry out of one column is the carry in of the next. Start at the lowest bit and let the carry travel left.',
  concept: {
    name: 'Chip',
    body: 'You just built a four-bit adder out of a part you designed yourself. The full adder from level 7 became a chip, and you placed four of them without rewiring a single gate. This is how real processors are made: small parts, proven once, then reused by the thousand inside bigger parts that were designed exactly the same way.',
  },
  board: { w: 1040, h: 520 },
  reference: {
    nodes: [
      { id: 'a0', kind: 'input', label: 'A0', x: 48, y: 304 },
      { id: 'a1', kind: 'input', label: 'A1', x: 48, y: 244 },
      { id: 'a2', kind: 'input', label: 'A2', x: 48, y: 184 },
      { id: 'a3', kind: 'input', label: 'A3', x: 48, y: 124 },
      { id: 'b0', kind: 'input', label: 'B0', x: 48, y: 344 },
      { id: 'b1', kind: 'input', label: 'B1', x: 48, y: 284 },
      { id: 'b2', kind: 'input', label: 'B2', x: 48, y: 224 },
      { id: 'b3', kind: 'input', label: 'B3', x: 48, y: 164 },
      { id: 'fa0', kind: 'chip', levelId: 'full-adder', x: 208, y: 320 },
      { id: 'fa1', kind: 'chip', levelId: 'full-adder', x: 424, y: 260 },
      { id: 'fa2', kind: 'chip', levelId: 'full-adder', x: 640, y: 200 },
      { id: 'fa3', kind: 'chip', levelId: 'full-adder', x: 856, y: 140 },
      { id: 's0', kind: 'output', label: 'S0', x: 1032, y: 336 },
      { id: 's1', kind: 'output', label: 'S1', x: 1032, y: 276 },
      { id: 's2', kind: 'output', label: 'S2', x: 1032, y: 216 },
      { id: 's3', kind: 'output', label: 'S3', x: 1032, y: 156 },
      { id: 'cout', kind: 'output', label: 'Cout', x: 1032, y: 96 },
    ],
    wires: [
      // Units column: Cin is left open and reads 0.
      { from: { node: 'a0', pin: 0 }, to: { node: 'fa0', pin: PIN_A } },
      { from: { node: 'b0', pin: 0 }, to: { node: 'fa0', pin: PIN_B } },
      { from: { node: 'fa0', pin: PIN_S }, to: { node: 's0', pin: 0 } },
      { from: { node: 'fa0', pin: PIN_COUT }, to: { node: 'fa1', pin: PIN_CIN } },
      // Twos column.
      { from: { node: 'a1', pin: 0 }, to: { node: 'fa1', pin: PIN_A } },
      { from: { node: 'b1', pin: 0 }, to: { node: 'fa1', pin: PIN_B } },
      { from: { node: 'fa1', pin: PIN_S }, to: { node: 's1', pin: 0 } },
      { from: { node: 'fa1', pin: PIN_COUT }, to: { node: 'fa2', pin: PIN_CIN } },
      // Fours column.
      { from: { node: 'a2', pin: 0 }, to: { node: 'fa2', pin: PIN_A } },
      { from: { node: 'b2', pin: 0 }, to: { node: 'fa2', pin: PIN_B } },
      { from: { node: 'fa2', pin: PIN_S }, to: { node: 's2', pin: 0 } },
      { from: { node: 'fa2', pin: PIN_COUT }, to: { node: 'fa3', pin: PIN_CIN } },
      // Eights column: its carry out is the fifth answer bit.
      { from: { node: 'a3', pin: 0 }, to: { node: 'fa3', pin: PIN_A } },
      { from: { node: 'b3', pin: 0 }, to: { node: 'fa3', pin: PIN_B } },
      { from: { node: 'fa3', pin: PIN_S }, to: { node: 's3', pin: 0 } },
      { from: { node: 'fa3', pin: PIN_COUT }, to: { node: 'cout', pin: 0 } },
    ],
  },
};
