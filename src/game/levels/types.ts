import type { Spec, Circuit, GateKind } from '../../engine/types';

export type { ChipMap } from '../../engine/types';

export type Level = {
  id: string;
  number: number;
  chapter: 'signals' | 'logic' | 'math' | 'machine' | 'bonus';
  title: string;
  brief: string;
  spec: Spec;
  palette: GateKind[];
  chips?: string[];
  par: number;
  hint: string;
  concept: { name: string; body: string };
  board: { w: number; h: number };
  reference: Circuit;
};

/** Number of gates and chips in a circuit — does not count input/output nodes. */
export function gateCount(circuit: Circuit): number {
  return circuit.nodes.filter(n => n.kind === 'gate' || n.kind === 'chip').length;
}