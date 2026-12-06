import { evaluateCircuit } from './evaluate';
import { inputPinsOf, outputPinsOf, topoSort, validateCircuit } from './graph';
import type { Bit, Circuit, CircuitNode, GateKind, Wire } from './types';

const wire = (from: [string, number], to: [string, number]): Wire => ({
  from: { node: from[0], pin: from[1] },
  to: { node: to[0], pin: to[1] },
});

const input = (id: string, label: string): CircuitNode => ({ id, kind: 'input', label, x: 0, y: 0 });
const output = (id: string, label: string): CircuitNode => ({ id, kind: 'output', label, x: 0, y: 0 });
const gate = (id: string, kind: GateKind): CircuitNode => ({ id, kind: 'gate', gate: kind, x: 0, y: 0 });
const chip = (id: string): CircuitNode => ({ id, kind: 'chip', levelId: 'half-adder', x: 0, y: 0 });

it('evaluates a NOT gate from a switch', () => {
  const c: Circuit = {
    nodes: [input('a', 'A'), gate('n', 'NOT'), output('y', 'Y')],
    wires: [wire(['a', 0], ['n', 0]), wire(['n', 0], ['y', 0])],
  };
  expect(evaluateCircuit(c, { A: 0 }).outputs).toEqual({ Y: 1 });
});

it('supports fan-out from one output pin', () => {
  const c: Circuit = {
    nodes: [input('a', 'A'), gate('n1', 'NOT'), gate('n2', 'NOT'), output('y1', 'Y1'), output('y2', 'Y2')],
    wires: [
      wire(['a', 0], ['n1', 0]),
      wire(['a', 0], ['n2', 0]),
      wire(['n1', 0], ['y1', 0]),
      wire(['n2', 0], ['y2', 0]),
    ],
  };
  expect(evaluateCircuit(c, { A: 0 }).outputs).toEqual({ Y1: 1, Y2: 1 });
  expect(evaluateCircuit(c, { A: 1 }).outputs).toEqual({ Y1: 0, Y2: 0 });
});

it('reads an unconnected input pin as 0 and reports it as floating', () => {
  const r = evaluateCircuit(
    {
      nodes: [input('a', 'A'), gate('n', 'NOT'), output('y', 'Y')],
      wires: [wire(['n', 0], ['y', 0])],
    },
    {},
  );
  expect(r.outputs).toEqual({ Y: 1 });
  expect(r.floating.length).toBe(1);
  expect(r.floating[0]).toEqual({ node: 'n', pin: 0 });
});

it('evaluates an empty or half-wired board without throwing', () => {
  expect(() => evaluateCircuit({ nodes: [], wires: [] }, {})).not.toThrow();

  const r = evaluateCircuit(
    {
      nodes: [input('a', 'A'), gate('n', 'AND'), output('y', 'Y')],
      wires: [wire(['a', 0], ['n', 0])],
    },
    { A: 1 },
  );
  expect(r.outputs).toEqual({ Y: 0 });
  expect(r.floating).toContainEqual({ node: 'n', pin: 1 });
  expect(r.floating).toContainEqual({ node: 'y', pin: 0 });
  expect(r.error).toBeNull();
});

it('rejects two wires into the same input pin', () => {
  const wireTo = (): Wire => ({ from: { node: 'x', pin: 0 }, to: { node: 'n', pin: 0 } });
  const errs = validateCircuit({ nodes: [], wires: [wireTo(), wireTo()] });
  expect(errs.map(e => e.code)).toContain('DUPLICATE_DRIVER');

  const driven = validateCircuit({
    nodes: [input('a', 'A'), input('b', 'B'), gate('n', 'AND')],
    wires: [wire(['a', 0], ['n', 0]), wire(['b', 0], ['n', 0])],
  });
  expect(driven.map(e => e.code)).toContain('DUPLICATE_DRIVER');
  expect(driven.find(e => e.code === 'DUPLICATE_DRIVER')?.pins).toEqual([
    { node: 'n', pin: 0 },
    { node: 'a', pin: 0 },
    { node: 'b', pin: 0 },
  ]);
});

it('detects a combinational cycle', () => {
  const cycleCircuit: Circuit = {
    nodes: [gate('n1', 'NOT'), gate('n2', 'NOT')],
    wires: [wire(['n1', 0], ['n2', 0]), wire(['n2', 0], ['n1', 0])],
  };
  const r = evaluateCircuit(cycleCircuit, {});
  expect(r.error?.code).toBe('CYCLE');
  expect(r.outputs).toEqual({});
});

it('reports unknown nodes referenced by wires', () => {
  const errs = validateCircuit({ nodes: [gate('n', 'NOT')], wires: [wire(['ghost', 0], ['n', 0])] });
  expect(errs.map(e => e.code)).toEqual(['UNKNOWN_NODE']);
  expect(errs[0].pins).toEqual([{ node: 'ghost', pin: 0 }]);
});

it('rejects out-of-range and wrongly typed pins', () => {
  const errs = validateCircuit({
    nodes: [input('a', 'A'), gate('n', 'NOT'), output('y', 'Y')],
    wires: [
      wire(['n', 1], ['y', 0]), // a NOT gate has no output pin 1
      wire(['y', 0], ['n', 0]), // an output node has no output pin
      wire(['a', 0], ['a', 0]), // an input node has no input pin
    ],
  });
  expect(errs).toHaveLength(3);
  expect(errs.every(e => e.code === 'BAD_PIN')).toBe(true);
});

it('accepts a valid circuit with no errors', () => {
  const c: Circuit = {
    nodes: [input('a', 'A'), gate('n', 'NOT'), output('y', 'Y')],
    wires: [wire(['a', 0], ['n', 0]), wire(['n', 0], ['y', 0])],
  };
  expect(validateCircuit(c)).toEqual([]);
});

it('enumerates input and output pins per node kind', () => {
  expect(inputPinsOf(input('a', 'A'))).toEqual([]);
  expect(outputPinsOf(input('a', 'A'))).toEqual([{ node: 'a', pin: 0 }]);

  expect(inputPinsOf(output('y', 'Y'))).toEqual([{ node: 'y', pin: 0 }]);
  expect(outputPinsOf(output('y', 'Y'))).toEqual([]);

  expect(inputPinsOf(gate('n', 'NOT'))).toEqual([{ node: 'n', pin: 0 }]);
  expect(inputPinsOf(gate('and', 'AND'))).toEqual([
    { node: 'and', pin: 0 },
    { node: 'and', pin: 1 },
  ]);
  expect(outputPinsOf(gate('and', 'AND'))).toEqual([{ node: 'and', pin: 0 }]);

  expect(inputPinsOf(chip('c'))).toEqual([]);
  expect(outputPinsOf(chip('c'))).toEqual([]);
});

it('topologically orders a chain and reports a cycle', () => {
  const chain: Circuit = {
    nodes: [input('a', 'A'), gate('n', 'NOT'), output('y', 'Y')],
    wires: [wire(['a', 0], ['n', 0]), wire(['n', 0], ['y', 0])],
  };
  expect(topoSort(chain)).toEqual(['a', 'n', 'y']);

  const cycle: Circuit = {
    nodes: [gate('n1', 'NOT'), gate('n2', 'NOT')],
    wires: [wire(['n1', 0], ['n2', 0]), wire(['n2', 0], ['n1', 0])],
  };
  expect(topoSort(cycle)).toEqual({ cycle: true });
});

it('evaluates a chip output as 0 until chips are implemented', () => {
  const c: Circuit = {
    nodes: [chip('c'), output('y', 'Y')],
    wires: [wire(['c', 3], ['y', 0])],
  };
  expect(validateCircuit(c)).toEqual([]);
  expect(evaluateCircuit(c, {}).outputs).toEqual({ Y: 0 });
});

it('evaluates two-input gates', () => {
  const circuit = (kind: GateKind): Circuit => ({
    nodes: [input('a', 'A'), input('b', 'B'), gate('g', kind), output('y', 'Y')],
    wires: [wire(['a', 0], ['g', 0]), wire(['b', 0], ['g', 1]), wire(['g', 0], ['y', 0])],
  });
  const run = (kind: GateKind, a: Bit, b: Bit) => evaluateCircuit(circuit(kind), { A: a, B: b }).outputs.Y;
  expect(run('AND', 1, 1)).toBe(1);
  expect(run('AND', 1, 0)).toBe(0);
  expect(run('OR', 0, 1)).toBe(1);
  expect(run('XOR', 1, 1)).toBe(0);
  expect(run('NAND', 1, 1)).toBe(0);
  expect(run('NOR', 0, 0)).toBe(1);
});

it('evaluates a duplicate driver without throwing, using the first wire', () => {
  const c: Circuit = {
    nodes: [input('a', 'A'), input('b', 'B'), gate('n', 'NOT'), output('y', 'Y')],
    wires: [
      wire(['a', 0], ['n', 0]), // first wire: A = 0
      wire(['b', 0], ['n', 0]), // duplicate driver: B = 1
      wire(['n', 0], ['y', 0]),
    ],
  };
  expect(() => evaluateCircuit(c, { A: 0, B: 1 })).not.toThrow();
  // The first wire wins, so NOT reads 0 and drives 1 (the second wire would drive 0).
  expect(evaluateCircuit(c, { A: 0, B: 1 }).outputs).toEqual({ Y: 1 });
});

it('evaluates a wire referencing an unknown node without throwing', () => {
  const c: Circuit = {
    nodes: [gate('n', 'NOT'), output('y', 'Y')],
    wires: [wire(['ghost', 0], ['n', 0]), wire(['n', 0], ['y', 0])],
  };
  expect(() => evaluateCircuit(c, {})).not.toThrow();
  const r = evaluateCircuit(c, {});
  expect(r.outputs).toEqual({ Y: 1 });
  expect(r.error).toBeNull();
});
