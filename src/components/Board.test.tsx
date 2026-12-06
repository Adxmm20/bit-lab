import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Board } from './Board'
import { Palette } from './Palette'
import type { BoardState } from '../game/board'
import { l2 } from '../game/levels/02-inverter'
import { l3 } from '../game/levels/03-only-when-both'
import { l8 } from '../game/levels/08-four-bit-adder'
import { l9 } from '../game/levels/09-show-the-answer'
import type { Level } from '../game/levels/types'
import { SEGMENT_IDS } from './SevenSegment'
import type { SegmentId } from './SevenSegment'
import type { Bit } from '../engine/types'

const emptyBoard: BoardState = {
  circuit: { nodes: [], wires: [] },
  pendingWire: null,
  selected: null,
  history: [],
}

describe('Board', () => {
  it('renders one labelled switch per spec input and a bulb per output', () => {
    render(
      <Board
        state={emptyBoard}
        dispatch={vi.fn()}
        level={l2}
        highlight={new Set()}
      />,
    )
    expect(screen.getByLabelText('switch A')).toBeInTheDocument()
    expect(screen.getByLabelText('bulb Y')).toBeInTheDocument()
  })

  it('does not light a bulb just because the board is pulsing', () => {
    render(
      <Board
        state={emptyBoard}
        dispatch={vi.fn()}
        level={l2}
        highlight={new Set()}
        values={{ A: 0, Y: 0 }}
        pulse
      />,
    )
    expect(screen.getByTestId('bulb-out:Y')).toHaveAttribute('data-lit', 'false')
  })

  it('renders a chip with its declared pins even without a chip map', () => {
    const state: BoardState = {
      circuit: {
        nodes: [{ id: 'c1', kind: 'chip', levelId: 'full-adder', x: 240, y: 24 }],
        wires: [],
      },
      pendingWire: null,
      selected: null,
      history: [],
    }

    render(<Board state={state} dispatch={vi.fn()} level={l8} highlight={new Set()} />)

    expect(screen.getByLabelText('chip Full Adder')).toBeInTheDocument()
    expect(screen.getByLabelText('input pin C12')).toBeInTheDocument()
    expect(screen.getByLabelText('output pin C13')).toBeInTheDocument()
  })

  it('dims everything outside the spotlight', () => {
    const state: BoardState = {
      circuit: {
        nodes: [
          { id: 'g1', kind: 'gate', gate: 'AND', x: 240, y: 120 },
          { id: 'g2', kind: 'gate', gate: 'NOT', x: 240, y: 240 },
        ],
        wires: [],
      },
      pendingWire: null,
      selected: null,
      history: [],
    }

    render(
      <Board
        state={state}
        dispatch={vi.fn()}
        level={l3}
        highlight={new Set(['in:A', 'g1', 'out:Y'])}
      />,
    )

    expect(screen.getByRole('button', { name: 'switch A' })).toHaveAttribute('data-dimmed', 'false')
    expect(screen.getByRole('button', { name: 'switch B' })).toHaveAttribute('data-dimmed', 'true')
    expect(screen.getByLabelText('gate AND')).toHaveAttribute('data-dimmed', 'false')
    expect(screen.getByLabelText('gate NOT')).toHaveAttribute('data-dimmed', 'true')
    expect(screen.getByTestId('bulb-out:Y')).toHaveAttribute('data-dimmed', 'false')
  })
})

describe('Seven-segment display', () => {
  const allOff: Record<SegmentId, Bit> = { a: 0, b: 0, c: 0, d: 0, e: 0, f: 0, g: 0 }

  function litBars(): SegmentId[] {
    return SEGMENT_IDS.filter(
      id => screen.getByTestId(`segment-${id}`).getAttribute('data-lit') === 'true',
    )
  }

  it('draws the display on a level that declares one', () => {
    render(<Board state={emptyBoard} dispatch={vi.fn()} level={l9} highlight={new Set()} />)
    expect(screen.getByTestId('seven-segment')).toBeInTheDocument()
  })

  it('draws no display on a level that does not declare one', () => {
    render(<Board state={emptyBoard} dispatch={vi.fn()} level={l2} highlight={new Set()} />)
    expect(screen.queryByTestId('seven-segment')).not.toBeInTheDocument()
  })

  it('shows the live output values, and changes when they do', () => {
    const { rerender } = render(
      <Board
        state={emptyBoard}
        dispatch={vi.fn()}
        level={l9}
        highlight={new Set()}
        values={{ ...allOff, b: 1, c: 1 }}
      />,
    )
    expect(litBars()).toEqual(['b', 'c'])

    // The same board, one row later: the display is a read-out, not a latch.
    rerender(
      <Board
        state={emptyBoard}
        dispatch={vi.fn()}
        level={l9}
        highlight={new Set()}
        values={{ ...allOff, a: 1, b: 1, c: 1 }}
      />,
    )
    expect(litBars()).toEqual(['a', 'b', 'c'])
  })

  it('treats an output with no value yet as off', () => {
    render(<Board state={emptyBoard} dispatch={vi.fn()} level={l9} highlight={new Set()} />)
    expect(litBars()).toEqual([])
  })

  it('sits to the right of the output bulbs', () => {
    render(<Board state={emptyBoard} dispatch={vi.fn()} level={l9} highlight={new Set()} />)

    const bulb = screen.getByTestId('bulb-shape-out:a')
    const bulbRight = Number(bulb.getAttribute('cx')) + Number(bulb.getAttribute('r'))
    const displayX = Number(
      /translate\(\s*(-?[\d.]+)/.exec(
        screen.getByTestId('seven-segment').getAttribute('transform') ?? '',
      )?.[1],
    )

    expect(displayX).toBeGreaterThan(bulbRight)
  })
})

describe('board edges', () => {
  it('gives the output bulb the same air the switch column has', () => {
    render(<Board state={emptyBoard} dispatch={vi.fn()} level={l2} highlight={new Set()} />)

    const svg = screen.getByRole('group', { name: 'circuit board' })
    const [x, , w] = (svg.getAttribute('viewBox') ?? '').split(' ').map(Number)
    const bulb = screen.getByTestId('bulb-shape-out:Y')
    const bulbRight = Number(bulb.getAttribute('cx')) + Number(bulb.getAttribute('r'))
    const switchLeft = Number(screen.getByTestId('switch-shape-in:A').getAttribute('x'))

    /* The bulb is not cut by the border, and the frame is symmetric. */
    expect(bulbRight).toBeLessThan(x + w)
    expect(x + w - bulbRight).toBeCloseTo(switchLeft - x, 6)
  })
})

describe('I/O labels', () => {
  it('keeps the switch value inside the switch and its label above it', () => {
    render(
      <Board
        state={emptyBoard}
        dispatch={vi.fn()}
        level={l2}
        highlight={new Set()}
        values={{ A: 0, Y: 0 }}
      />,
    )

    const shape = screen.getByTestId('switch-shape-in:A')
    const value = screen.getByTestId('switch-value-in:A')
    const label = screen.getByTestId('switch-label-in:A')

    expect(value).toHaveClass('io-value')
    expect(label).toHaveClass('io-label')
    expect(value).not.toBe(label)

    // The name is outside the body: its baseline sits above the top edge.
    expect(Number(label.getAttribute('y'))).toBeLessThan(Number(shape.getAttribute('y')))

    // The bit is inside the body, horizontally.
    const left = Number(shape.getAttribute('x'))
    const right = left + Number(shape.getAttribute('width'))
    const valueX = Number(value.getAttribute('x'))
    expect(valueX).toBeGreaterThan(left)
    expect(valueX).toBeLessThan(right)
  })

  it('puts the bulb label below the bulb circle', () => {
    render(
      <Board
        state={emptyBoard}
        dispatch={vi.fn()}
        level={l2}
        highlight={new Set()}
        values={{ A: 0, Y: 0 }}
      />,
    )

    const bulb = screen.getByTestId('bulb-shape-out:Y')
    const label = screen.getByTestId('bulb-label-out:Y')
    const bottom = Number(bulb.getAttribute('cy')) + Number(bulb.getAttribute('r'))

    expect(label).toHaveClass('io-label')
    expect(Number(label.getAttribute('y'))).toBeGreaterThan(bottom)
  })

  it('moves dense switch labels beside the body instead of stacking them', () => {
    // A deliberately crowded column: eight inputs on a short board.
    const dense: Level = {
      ...l2,
      board: { w: 720, h: 320 },
      spec: {
        ...l2.spec,
        inputs: ['A0', 'A1', 'A2', 'A3', 'B0', 'B1', 'B2', 'B3'],
        rows: [],
      },
    }
    render(<Board state={emptyBoard} dispatch={vi.fn()} level={dense} highlight={new Set()} />)

    const shape = screen.getByTestId('switch-shape-in:A0')
    const label = screen.getByTestId('switch-label-in:A0')

    expect(label.getAttribute('text-anchor')).toBe('end')
    expect(Number(label.getAttribute('x'))).toBeLessThan(Number(shape.getAttribute('x')))
  })
})

describe('Palette', () => {
  it('offers only the gates the level allows', () => {
    render(<Palette gates={['NOT']} onPlace={vi.fn()} />)
    expect(screen.getByRole('button', { name: 'NOT' })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'AND' })).not.toBeInTheDocument()
  })

  it('places a gate when a palette item is tapped', async () => {
    const onPlace = vi.fn()
    const user = userEvent.setup()
    render(<Palette gates={['NOT']} onPlace={onPlace} />)
    await user.click(screen.getByRole('button', { name: 'NOT' }))
    expect(onPlace).toHaveBeenCalledWith('NOT')
  })
})