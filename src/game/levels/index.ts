import type { Level, ChipMap } from './types';
import { l1 } from './01-light-it-up';
import { l2 } from './02-inverter';
import { l3 } from './03-only-when-both';
import { l4 } from './04-exactly-one';
import { l5 } from './05-majority-rules';
import { l6 } from './06-half-adder';
import { l7 } from './07-full-adder';
import { l8 } from './08-four-bit-adder';
import { l9 } from './09-show-the-answer';

export const LEVELS: Level[] = [l1, l2, l3, l4, l5, l6, l7, l8, l9];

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