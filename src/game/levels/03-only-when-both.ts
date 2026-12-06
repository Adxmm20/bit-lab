import type { Level } from './types';
import { rowsFromFn } from '../../engine/truth';

/** Level 3: the bulb lights only when BOTH switches are ON. This teaches AND. */
export const l3: Level = {
  id: 'only-when-both',
  number: 3,
  chapter: 'signals',
  title: 'Only When Both',
  brief: 'The bulb should light up ONLY when both switches are ON. If either is OFF, the bulb must be OFF too.',
  spec: {
    inputs: ['A', 'B'],
    outputs: ['Y'],
    rows: rowsFromFn(['A', 'B'], ['Y'], ([a, b]) => [a & b]),
  },
  palette: ['NOT', 'AND'],
  par: 1,
  hint: 'Look for the gate that only gives ON when *both* of its inputs are ON. Wire both switches to it.',
  concept: {
    name: 'AND Gate',
    body: 'An AND gate outputs 1 only when *every* input is 1. If any input is 0, the output is 0. This is the first gate with two inputs — the building block of decision-making in circuits.',
  },
  board: { w: 720, h: 320 },
  reference: {
    nodes: [
      { id: 'a', kind: 'input', label: 'A', x: 48, y: 80 },
      { id: 'b', kind: 'input', label: 'B', x: 48, y: 200 },
      { id: 'g', kind: 'gate', gate: 'AND', x: 216, y: 140 },
      { id: 'y', kind: 'output', label: 'Y', x: 480, y: 140 },
    ],
    wires: [
      { from: { node: 'a', pin: 0 }, to: { node: 'g', pin: 0 } },
      { from: { node: 'b', pin: 0 }, to: { node: 'g', pin: 1 } },
      { from: { node: 'g', pin: 0 }, to: { node: 'y', pin: 0 } },
    ],
  },
};