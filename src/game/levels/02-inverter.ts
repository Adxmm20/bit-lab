import type { Level } from './types';
import { rowsFromFn } from '../../engine/truth';

/** Level 2: the bulb must be ON when the switch is OFF. This teaches NOT. */
export const l2: Level = {
  id: 'the-inverter',
  number: 2,
  chapter: 'signals',
  title: 'The Inverter',
  brief: 'The bulb should light up when the switch is OFF.',
  spec: {
    inputs: ['A'],
    outputs: ['Y'],
    rows: rowsFromFn(['A'], ['Y'], ([a]) => [a === 1 ? 0 : 1]),
  },
  palette: ['NOT'],
  par: 1,
  hint: 'There is a gate that turns 1 into 0 and 0 into 1. Its input connects to the switch; its output connects to the bulb.',
  concept: {
    name: 'NOT Gate',
    body: 'A NOT gate *inverts* whatever it receives. If the switch is ON (1), the bulb gets OFF (0). If the switch is OFF (0), the bulb gets ON (1). It is the simplest gate, and also the only one with a single input.',
  },
  board: { w: 720, h: 320 },
  reference: {
    nodes: [
      { id: 'a', kind: 'input', label: 'A', x: 48, y: 120 },
      { id: 'n', kind: 'gate', gate: 'NOT', x: 216, y: 120 },
      { id: 'y', kind: 'output', label: 'Y', x: 480, y: 120 },
    ],
    wires: [
      { from: { node: 'a', pin: 0 }, to: { node: 'n', pin: 0 } },
      { from: { node: 'n', pin: 0 }, to: { node: 'y', pin: 0 } },
    ],
  },
};