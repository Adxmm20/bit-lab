import { allCombinations, evaluateSpec, rowsFromFn } from './truth';
import type { Circuit, CircuitNode, GateKind, Spec, Wire } from './types';

const wire = (from: [string, number], to: [string, number]): Wire => ({
  from: { node: from[0], pin: from[1] },
  to: { node: to[0], pin: to[1] },
});

const input = (id: string, label: string): CircuitNode => ({ id, kind: 'input', label, x: 0, y: 0 });
const output = (id: string, label: string): CircuitNode => ({ id, kind: 'output', label, x: 0, y: 0 });
const gate = (id: string, kind: GateKind): CircuitNode => ({ id, kind: 'gate', gate: kind, x: 0, y: 0 });

const notCircuit: Circuit = {
  nodes: [input('a', 'A'), gate('n', 'NOT'), output('y', 'Y')],
  wires: [wire(['a', 0], ['n', 0]), wire(['n', 0], ['y', 0])],
};

const andCircuit: Circuit = {
  nodes: [input('a', 'A'), input('b', 'B'), gate('g', 'AND'), output('y', 'Y')],
  wires: [wire(['a', 0], ['g', 0]), wire(['b', 0], ['g', 1]), wire(['g', 0], ['y', 0])],
};

const notSpec: Spec = {
  inputs: ['A'],
  outputs: ['Y'],
  rows: [
    { in: [0], out: [1] },
    { in: [1], out: [0] },
  ],
};

const xorSpec: Spec = {
  inputs: ['A', 'B'],
  outputs: ['Y'],
  rows: rowsFromFn(['A', 'B'], ['Y'], ([a, b]) => [a === b ? 0 : 1]),
};

const cycleCircuit: Circuit = {
  nodes: [gate('n1', 'NOT'), gate('n2', 'NOT')],
  wires: [wire(['n1', 0], ['n2', 0]), wire(['n2', 0], ['n1', 0])],
};

const anySpec: Spec = { inputs: ['A'], outputs: ['Y'], rows: [{ in: [0], out: [1] }] };

it('passes when every row matches', () => {
  expect(evaluateSpec(notCircuit, notSpec).allPass).toBe(true);
});

it('reports the actual value for failing rows', () => {
  const r = evaluateSpec(andCircuit, xorSpec);
  expect(r.allPass).toBe(false);
  expect(r.rows.find(x => !x.pass)?.actual).toEqual([0]);
});

it('generates all 8 combinations of three inputs', () => {
  expect(allCombinations(3)).toHaveLength(8);
  expect(allCombinations(3)[5]).toEqual([1, 0, 1]);
});

it('reports a cycle instead of throwing', () => {
  expect(evaluateSpec(cycleCircuit, anySpec).error?.code).toBe('CYCLE');
});

it('never marks a board with an evaluation error as all-pass', () => {
  // The row "matches" (a cycling board has no outputs, so actual reads [0]) but
  // the CYCLE error must still force allPass to false.
  const zeroSpec: Spec = { inputs: ['A'], outputs: ['Y'], rows: [{ in: [0], out: [0] }] };
  const r = evaluateSpec(cycleCircuit, zeroSpec);
  expect(r.rows[0].pass).toBe(true);
  expect(r.error?.code).toBe('CYCLE');
  expect(r.allPass).toBe(false);
});

it('builds every row with rowsFromFn in ascending binary order', () => {
  const rows = rowsFromFn(['A', 'B'], ['Y'], ([a, b]) => [a === 1 && b === 1 ? 1 : 0]);
  expect(rows).toEqual([
    { in: [0, 0], out: [0] },
    { in: [0, 1], out: [0] },
    { in: [1, 0], out: [0] },
    { in: [1, 1], out: [1] },
  ]);
});

it('orders actual values by declared outputs and reads missing labels as 0', () => {
  const circuit: Circuit = {
    nodes: [input('a', 'A'), gate('n', 'NOT'), output('y', 'Y'), output('z', 'Z')],
    wires: [wire(['a', 0], ['n', 0]), wire(['n', 0], ['y', 0])],
  };
  const spec: Spec = { inputs: ['A'], outputs: ['Y', 'Z'], rows: [{ in: [0], out: [1, 0] }] };
  const r = evaluateSpec(circuit, spec);
  expect(r.rows[0].actual).toEqual([1, 0]);
  expect(r.rows[0].pass).toBe(true);
});

it('accepts the optional chips argument without using it yet', () => {
  expect(evaluateSpec(notCircuit, notSpec, { chips: {} }).allPass).toBe(true);
});

it('allCombinations(0) is the single empty tuple', () => {
  expect(allCombinations(0)).toEqual([[]]);
});
