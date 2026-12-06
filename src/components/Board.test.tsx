import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Board } from './Board'
import { Palette } from './Palette'
import type { BoardState } from '../game/board'
import { l2 } from '../game/levels/02-inverter'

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