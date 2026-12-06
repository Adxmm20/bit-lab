import { LEVELS, chipCircuits, getLevel } from './index';
import { evaluateSpec, rowsFromFn } from '../../engine/truth';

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
