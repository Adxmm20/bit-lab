import type { Level } from './types';
import { rowsFromFn } from '../../engine/truth';

/**
 * Level 4: the aha level. XOR is deliberately NOT in the palette — the player
 * must build "exactly one" out of NOT, AND and OR. Solving it is what unlocks XOR.
 */
export const l4: Level = {
  id: 'exactly-one',
  number: 4,
  chapter: 'logic',
  title: 'Exactly One',
  brief: 'The bulb should light up when exactly one switch is ON — not both, not neither.',
  spec: {
    inputs: ['A', 'B'],
    outputs: ['Y'],
    rows: rowsFromFn(['A', 'B'], ['Y'], ([a, b]) => [a ^ b]),
  },
  palette: ['NOT', 'AND', 'OR'],
  par: 5,
  hint: 'Ask yourself two questions. "Is at least one of them on?" gives you one answer. "Are both on?" gives you another. How could you combine those two answers so that "both on" cancels out?',
  concept: {
    name: 'XOR Gate',
    body: 'You just built XOR — "exclusive OR". It outputs 1 when exactly one input is 1, and 0 when both are. Notice what you had to do: OR told you if *any* were on, AND told you if *both* were on, and subtracting one from the other gave "exactly one". That pattern is so useful it has its own gate. **It is now in your palette.**',
  },
  board: { w: 720, h: 320 },
  reference: {
    nodes: [
      { id: 'a', kind: 'input', label: 'A', x: 48, y: 64 },
      { id: 'b', kind: 'input', label: 'B', x: 48, y: 200 },
      { id: 'or', kind: 'gate', gate: 'OR', x: 152, y: 48 },
      { id: 'and', kind: 'gate', gate: 'AND', x: 152, y: 176 },
      { id: 'not', kind: 'gate', gate: 'NOT', x: 288, y: 184 },
      { id: 'and2', kind: 'gate', gate: 'AND', x: 424, y: 112 },
      { id: 'y', kind: 'output', label: 'Y', x: 568, y: 132 },
    ],
    wires: [
      { from: { node: 'a', pin: 0 }, to: { node: 'or', pin: 0 } },
      { from: { node: 'b', pin: 0 }, to: { node: 'or', pin: 1 } },
      { from: { node: 'a', pin: 0 }, to: { node: 'and', pin: 0 } },
      { from: { node: 'b', pin: 0 }, to: { node: 'and', pin: 1 } },
      { from: { node: 'and', pin: 0 }, to: { node: 'not', pin: 0 } },
      { from: { node: 'or', pin: 0 }, to: { node: 'and2', pin: 0 } },
      { from: { node: 'not', pin: 0 }, to: { node: 'and2', pin: 1 } },
      { from: { node: 'and2', pin: 0 }, to: { node: 'y', pin: 0 } },
    ],
  },
};