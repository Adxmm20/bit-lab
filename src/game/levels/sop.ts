import type { Circuit, CircuitNode, Pin, Spec, Wire } from '../../engine/types';

/**
 * Nominal layout. The generated circuit is an authoring oracle that gets
 * evaluated, never drawn, so these only keep the node list readable.
 */
const INPUT_X = 48;
const INPUT_STEP_Y = 80;
const GATE_X = 280;
const GATE_STEP_X = 112;
const ROW_Y = 40;
const ROW_STEP_Y = 72;
const OUTPUT_GAP = 120;

/**
 * Build a sum-of-products circuit for a spec.
 *
 * One AND term is built for every truth-table row where an output is 1,
 * inverting the inputs that are 0; each output then ORs its terms together in
 * a left-deep tree. NOT gates and row terms are shared across outputs — an
 * inverter or an identical minterm is the same signal no matter which bar
 * needs it, and duplicating it would only bloat the reference.
 *
 * This is an **authoring helper only**. It produces the verified reference
 * circuit a level is checked against; it is never a player's starting board,
 * and it is never used to judge a player's answer (`evaluateSpec` does that).
 *
 * A spec needs at least one input: with no inputs there is no node that can
 * drive a constant 1.
 */
export function buildSop(spec: Spec): Circuit {
  if (spec.inputs.length === 0) {
    throw new Error('buildSop needs at least one input.');
  }

  const nodes: CircuitNode[] = [];
  const wires: Wire[] = [];
  const inputSource = new Map<string, Pin>();
  const inputY = new Map<string, number>();

  spec.inputs.forEach((label, index) => {
    const id = `in:${label}`;
    const y = ROW_Y + index * INPUT_STEP_Y;
    inputY.set(label, y);
    inputSource.set(label, { node: id, pin: 0 });
    nodes.push({ id, kind: 'input', label, x: INPUT_X, y });
  });

  /* Invert each input at most once, however many terms need it. */
  const inverted = new Map<string, Pin>();
  function notOf(label: string): Pin {
    const existing = inverted.get(label);
    if (existing) return existing;

    const id = `not:${label}`;
    nodes.push({
      id,
      kind: 'gate',
      gate: 'NOT',
      x: GATE_X - GATE_STEP_X,
      y: inputY.get(label)!,
    });
    wires.push({ from: inputSource.get(label)!, to: { node: id, pin: 0 } });

    const pin: Pin = { node: id, pin: 0 };
    inverted.set(label, pin);
    return pin;
  }

  /* Build each row's minterm once; every output that needs it reuses it. */
  const termSource = new Map<number, Pin>();
  function termOf(rowIndex: number): Pin {
    const existing = termSource.get(rowIndex);
    if (existing) return existing;

    const row = spec.rows[rowIndex];
    const literals = spec.inputs.map((label, inputIndex) =>
      row.in[inputIndex] === 1 ? inputSource.get(label)! : notOf(label),
    );

    let source = literals[0];
    for (let i = 1; i < literals.length; i++) {
      const id = `t${rowIndex}_${i - 1}`;
      nodes.push({
        id,
        kind: 'gate',
        gate: 'AND',
        x: GATE_X + (i - 1) * GATE_STEP_X,
        y: ROW_Y + rowIndex * ROW_STEP_Y,
      });
      wires.push({ from: source, to: { node: id, pin: 0 } });
      wires.push({ from: literals[i], to: { node: id, pin: 1 } });
      source = { node: id, pin: 0 };
    }

    termSource.set(rowIndex, source);
    return source;
  }

  const orBaseX = GATE_X + Math.max(1, spec.inputs.length - 1) * GATE_STEP_X;

  spec.outputs.forEach((label, outputIndex) => {
    const terms: { source: Pin; rowIndex: number }[] = [];
    spec.rows.forEach((row, rowIndex) => {
      if (row.out[outputIndex] === 1) {
        terms.push({ source: termOf(rowIndex), rowIndex });
      }
    });

    let source = terms[0]?.source;
    for (let j = 1; j < terms.length; j++) {
      const id = `or${outputIndex}_${j}`;
      nodes.push({
        id,
        kind: 'gate',
        gate: 'OR',
        x: orBaseX + (j - 1) * GATE_STEP_X,
        y: ROW_Y + terms[j].rowIndex * ROW_STEP_Y,
      });
      wires.push({ from: source!, to: { node: id, pin: 0 } });
      wires.push({ from: terms[j].source, to: { node: id, pin: 1 } });
      source = { node: id, pin: 0 };
    }

    const outputId = `out:${label}`;
    const outputX =
      orBaseX + Math.max(0, terms.length - 2) * GATE_STEP_X + OUTPUT_GAP;
    nodes.push({
      id: outputId,
      kind: 'output',
      label,
      x: outputX,
      y: ROW_Y + outputIndex * ROW_STEP_Y,
    });
    /* An output with no terms is left unwired: an open input reads 0. */
    if (source) wires.push({ from: source, to: { node: outputId, pin: 0 } });
  });

  return { nodes, wires };
}
