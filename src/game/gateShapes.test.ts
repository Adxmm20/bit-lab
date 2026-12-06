import { describe, expect, it } from 'vitest'
import { BUBBLE_R, gateDrawing } from './gateShapes'
import { GATE_H_DOUBLE, GATE_H_SINGLE, GATE_W } from './board'
import type { GateKind } from '../engine/types'

/**
 * The gate symbol is drawn, but its outline still has to agree with the pins
 * and the board: inside the body box, reaching the output pin, and never
 * putting a bubble where a pin already is.
 */

const KINDS: GateKind[] = ['NOT', 'AND', 'OR', 'XOR', 'NAND', 'NOR']

function numbers(path: string): number[] {
  return (path.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number)
}

describe('gateDrawing', () => {
  it('draws every gate kind at every height', () => {
    for (const kind of KINDS) {
      for (const h of [GATE_H_SINGLE, GATE_H_DOUBLE]) {
        const drawing = gateDrawing(kind, h)

        expect(drawing.body).toMatch(/^M /)
        expect(drawing.body).toMatch(/Z$/)
        expect(numbers(drawing.body).every(Number.isFinite)).toBe(true)
      }
    }
  })

  it('keeps every outline inside the gate box', () => {
    for (const kind of KINDS) {
      for (const h of [GATE_H_SINGLE, GATE_H_DOUBLE]) {
        /* Arc radii are numbers too, but they are also bounded by the box. */
        for (const n of numbers(gateDrawing(kind, h).body)) {
          expect(n).toBeGreaterThanOrEqual(0)
          expect(n).toBeLessThanOrEqual(Math.max(GATE_W, h))
        }
      }
    }
  })

  it('draws a D for AND and a pointed shield for OR', () => {
    expect(gateDrawing('AND', GATE_H_DOUBLE).body).toContain('A')
    expect(gateDrawing('OR', GATE_H_DOUBLE).body).not.toContain('A')
    expect(gateDrawing('OR', GATE_H_DOUBLE).body).toContain('Q')
  })

  it('draws a triangle for NOT', () => {
    const { body, bubble } = gateDrawing('NOT', GATE_H_SINGLE)

    expect(body).toBe('M 0 0 L 85 24 L 0 48 Z')
    expect(bubble).toEqual({ cx: 90, cy: 24, r: BUBBLE_R })
  })

  it('tucks the bubble against the output pin without overlapping it', () => {
    for (const kind of ['NOT', 'NAND', 'NOR'] as GateKind[]) {
      const bubble = gateDrawing(kind, GATE_H_DOUBLE).bubble!
      /* The pin dot sits at GATE_W with radius 5, so the bubble ends there. */
      expect(bubble.cx + bubble.r).toBe(GATE_W - BUBBLE_R)
    }
  })

  it('stubs the input pins onto the curved edge of the OR family', () => {
    for (const kind of ['OR', 'XOR', 'NOR'] as GateKind[]) {
      const drawing = gateDrawing(kind, GATE_H_DOUBLE)
      expect(drawing.leads).not.toBeNull()
      /* Each stub starts at the pin on x=0 and ends inside the body box. */
      for (const [x1, y1, x2, y2] of (
        drawing.leads!.match(/M ([\d.]+) ([\d.]+) L ([\d.]+) ([\d.]+)/g) ?? []
      ).map(s => s.match(/[\d.]+/g)!.map(Number))) {
        expect(x1).toBe(0)
        expect(y1).toBe(y2)
        expect(x2).toBeGreaterThan(0)
        expect(x2).toBeLessThan(GATE_W)
      }
    }
    for (const kind of ['NOT', 'AND', 'NAND'] as GateKind[]) {
      expect(gateDrawing(kind, GATE_H_DOUBLE).leads).toBeNull()
    }
  })

  it('puts a bubble only on the inverting gates', () => {
    for (const kind of KINDS) {
      const { bubble } = gateDrawing(kind, GATE_H_DOUBLE)
      expect(bubble === null).toBe(!['NOT', 'NAND', 'NOR'].includes(kind))
    }
  })

  it('keeps the bubble inside the body box and clear of the output pin', () => {
    for (const kind of ['NOT', 'NAND', 'NOR'] as GateKind[]) {
      const bubble = gateDrawing(kind, GATE_H_DOUBLE).bubble!
      expect(bubble.cx - bubble.r).toBeGreaterThanOrEqual(0)
      expect(bubble.cx + bubble.r).toBeLessThanOrEqual(GATE_W)
      /* The bubble stays right of the body's own box. */
      expect(bubble.cx - bubble.r).toBeGreaterThan(GATE_W / 2)
    }
  })

  it('gives XOR a second arc that OR does not have', () => {
    expect(gateDrawing('XOR', GATE_H_DOUBLE).extra).not.toBeNull()
    expect(gateDrawing('OR', GATE_H_DOUBLE).extra).toBeNull()
  })

  it('grows the symbol with the gate height', () => {
    for (const kind of KINDS) {
      expect(gateDrawing(kind, GATE_H_DOUBLE).body).not.toBe(
        gateDrawing(kind, GATE_H_SINGLE).body,
      )
    }
  })
})
