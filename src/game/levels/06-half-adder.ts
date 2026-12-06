import type { Level } from './types';
import { rowsFromFn } from '../../engine/truth';

/**
 * Level 6: the emotional peak. Two outputs, and the player builds arithmetic
 * for the first time. XOR appears here as a reward for level 4.
 */
export const l6: Level = {
  id: 'half-adder',
  number: 6,
  chapter: 'math',
  title: 'Half Adder',
  brief: 'Two switches are two bits you want to add. Light S with the sum, and C when the addition carries over.',
  spec: {
    inputs: ['A', 'B'],
    outputs: ['S', 'C'],
    rows: rowsFromFn(['A', 'B'], ['S', 'C'], ([a, b]) => {
      const sum = a + b;
      return [sum % 2, sum >= 2 ? 1 : 0];
    }),
  },
  palette: ['NOT', 'AND', 'OR', 'XOR'],
  par: 2,
  hint: 'Think about adding 1 and 1 in your head. The sum bit is 0 and you carry a 1. "Carry a 1" is exactly "both are on". The sum bit is 1 when exactly one is on, and 0 when both are.',
  concept: {
    name: 'Half Adder',
    body: 'This is a half adder, and it is real arithmetic. S is the sum bit, C is the carry. With two gates you can add two binary digits. Chain these together and you can add bigger numbers — that is the next level.',
  },
  board: { w: 720, h: 360 },
  reference: {
    nodes: [
      { id: 'a', kind: 'input', label: 'A', x: 48, y: 64 },
      { id: 'b', kind: 'input', label: 'B', x: 48, y: 216 },
      { id: 'x', kind: 'gate', gate: 'XOR', x: 152, y: 48 },
      { id: 'and', kind: 'gate', gate: 'AND', x: 152, y: 176 },
      { id: 's', kind: 'output', label: 'S', x: 400, y: 68 },
      { id: 'c', kind: 'output', label: 'C', x: 400, y: 196 },
    ],
    wires: [
      { from: { node: 'a', pin: 0 }, to: { node: 'x', pin: 0 } },
      { from: { node: 'b', pin: 0 }, to: { node: 'x', pin: 1 } },
      { from: { node: 'a', pin: 0 }, to: { node: 'and', pin: 0 } },
      { from: { node: 'b', pin: 0 }, to: { node: 'and', pin: 1 } },
      { from: { node: 'x', pin: 0 }, to: { node: 's', pin: 0 } },
      { from: { node: 'and', pin: 0 }, to: { node: 'c', pin: 0 } },
    ],
  },
};