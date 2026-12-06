import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Board, specNodes } from './Board'
import type { BoardState } from '../game/board'
import { l3 } from '../game/levels/03-only-when-both'

/* A level with one AND gate called `g`, so pin labels read G0/G. */
const gate = { id: 'g', kind: 'gate' as const, gate: 'AND' as const, x: 216, y: 140 }

const empty: BoardState = {
  circuit: { nodes: [], wires: [] },
  pendingWire: null,
  selected: null,
  history: [],
}

const withGate: BoardState = {
  circuit: { nodes: [gate], wires: [] },
  pendingWire: null,
  selected: null,
  history: [],
}

const pending: BoardState = {
  ...withGate,
  pendingWire: { node: 'in:A', pin: 0 },
}

describe('Board interaction', () => {
  it('begins a wire when an output pin is clicked', async () => {
    const dispatch = vi.fn()
    const user = userEvent.setup()
    render(<Board state={empty} dispatch={dispatch} level={l3} highlight={new Set()} />)

    await user.click(screen.getByLabelText('output pin A'))

    expect(dispatch).toHaveBeenCalledWith({
      type: 'BEGIN_WIRE',
      pin: { node: 'in:A', pin: 0 },
    })
  })

  it('completes a wire when a second pin is clicked', async () => {
    const dispatch = vi.fn()
    const user = userEvent.setup()
    render(<Board state={pending} dispatch={dispatch} level={l3} highlight={new Set()} />)

    await user.click(screen.getByLabelText('input pin G0'))

    expect(dispatch).toHaveBeenCalledWith({
      type: 'COMPLETE_WIRE',
      pin: { node: 'g', pin: 0 },
    })
  })

  it('cancels the pending wire when the same pin is clicked twice', async () => {
    const dispatch = vi.fn()
    const user = userEvent.setup()
    render(<Board state={pending} dispatch={dispatch} level={l3} highlight={new Set()} />)

    await user.click(screen.getByLabelText('output pin A'))

    expect(dispatch).toHaveBeenCalledWith({ type: 'CANCEL_WIRE' })
  })

  it('selects a node when its body is clicked', async () => {
    const dispatch = vi.fn()
    const user = userEvent.setup()
    render(<Board state={withGate} dispatch={dispatch} level={l3} highlight={new Set()} />)

    await user.click(screen.getByLabelText('gate AND'))

    expect(dispatch).toHaveBeenCalledWith({
      type: 'MOVE_NODE',
      id: 'g',
      x: expect.any(Number),
      y: expect.any(Number),
    })
  })

  it('still dispatches the rejected wire and reports why', async () => {
    const dispatch = vi.fn()
    const onWireRejected = vi.fn()
    const user = userEvent.setup()
    const taken: BoardState = {
      circuit: {
        nodes: [...specNodes(l3), gate],
        wires: [{ from: { node: 'in:A', pin: 0 }, to: { node: 'g', pin: 0 } }],
      },
      pendingWire: { node: 'in:B', pin: 0 },
      selected: null,
      history: [],
    }

    render(
      <Board
        state={taken}
        dispatch={dispatch}
        level={l3}
        highlight={new Set()}
        onWireRejected={onWireRejected}
      />,
    )

    await user.click(screen.getByLabelText('input pin G0'))

    expect(dispatch).toHaveBeenCalledWith({
      type: 'COMPLETE_WIRE',
      pin: { node: 'g', pin: 0 },
    })
    expect(onWireRejected).toHaveBeenCalledWith(expect.stringMatching(/already has a wire/i))
  })
})

/* ------------------------------------------------------------------ */
/* Task 10 / A3b — the four interaction defects found in review.      */
/* ------------------------------------------------------------------ */

describe('Board keyboard and hit-target defects', () => {
  it('lets a keyboard player start a wire by focusing a pin and pressing Enter', async () => {
    const dispatch = vi.fn()
    const user = userEvent.setup()
    render(<Board state={empty} dispatch={dispatch} level={l3} highlight={new Set()} />)

    screen.getByLabelText('output pin A').focus()
    await user.keyboard('{Enter}')

    expect(dispatch).toHaveBeenCalledWith({
      type: 'BEGIN_WIRE',
      pin: { node: 'in:A', pin: 0 },
    })
  })

  it('treats Space on a focused pin the same as Enter', async () => {
    const dispatch = vi.fn()
    const user = userEvent.setup()
    render(<Board state={empty} dispatch={dispatch} level={l3} highlight={new Set()} />)

    screen.getByLabelText('output pin A').focus()
    await user.keyboard(' ')

    expect(dispatch).toHaveBeenCalledWith({
      type: 'BEGIN_WIRE',
      pin: { node: 'in:A', pin: 0 },
    })
  })

  it('starts a wire from the visible pin dot instead of flipping the switch', async () => {
    const dispatch = vi.fn()
    const onToggleInput = vi.fn()
    const user = userEvent.setup()
    render(
      <Board
        state={empty}
        dispatch={dispatch}
        level={l3}
        highlight={new Set()}
        onToggleInput={onToggleInput}
      />,
    )

    await user.click(screen.getByTestId('pin-dot-in:A-out-0'))

    expect(dispatch).toHaveBeenCalledWith({
      type: 'BEGIN_WIRE',
      pin: { node: 'in:A', pin: 0 },
    })
    expect(onToggleInput).not.toHaveBeenCalled()
  })

  it('cancels a pending wire with Esc while the board has focus', async () => {
    const dispatch = vi.fn()
    const user = userEvent.setup()
    render(<Board state={pending} dispatch={dispatch} level={l3} highlight={new Set()} />)

    screen.getByLabelText('output pin A').focus()
    await user.keyboard('{Escape}')

    expect(dispatch).toHaveBeenCalledWith({ type: 'CANCEL_WIRE' })
  })

  it('deletes the selected node with Delete', async () => {
    const dispatch = vi.fn()
    const user = userEvent.setup()
    render(<Board state={withGate} dispatch={dispatch} level={l3} highlight={new Set()} />)

    const body = screen.getByLabelText('gate AND')
    await user.click(body)
    body.focus()
    await user.keyboard('{Delete}')

    expect(dispatch).toHaveBeenCalledWith({ type: 'DELETE_NODE', id: 'g' })
  })
})
