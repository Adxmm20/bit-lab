import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Board, specNodes } from './Board'
import type { BoardState } from '../game/board'
import type { Circuit } from '../engine/types'
import { l3 } from '../game/levels/03-only-when-both'

/**
 * What jsdom can see of direct manipulation: the two halo states are attributes
 * driven by `pendingWire`, so the touch variant and the keyboard path can be
 * checked without a real pointer. The rubber band itself is browser-only.
 */

const gate = { id: 'g1', kind: 'gate' as const, gate: 'AND' as const, x: 216, y: 140 }

const withGate: Circuit = { nodes: [...specNodes(l3), gate], wires: [] }

const idle: BoardState = {
  circuit: withGate,
  pendingWire: null,
  selected: null,
  history: [],
}

const pendingOnA: BoardState = {
  ...idle,
  pendingWire: { node: 'in:A', pin: 0 },
}

describe('Board wiring affordances', () => {
  it('shows a connectable halo on input pins while a wire is pending', () => {
    render(<Board state={pendingOnA} dispatch={vi.fn()} level={l3} highlight={new Set()} />)

    expect(screen.getByLabelText('input pin G10')).toHaveAttribute('data-connectable', 'true')
  })

  it('does not show a halo when no wire is pending', () => {
    render(<Board state={idle} dispatch={vi.fn()} level={l3} highlight={new Set()} />)

    expect(screen.getByLabelText('input pin G10')).toHaveAttribute('data-connectable', 'false')
  })

  it('marks the pending pin as the wire source', () => {
    render(<Board state={pendingOnA} dispatch={vi.fn()} level={l3} highlight={new Set()} />)

    expect(screen.getByLabelText('output pin A')).toHaveAttribute('data-pending', 'true')
    expect(screen.getByLabelText('output pin B')).toHaveAttribute('data-pending', 'false')
  })

  it('does not mark the part’s own first input as the wire source', () => {
    /* A gate's output is pin 0 and so is its first input. */
    const pendingOnGate: BoardState = { ...idle, pendingWire: { node: 'g1', pin: 0 } }
    render(<Board state={pendingOnGate} dispatch={vi.fn()} level={l3} highlight={new Set()} />)

    expect(screen.getByLabelText('output pin G1')).toHaveAttribute('data-pending', 'true')
    expect(screen.getByLabelText('input pin G10')).toHaveAttribute('data-pending', 'false')
    expect(screen.getByLabelText('input pin G11')).toHaveAttribute('data-pending', 'false')
  })

  it('never advertises an input on the part the wire started from', () => {
    const pendingOnGate: BoardState = {
      ...idle,
      pendingWire: { node: 'g1', pin: 0 },
    }
    render(<Board state={pendingOnGate} dispatch={vi.fn()} level={l3} highlight={new Set()} />)

    expect(screen.getByLabelText('input pin G10')).toHaveAttribute('data-connectable', 'false')
    expect(screen.getByLabelText('input pin G11')).toHaveAttribute('data-connectable', 'false')
    /* Another part is still a fair target. */
    expect(screen.getByLabelText('input pin Y')).toHaveAttribute('data-connectable', 'true')
  })

  it('does not advertise an input that already has a driver', () => {
    const driven: BoardState = {
      circuit: {
        ...withGate,
        wires: [{ from: { node: 'in:A', pin: 0 }, to: { node: 'g1', pin: 0 } }],
      },
      pendingWire: { node: 'in:B', pin: 0 },
      selected: null,
      history: [],
    }
    render(<Board state={driven} dispatch={vi.fn()} level={l3} highlight={new Set()} />)

    expect(screen.getByLabelText('input pin G10')).toHaveAttribute('data-connectable', 'false')
    expect(screen.getByLabelText('input pin G11')).toHaveAttribute('data-connectable', 'true')
  })

  it('rejects the part’s own input instead of putting the wire away', async () => {
    const dispatch = vi.fn()
    const onWireRejected = vi.fn()
    const user = userEvent.setup()
    const pendingOnGate: BoardState = { ...idle, pendingWire: { node: 'g1', pin: 0 } }
    render(
      <Board
        state={pendingOnGate}
        dispatch={dispatch}
        level={l3}
        highlight={new Set()}
        onWireRejected={onWireRejected}
      />,
    )

    await user.click(screen.getByLabelText('input pin G10'))

    expect(onWireRejected).toHaveBeenCalledWith(expect.stringMatching(/itself/i))
    expect(dispatch).toHaveBeenCalledWith({ type: 'COMPLETE_WIRE', pin: { node: 'g1', pin: 0 } })
    expect(dispatch).not.toHaveBeenCalledWith({ type: 'CANCEL_WIRE' })
  })

  it('draws no rubber band without a fine pointer', () => {
    render(<Board state={pendingOnA} dispatch={vi.fn()} level={l3} highlight={new Set()} />)

    expect(screen.queryByTestId('wire-preview')).not.toBeInTheDocument()
  })

  it('cancels a pending wire when a part body is clicked', async () => {
    const dispatch = vi.fn()
    const user = userEvent.setup()
    render(<Board state={pendingOnA} dispatch={dispatch} level={l3} highlight={new Set()} />)

    await user.click(screen.getByLabelText('gate AND'))

    expect(dispatch).toHaveBeenCalledWith({ type: 'CANCEL_WIRE' })
    expect(dispatch).not.toHaveBeenCalledWith({ type: 'SELECT_NODE', id: 'g1' })
  })

  it('still selects a part by keyboard while a wire is pending', async () => {
    const dispatch = vi.fn()
    const user = userEvent.setup()
    render(<Board state={pendingOnA} dispatch={dispatch} level={l3} highlight={new Set()} />)

    screen.getByLabelText('gate AND').focus()
    await user.keyboard('{Enter}')

    expect(dispatch).toHaveBeenCalledWith({ type: 'SELECT_NODE', id: 'g1' })
    expect(dispatch).not.toHaveBeenCalledWith({ type: 'CANCEL_WIRE' })
  })
})
