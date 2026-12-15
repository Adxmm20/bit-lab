import { LEVELS, chipCircuits, getLevel } from './index';
import { evaluateSpec, rowsFromFn } from '../../engine/truth';
import { nextGateSlot, nodeBox } from '../board';
import type { CircuitNode } from '../../engine/types';

it.each(LEVELS.map(l => [l.id, l] as const))('%s reference circuit satisfies its spec', (_id, level) => {
  const r = evaluateSpec(level.reference, level.spec, { chips: chipCircuits() });
  expect(r.error).toBeNull();
  expect(r.allPass).toBe(true);
});
it('every level is reachable by its declared palette', () => {
  for (const l of LEVELS) {
    const used = l.reference.nodes.filter(n => n.kind === 'gate').map(n => n.gate);
    for (const g of used) expect(l.palette).toContain(g);
  }
});

it('exactly-one withholds XOR from the palette', () => {
  const l = getLevel('exactly-one')!;
  expect(l.palette).toEqual(['NOT', 'AND', 'OR']);
  expect(l.spec.rows).toEqual(rowsFromFn(['A', 'B'], ['Y'], ([a, b]) => [a ^ b]));
});
it('exactly-one is not solvable with a single gate', () => {
  const l = getLevel('exactly-one')!;
  expect(l.par).toBeGreaterThan(1);
});
it('majority is 1 for exactly four of the eight rows', () => {
  const l = getLevel('majority-rules')!;
  expect(l.spec.rows.filter(r => r.out[0] === 1)).toHaveLength(4);
});
it('half adder has two outputs named S and C', () => {
  expect(getLevel('half-adder')!.spec.outputs).toEqual(['S', 'C']);
});
it('full adder has eight rows and two outputs', () => {
  const l = getLevel('full-adder')!;
  expect(l.spec.rows).toHaveLength(8);
  expect(l.spec.outputs).toEqual(['S', 'Cout']);
});
it('level 8 uses full-adder chips, not raw gates', () => {
  const l = getLevel('four-bit-adder')!;
  expect(l.chips).toEqual(['full-adder']);
  expect(l.reference.nodes.filter(n => n.kind === 'chip')).toHaveLength(4);
  expect(l.reference.nodes.filter(n => n.kind === 'gate')).toHaveLength(0);
});
it('level 8 covers all 256 combinations', () => {
  expect(getLevel('four-bit-adder')!.spec.rows).toHaveLength(256);
});
it('levels are numbered 1..n in order', () => {
  LEVELS.forEach((l, i) => expect(l.number).toBe(i + 1));
});

/*
 * A playtester looked for a three-input gate, found none, and concluded the
 * puzzle was impossible. The composition levels must say the rule out loud:
 * both in the always-visible palette note (levels with three inputs to merge)
 * and as the first sentence of their tier-1 hint (levels 5 and 7, where the
 * three-way merge is the whole puzzle).
 */
it('the three-input levels carry a palette note stating the two-input rule', () => {
  const noted = LEVELS.filter(l => l.paletteNote !== undefined).map(l => l.id);
  expect(noted).toEqual(['majority-rules', 'full-adder', 'show-the-answer']);
  for (const id of noted) {
    expect(getLevel(id)!.paletteNote).toMatch(/two inputs/);
  }
});
it('the composition levels open their hint with the two-input rule', () => {
  for (const id of ['majority-rules', 'full-adder']) {
    expect(getLevel(id)!.hint).toMatch(/^There is no three-input gate/);
  }
});
it('the bonus level is optional and comes last', () => {
  const last = LEVELS[LEVELS.length - 1];
  expect(last.id).toBe('show-the-answer');
  expect(last.chapter).toBe('bonus');
});
it('the bonus level is a 3-bit seven-segment encoder', () => {
  const l = getLevel('show-the-answer')!;
  expect(l.spec.inputs).toEqual(['B2', 'B1', 'B0']);
  expect(l.spec.outputs).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g']);
  expect(l.spec.rows).toHaveLength(8);
  expect(l.palette).toEqual(['NOT', 'AND', 'OR', 'XOR']);
  expect(l.par).toBe(48);
  expect(l.board).toEqual({ w: 1280, h: 760 });
});
it('the bonus level shows the standard seven-segment digits 0 to 7 in order', () => {
  const patterns = [
    '1111110',
    '0110000',
    '1101101',
    '1111001',
    '0110011',
    '1011011',
    '1011111',
    '1110000',
  ];
  const l = getLevel('show-the-answer')!;
  const digits = l.spec.rows.map(row => row.in[0] * 4 + row.in[1] * 2 + row.in[2]);

  expect(digits).toEqual([0, 1, 2, 3, 4, 5, 6, 7]);
  for (const row of l.spec.rows) {
    const digit = row.in[0] * 4 + row.in[1] * 2 + row.in[2];
    expect(row.out.join('')).toBe(patterns[digit]);
  }
});
it('the bonus board holds at least par non-overlapping gate slots', () => {
  const l = getLevel('show-the-answer')!;
  const nodes: CircuitNode[] = [];

  for (let i = 0; i < l.par; i++) {
    const { x, y } = nextGateSlot(l.board, nodes);
    nodes.push({ id: `g${i}`, kind: 'gate', gate: 'AND', x, y });
  }

  expect(new Set(nodes.map(n => `${n.x},${n.y}`)).size).toBe(l.par);

  const boxes = nodes.map(n => nodeBox(n));
  for (let i = 0; i < boxes.length; i++) {
    const box = boxes[i];
    expect(box.x).toBeGreaterThanOrEqual(0);
    expect(box.y).toBeGreaterThanOrEqual(0);
    expect(box.x + box.w).toBeLessThanOrEqual(l.board.w);
    expect(box.y + box.h).toBeLessThanOrEqual(l.board.h);

    for (let j = i + 1; j < boxes.length; j++) {
      const other = boxes[j];
      const overlapX = Math.min(box.x + box.w, other.x + other.w) - Math.max(box.x, other.x);
      const overlapY = Math.min(box.y + box.h, other.y + other.h) - Math.max(box.y, other.y);
      expect(overlapX > 0 && overlapY > 0).toBe(false);
    }
  }
});
