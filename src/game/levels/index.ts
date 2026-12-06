import type { Level, ChipMap } from './types';
import { l1 } from './01-light-it-up';
import { l2 } from './02-inverter';
import { l3 } from './03-only-when-both';

export const LEVELS: Level[] = [l1, l2, l3];

export function getLevel(id: string): Level | undefined {
  return LEVELS.find(l => l.id === id);
}

/** Build a chip map from every level that has a reference circuit. */
export function chipCircuits(): ChipMap {
  const m: ChipMap = {};
  for (const l of LEVELS) {
    m[l.id] = l.reference;
  }
  return m;
}