import type { Level } from './types';
import { rowsFromFn } from '../../engine/truth';

/** Level 5: majority of three. First level that needs composition at scale. */
export const l5: Level = {
  id: 'majority-rules',
  number: 5,
  chapter: 'logic',
  title: 'Majority Rules',
  brief: 'Three switches. The bulb lights when two or more of them are ON.',
  spec: {
    inputs: ['A', 'B', 'C'],
    outputs: ['Y'],
    rows: rowsFromFn(['A', 'B', 'C'], ['Y'], ([a, b, c]) => [(a + b + c) >= 2 ? 1 : 0]),
  },
  palette: ['NOT', 'AND', 'OR', 'XOR'],
  paletteNote: 'Every gate takes two inputs. Three signals? Chain two gates.',
  par: 5,
  hint: 'There is no three-input gate — every gate takes exactly two inputs. Three switches means three possible *pairs*. Check each pair for "both on", then light the bulb if any pair qualifies.',
  concept: {
    name: 'Majority Voting',
    body: 'You built a majority gate: 1 when at least two of three inputs are 1. Real hardware uses exactly this shape for error correction — three copies of a bit vote, and a single flipped bit is outvoted. You needed five gates; it can be done with fewer, but not many fewer.',
  },
  board: { w: 720, h: 400 },
  reference: {
    nodes: [
      { id: 'a', kind: 'input', label: 'A', x: 48, y: 48 },
      { id: 'b', kind: 'input', label: 'B', x: 48, y: 176 },
      { id: 'c', kind: 'input', label: 'C', x: 48, y: 304 },
      { id: 'ab', kind: 'gate', gate: 'AND', x: 152, y: 48 },
      { id: 'bc', kind: 'gate', gate: 'AND', x: 152, y: 176 },
      { id: 'ac', kind: 'gate', gate: 'AND', x: 152, y: 304 },
      { id: 'or1', kind: 'gate', gate: 'OR', x: 288, y: 96 },
      { id: 'or2', kind: 'gate', gate: 'OR', x: 424, y: 176 },
      { id: 'y', kind: 'output', label: 'Y', x: 568, y: 196 },
    ],
    wires: [
      { from: { node: 'a', pin: 0 }, to: { node: 'ab', pin: 0 } },
      { from: { node: 'b', pin: 0 }, to: { node: 'ab', pin: 1 } },
      { from: { node: 'b', pin: 0 }, to: { node: 'bc', pin: 0 } },
      { from: { node: 'c', pin: 0 }, to: { node: 'bc', pin: 1 } },
      { from: { node: 'a', pin: 0 }, to: { node: 'ac', pin: 0 } },
      { from: { node: 'c', pin: 0 }, to: { node: 'ac', pin: 1 } },
      { from: { node: 'ab', pin: 0 }, to: { node: 'or1', pin: 0 } },
      { from: { node: 'bc', pin: 0 }, to: { node: 'or1', pin: 1 } },
      { from: { node: 'or1', pin: 0 }, to: { node: 'or2', pin: 0 } },
      { from: { node: 'ac', pin: 0 }, to: { node: 'or2', pin: 1 } },
      { from: { node: 'or2', pin: 0 }, to: { node: 'y', pin: 0 } },
    ],
  },
};