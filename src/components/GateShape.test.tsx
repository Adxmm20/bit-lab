import { describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import { GateShape } from './GateShape'
import { GATE_H_DOUBLE, GATE_H_SINGLE, GATE_W } from '../game/board'
import type { GateKind } from '../engine/types'

/**
 * The board draws a gate as its symbol, not as a labelled box. The labelled
 * body element has to survive all of this: dragging, clicking, keyboard
 * selection and the tests all reach the gate through it.
 */

function draw(kind: GateKind) {
  return render(
    <svg>
      <GateShape
        node={{ id: 'g1', kind: 'gate', gate: kind, x: 100, y: 50 }}
        onPinClick={() => {}}
      />
    </svg>,
  )
}

describe('GateShape', () => {
  it('draws the AND and OR symbols, not a rectangle', () => {
    const { unmount } = draw('AND')
    const and = screen.getByTestId('gate-shape-g1')
    expect(and.getAttribute('d')).toContain('A')
    unmount()

    draw('OR')
    const or = screen.getByTestId('gate-shape-g1')
    expect(or.getAttribute('d')).not.toContain('A')
    expect(or.getAttribute('d')).toContain('Q')
  })

  it('draws NOT as a triangle with a bubble', () => {
    draw('NOT')

    const body = screen.getByTestId('gate-shape-g1')
    expect(body.getAttribute('d')).toContain('L')
    expect(screen.getByTestId('gate-bubble-g1')).toBeInTheDocument()
  })

  it('draws XOR with its extra input arc', () => {
    draw('XOR')

    expect(screen.getByTestId('gate-extra-g1')).toBeInTheDocument()
    expect(screen.getByTestId('gate-shape-g1').getAttribute('d')).toContain('Q')
  })

  it('puts the bubble on NAND and NOR only', () => {
    for (const kind of ['AND', 'OR', 'XOR'] as GateKind[]) {
      const { unmount } = draw(kind)
      expect(screen.queryByTestId('gate-bubble-g1')).not.toBeInTheDocument()
      unmount()
    }
    for (const kind of ['NOT', 'NAND', 'NOR'] as GateKind[]) {
      const { unmount } = draw(kind)
      expect(screen.getByTestId('gate-bubble-g1')).toBeInTheDocument()
      unmount()
    }
  })

  it('keeps the labelled body box for dragging, clicking and keyboard', () => {
    draw('AND')

    const body = screen.getByLabelText('gate AND')
    expect(body.tagName.toLowerCase()).toBe('rect')
    expect(body).toHaveAttribute('role', 'button')
    expect(body).toHaveAttribute('tabindex', '0')
    expect(body).toHaveAttribute('x', '100')
    expect(body).toHaveAttribute('y', '50')
    expect(body).toHaveAttribute('width', String(GATE_W))
    expect(body).toHaveAttribute('height', String(GATE_H_DOUBLE))
  })

  it('sizes the symbol by the gate, not by the label', () => {
    const { unmount } = draw('NOT')
    expect(screen.getByLabelText('gate NOT')).toHaveAttribute('height', String(GATE_H_SINGLE))
    unmount()

    draw('AND')
    expect(screen.getByLabelText('gate AND')).toHaveAttribute('height', String(GATE_H_DOUBLE))
  })

  it('shows the symbol instead of the gate word', () => {
    draw('AND')

    expect(screen.queryByText('AND')).not.toBeInTheDocument()
    /* The name is still spoken. */
    expect(screen.getByLabelText('gate AND')).toBeInTheDocument()
  })
})
