import { describe, expect, it } from 'vitest'
import { render, screen, within } from '@testing-library/react'
import { SEGMENT_IDS, SevenSegment } from './SevenSegment'
import type { SegmentId } from './SevenSegment'
import { getLevel } from '../game/levels'
import type { Bit } from '../engine/types'

const OFF = { a: 0, b: 0, c: 0, d: 0, e: 0, f: 0, g: 0 } as const

/** The bars currently drawn as lit, in a–g order. */
function litBars(): SegmentId[] {
  return SEGMENT_IDS.filter(id => screen.getByTestId(`segment-${id}`).getAttribute('data-lit') === 'true')
}

describe('SevenSegment', () => {
  it('lights the segments a digit needs and no others', () => {
    render(<SevenSegment segments={{ a: 1, b: 1, c: 1, d: 1, e: 1, f: 1, g: 0 }} />)
    for (const s of ['a', 'b', 'c', 'd', 'e', 'f'] as const) {
      expect(screen.getByTestId(`segment-${s}`)).toHaveAttribute('data-lit', 'true')
    }
    expect(screen.getByTestId('segment-g')).toHaveAttribute('data-lit', 'false')
  })

  it('renders every segment even when all are off', () => {
    render(<SevenSegment segments={OFF} />)
    expect(screen.getAllByTestId(/^segment-/)).toHaveLength(7)
  })

  it('is a read-only image: no focus stop, no buttons, no pointer handlers', () => {
    render(<SevenSegment segments={{ ...OFF, a: 1 }} />)

    const display = screen.getByTestId('seven-segment')
    expect(display).toHaveAttribute('role', 'img')
    expect(display).not.toHaveAttribute('tabindex')
    expect(within(display).queryAllByRole('button')).toHaveLength(0)
  })

  it('describes which bars are lit for a screen reader', () => {
    render(<SevenSegment segments={{ ...OFF, b: 1, c: 1 }} />)
    expect(screen.getByRole('img', { name: /bars b, c lit/i })).toBeInTheDocument()
  })

  /*
   * The shapes are verified against level 9's own data, not against a digit
   * table copied into the component: whatever a row asks for is what lights.
   */
  it('matches every row of level 9’s spec', () => {
    const level = getLevel('show-the-answer')!
    expect(level.display).toBe('seven-segment')

    for (const row of level.spec.rows) {
      const segments = Object.fromEntries(
        level.spec.outputs.map((label, i) => [label, row.out[i]]),
      ) as Record<SegmentId, Bit>

      const { unmount } = render(<SevenSegment segments={segments} />)
      const expected = SEGMENT_IDS.filter((_, i) => row.out[i] === 1)
      expect(litBars()).toEqual(expected)
      unmount()
    }
  })
})
