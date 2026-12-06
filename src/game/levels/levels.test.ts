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
it('the bonus level is optional and comes last', () => {
  const last = LEVELS[LEVELS.length - 1];
  expect(last.id).toBe('show-the-answer');
  expect(last.chapter).toBe('bonus');
});
it('the bonus level is a 3-bit seven-segment encoder', () => {
  const l = getLevel('show-the-answer')!;
  expect(l.spec.inputs).toEqual(['B0', 'B1', 'B2']);
  expect(l.spec.outputs).toEqual(['a', 'b', 'c', 'd', 'e', 'f', 'g']);
  expect(l.spec.rows).toHaveLength(8);
  expect(l.palette).toEqual(['NOT', 'AND', 'OR', 'XOR']);
  expect(l.par).toBe(30);
  expect(l.board).toEqual({ w: 1040, h: 560 });
});
it('the bonus level shows the standard seven-segment digits 0 to 7', () => {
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
  const digits = l.spec.rows.map(row => row.in[0] + 2 * row.in[1] + 4 * row.in[2]);

  expect(new Set(digits).size).toBe(8);
  for (const row of l.spec.rows) {
    const digit = row.in[0] + 2 * row.in[1] + 4 * row.in[2];
    expect(row.out.join('')).toBe(patterns[digit]);
  }
});
