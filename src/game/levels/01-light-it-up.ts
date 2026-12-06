import type { Level } from './types';
import { rowsFromFn } from '../../engine/truth';

/** Level 1: wire a switch to a bulb. Palette empty — no gates needed. */
export const l1: Level = {
  id: 'light-it-up',
  number: 1,
  chapter: 'signals',
  title: 'Light It Up',
  brief: 'The bulb should light up when the switch is ON.',
  spec: {
    inputs: ['A'],
    outputs: ['Y'],
    rows: rowsFromFn(['A'], ['Y'], ([a]) => [a]),
  },
  palette: [],
  par: 0,
  hint: 'Try connecting the switch to the bulb. Click a pin, then click the other pin.',
  concept: {
    name: 'A Wire',
    body: 'A switch carries either 0 (OFF) or 1 (ON). That tiny unit — 0 or 1 — is called a *bit*. Every computer works by moving these bits around.',
  },
  board: { w: 640, h: 320 },
  reference: {
    nodes: [
      { id: 'a', kind: 'input', label: 'A', x: 48, y: 120 },
      { id: 'y', kind: 'output', label: 'Y', x: 400, y: 120 },
    ],
    wires: [
      { from: { node: 'a', pin: 0 }, to: { node: 'y', pin: 0 } },
    ],
  },
};