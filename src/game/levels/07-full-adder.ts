import type { Level } from './types';
import { rowsFromFn } from '../../engine/truth';

/**
 * Level 7: the hardest single level. Three inputs, two outputs, eight rows.
 * A half adder cannot take a carry in — this is the level that forces the idea.
 */
export const l7: Level = {
  id: 'full-adder',
  number: 7,
  chapter: 'math',
  title: 'Full Adder',
  brief: 'Now there is a third switch, Cin — a carry arriving from the column to your right. Add all three bits and light S and Cout.',
  spec: {
    inputs: ['A', 'B', 'Cin'],
    outputs: ['S', 'Cout'],
    rows: rowsFromFn(['A', 'B', 'Cin'], ['S', 'Cout'], ([a, b, cin]) => {
      const sum = a + b + cin;
      return [sum % 2, sum >= 2 ? 1 : 0];
    }),
  },
  palette: ['NOT', 'AND', 'OR', 'XOR'],
  paletteNote: 'Every gate takes two inputs. Three signals? Chain two gates.',
  par: 5,
  hint: 'There is no three-input gate — every gate takes exactly two inputs. Add two of the three first, exactly as you did in the half adder. That gives you a sum and a carry. Now add the third bit to that sum. You will have two carries — what should happen to them?',
  concept: {
    name: 'Full Adder',
    body: 'A full adder takes a carry in as well as two bits, so it can be chained. S is the sum, Cout is what carries to the next column. Two half adders and one OR gate make one full adder — which is exactly what you just built. Next level, you will use it as a single part.',
  },
  board: { w: 880, h: 400 },
  reference: {
    nodes: [
      { id: 'a', kind: 'input', label: 'A', x: 48, y: 48 },
      { id: 'b', kind: 'input', label: 'B', x: 48, y: 168 },
      { id: 'cin', kind: 'input', label: 'Cin', x: 48, y: 288 },
      { id: 'x1', kind: 'gate', gate: 'XOR', x: 152, y: 48 },
      { id: 'and1', kind: 'gate', gate: 'AND', x: 152, y: 168 },
      { id: 'x2', kind: 'gate', gate: 'XOR', x: 288, y: 288 },
      { id: 'and2', kind: 'gate', gate: 'AND', x: 424, y: 288 },
      { id: 'or1', kind: 'gate', gate: 'OR', x: 560, y: 216 },
      { id: 's', kind: 'output', label: 'S', x: 740, y: 308 },
      { id: 'cout', kind: 'output', label: 'Cout', x: 740, y: 236 },
    ],
    wires: [
      { from: { node: 'a', pin: 0 }, to: { node: 'x1', pin: 0 } },
      { from: { node: 'b', pin: 0 }, to: { node: 'x1', pin: 1 } },
      { from: { node: 'a', pin: 0 }, to: { node: 'and1', pin: 0 } },
      { from: { node: 'b', pin: 0 }, to: { node: 'and1', pin: 1 } },
      { from: { node: 'x1', pin: 0 }, to: { node: 'x2', pin: 0 } },
      { from: { node: 'cin', pin: 0 }, to: { node: 'x2', pin: 1 } },
      { from: { node: 'x1', pin: 0 }, to: { node: 'and2', pin: 0 } },
      { from: { node: 'cin', pin: 0 }, to: { node: 'and2', pin: 1 } },
      { from: { node: 'and1', pin: 0 }, to: { node: 'or1', pin: 0 } },
      { from: { node: 'and2', pin: 0 }, to: { node: 'or1', pin: 1 } },
      { from: { node: 'x2', pin: 0 }, to: { node: 's', pin: 0 } },
      { from: { node: 'or1', pin: 0 }, to: { node: 'cout', pin: 0 } },
    ],
  },
};