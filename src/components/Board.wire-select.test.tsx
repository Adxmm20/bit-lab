import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { useReducer } from 'react'
import { Board, specNodes } from './Board'
import { boardReducer } from '../game/board'
import type { BoardAction, BoardState } from '../game/board'
import { l3 } from '../game/levels/03-only-when-both'
import type { Level } from '../game/levels/types'

/**
 * Wire selection, the jsdom-visible half: the hit band and its spoken name,
 * the selected styling, the Delete key path and the announcement. The fat hit
 * band's geometry (does a click near, not on, the wire land on it?) is
 * browser-only, like every other pointer-geometry affordance here.
 */

const gate = { id: 'g1', kind: 'gate' as const, gate: 'AND' as const, x: 216, y: 140 }

const wireFromA = { from: { node: 'in:A', pin: 0 }, to: { node: 'g1', pin: 0 } }

const wired: BoardState = {
  circuit: { nodes: [...specNodes(l3), gate], wires: [wireFromA] },
  pendingWire: null,
  selected: null,
  history: [],
}

/** A board wired to a real reducer, so selections actually land. */
function LiveBoard({ initial, level = l3 }: { initial: BoardState; level?: Level }) {
  const [state, dispatch] = useReducer(boardReducer, initial)
  return <Board state={state} dispatch={dispatch} level={level} highlight={new Set()} />
}

describe('Board wire selection', () => {
  it('selects a wire on click, announces it, and marks it selected', async () => {
    const user = userEvent.setup()
    render(<LiveBoard initial={wired} />)

    await user.click(screen.getByLabelText('select wire from output pin A to input pin G10'))

    expect(screen.getByTestId('wire')).toHaveAttribute('data-selected', 'true')
    expect(screen.getByTestId('pin-announcement')).toHaveTextContent(
      'wire from output pin A to input pin G10 selected. Press Delete to remove.',
    )
  })

  it('backs out of the wire in hand when a wire is clicked, instead of selecting', async () => {
    const user = userEvent.setup()
    const dispatch = vi.fn()
    const pending: BoardState = { ...wired, pendingWire: { node: 'in:B', pin: 0 } }
    render(<Board state={pending} dispatch={dispatch} level={l3} highlight={new Set()} />)

    await user.click(screen.getByLabelText(/select wire from/i))

    expect(dispatch).toHaveBeenCalledWith({ type: 'CANCEL_WIRE' })
    expect(dispatch).not.toHaveBeenCalledWith({ type: 'SELECT_WIRE', wire: wireFromA })
  })

  it('deletes the selected wire with the Delete key and says so', async () => {
    const user = userEvent.setup()
    render(<LiveBoard initial={wired} />)

    await user.click(screen.getByLabelText(/select wire from/i))
    await user.keyboard('{Delete}')

    expect(screen.queryAllByTestId('wire')).toHaveLength(0)
    expect(screen.getByTestId('pin-announcement')).toHaveTextContent('Wire removed.')
  })

  it('keeps the delete key for parts when a wire is not selected', async () => {
    const user = userEvent.setup()
    const dispatch = vi.fn()
    const gateSelected: BoardState = { ...wired, selected: 'g1' }
    render(
      <Board state={gateSelected} dispatch={dispatch} level={l3} highlight={new Set()} />,
    )

    const body = screen.getByLabelText('gate AND')
    body.focus()
    await user.keyboard('{Enter}')
    await user.keyboard('{Delete}')

    expect(dispatch).toHaveBeenCalledWith({ type: 'DELETE_NODE', id: 'g1' })
  })

  it('selects a wire with Enter when the hit band is focused', async () => {
    const user = userEvent.setup()
    render(<LiveBoard initial={wired} />)

    screen.getByLabelText(/select wire from/i).focus()
    await user.keyboard('{Enter}')

    expect(screen.getByTestId('wire')).toHaveAttribute('data-selected', 'true')
  })

  it('is satisfied by a wire action round-trip through dispatch types', async () => {
    const user = userEvent.setup()
    const dispatch = vi.fn()
    render(<Board state={wired} dispatch={dispatch} level={l3} highlight={new Set()} />)

    await user.click(screen.getByLabelText(/select wire from/i))
    const action = dispatch.mock.calls[0][0] as BoardAction

    expect(boardReducer(wired, action).selectedWire).toEqual(wireFromA)
  })
})
