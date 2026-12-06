import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Board } from './Board'
import { Palette } from './Palette'
import type { BoardState } from '../game/board'
import { l2 } from '../game/levels/02-inverter'
import { l3 } from '../game/levels/03-only-when-both'
import { l8 } from '../game/levels/08-four-bit-adder'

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
    expect(screen.getByLabelText('output pin C11')).toBeInTheDocument()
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