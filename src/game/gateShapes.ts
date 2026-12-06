import type { GateKind } from '../engine/types'
import { GATE_W } from './board'

/**
 * The drawn symbols for the gates.
 *
 * A gate is sized by the board (`GATE_W` × the gate's height), and its pins are
 * fixed by `pinPoint`. The shape has to live inside that same box and reach the
 * same output point, which is why this is geometry rather than a component:
 * the pins, the wiring snap and the shape can never drift apart.
 *
 * Shapes are the ANSI/IEC-style ones a player meets in a textbook: a D for
 * AND, a shield for OR, a triangle for NOT, and a bubble for the inverting
 * outputs. XOR keeps a second arc at its input edge.
 */

/** Radius of the inversion bubble, and where it sits on the output side. */
export const BUBBLE_R = 5
/**
 * The bubble is tangent to the output pin dot, which is drawn on the gate's
 * right edge: no overlap, no gap.
 */
const BUBBLE_CX = GATE_W - 2 * BUBBLE_R

export type GateDrawing = {
  /** Closed outline, in the gate's own `0..GATE_W` × `0..h` box. */
  body: string
  /** The bubble drawn over the body's output tip, for inverting gates. */
  bubble: { cx: number; cy: number; r: number } | null
  /** XOR's second arc at the input edge. Stroke only, no fill. */
  extra: string | null
  /**
   * Short input stubs from the pin to a curved body edge. A shield's concave
   * input edge sits behind its pins; the stubs keep the dots attached.
   */
  leads: string | null
}

function inverted(kind: GateKind): boolean {
  return kind === 'NOT' || kind === 'NAND' || kind === 'NOR'
}

/**
 * The symbol for one gate at height `h`.
 *
 * `h` is 48 for a single-input gate and 64 for a two-input one, but the shape
 * only needs the middle and the edges, so any positive height works.
 */
export function gateDrawing(kind: GateKind, h: number): GateDrawing {
  const mid = h / 2
  const bubble = inverted(kind) ? { cx: BUBBLE_CX, cy: mid, r: BUBBLE_R } : null
  /* An inverting gate's body stops where its bubble starts. */
  const reach = bubble ? BUBBLE_CX - BUBBLE_R : GATE_W

  if (kind === 'NOT') {
    return { body: `M 0 0 L ${reach} ${mid} L 0 ${h} Z`, bubble, extra: null, leads: null }
  }

  if (kind === 'AND' || kind === 'NAND') {
    const flat = reach - mid
    return {
      body: `M 0 0 H ${flat} A ${mid} ${mid} 0 0 1 ${flat} ${h} H 0 Z`,
      bubble,
      extra: null,
      leads: null,
    }
  }

  /*
   * OR family: a concave input edge, two curves meeting at the output point.
   * XOR sits 8 units further right so its second arc has room in front of it.
   */
  const left = kind === 'XOR' ? 8 : 0
  const span = reach - left
  const control = left + 0.16 * span
  const body = [
    `M ${left} 0`,
    `Q ${control} ${mid} ${left} ${h}`,
    `Q ${left + 0.55 * span} ${h} ${reach} ${mid}`,
    `Q ${left + 0.55 * span} 0 ${left} 0`,
    'Z',
  ].join(' ')
  /*
   * The input edge is a quadratic whose y runs linearly from 0 to h, so the
   * edge's x at a pin is exactly `left + 2t(1-t)(control-left)`.
   */
  const edgeAt = (y: number) => {
    const t = y / h
    return left + 2 * (1 - t) * t * (control - left)
  }
  const leads = [h / 3, (2 * h) / 3]
    .map(y => `M 0 ${y} L ${edgeAt(y)} ${y}`)
    .join(' ')
  const extra = kind === 'XOR' ? `M 0 0 Q 14 ${mid} 0 ${h}` : null

  return { body, bubble, extra, leads }
}
