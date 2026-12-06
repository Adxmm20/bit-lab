import { buildSop } from './sop';
import { evaluateSpec, rowsFromFn } from '../../engine/truth';
import type { Spec } from '../../engine/types';

describe('buildSop', () => {
  it('buildSop produces a circuit that satisfies the spec it was given', () => {
    const spec: Spec = {
      inputs: ['A', 'B'],
      outputs: ['Y'],
      rows: rowsFromFn(['A', 'B'], ['Y'], ([a, b]) => [a & b]),
    };
    expect(evaluateSpec(buildSop(spec), spec).allPass).toBe(true);
  });

  it('buildSop handles a spec with two outputs', () => {
    const spec: Spec = {
      inputs: ['A', 'B'],
      outputs: ['S', 'C'],
      rows: rowsFromFn(['A', 'B'], ['S', 'C'], ([a, b]) => [a ^ b, a & b]),
    };
    expect(evaluateSpec(buildSop(spec), spec).allPass).toBe(true);
  });

  it('builds a one-input inverter without an AND gate', () => {
    const spec: Spec = {
      inputs: ['A'],
      outputs: ['Y'],
      rows: rowsFromFn(['A'], ['Y'], ([a]) => [a === 1 ? 0 : 1]),
    };
    const circuit = buildSop(spec);

    expect(circuit.nodes.some(n => n.kind === 'gate' && n.gate === 'NOT')).toBe(true);
    expect(circuit.nodes.some(n => n.kind === 'gate' && n.gate === 'AND')).toBe(false);
    expect(evaluateSpec(circuit, spec).allPass).toBe(true);
  });

  it('drives an output that is zero on every row to zero', () => {
    const spec: Spec = {
      inputs: ['A', 'B'],
      outputs: ['Y'],
      rows: rowsFromFn(['A', 'B'], ['Y'], () => [0]),
    };
    const circuit = buildSop(spec);

    expect(circuit.nodes.filter(n => n.kind === 'output')).toHaveLength(1);
    expect(evaluateSpec(circuit, spec).allPass).toBe(true);
  });

  it('builds an output that is one on every row', () => {
    const spec: Spec = {
      inputs: ['A', 'B'],
      outputs: ['Y'],
      rows: rowsFromFn(['A', 'B'], ['Y'], () => [1]),
    };
    expect(evaluateSpec(buildSop(spec), spec).allPass).toBe(true);
  });

  it('inverts each input once, no matter how many terms need it', () => {
    const spec: Spec = {
      inputs: ['A', 'B'],
      outputs: ['Y', 'Z'],
      rows: rowsFromFn(['A', 'B'], ['Y', 'Z'], ([a, b]) => [a & b, a === 0 && b === 0 ? 1 : 0]),
    };
    const circuit = buildSop(spec);

    expect(circuit.nodes.filter(n => n.kind === 'gate' && n.gate === 'NOT')).toHaveLength(2);
    expect(evaluateSpec(circuit, spec).allPass).toBe(true);
  });

  it('uses unique node ids and only NOT, AND and OR gates', () => {
    const spec: Spec = {
      inputs: ['A', 'B', 'C'],
      outputs: ['Y', 'Z'],
      rows: rowsFromFn(['A', 'B', 'C'], ['Y', 'Z'], ([a, b, c]) => [
        (a + b + c) % 2,
        a === 1 && c === 0 ? 1 : 0,
      ]),
    };
    const circuit = buildSop(spec);
    const ids = circuit.nodes.map(n => n.id);

    expect(new Set(ids).size).toBe(ids.length);
    for (const node of circuit.nodes) {
      if (node.kind === 'gate') expect(['NOT', 'AND', 'OR']).toContain(node.gate);
    }
    expect(evaluateSpec(circuit, spec).allPass).toBe(true);
  });
});
