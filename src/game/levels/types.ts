import type { Spec, Circuit, GateKind } from '../../engine/types';

export type { ChipMap } from '../../engine/types';

/** A read-only output device drawn beside the spec's output pins. */
export type LevelDisplay = 'seven-segment';

export type Level = {
  id: string;
  number: number;
  chapter: 'signals' | 'logic' | 'math' | 'machine' | 'bonus';
  title: string;
  brief: string;
  spec: Spec;
  palette: GateKind[];
  /**
   * A line shown under the palette buttons, stating a rule of the parts (not
   * the puzzle's answer). Used on levels whose three inputs must be merged
   * through two-input gates — a playtester hunted for a three-input gate and
   * gave up, so the rule is said out loud there.
   */
  paletteNote?: string;
  chips?: string[];
  par: number;
  hint: string;
  concept: { name: string; body: string };
  board: { w: number; h: number };
  /** An output device to draw beside the bulbs, driven by the outputs. */
  display?: LevelDisplay;
  reference: Circuit;
};

/** Number of gates and chips in a circuit — does not count input/output nodes. */
export function gateCount(circuit: Circuit): number {
  return circuit.nodes.filter(n => n.kind === 'gate' || n.kind === 'chip').length;
}