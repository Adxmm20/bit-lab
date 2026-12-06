import { useReducer, useState } from 'react'
import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Board, specNodes } from './Board'
import { boardReducer } from '../game/board'
import type { BoardAction, BoardState } from '../game/board'
import type { Level } from '../game/levels/types'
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

/**
 * A Board wired to the real reducer, with its state exposed as JSON so tests
 * can prove what selection and keyboard actions actually did to the circuit.
 */
function LiveBoard({
  initial,
  level = l3,
  onDispatch,
}: {
  initial: BoardState
  level?: Level
  onDispatch?: (action: BoardAction) => void
}) {
  const [state, rawDispatch] = useReducer(boardReducer, initial)

  function dispatch(action: BoardAction) {
    onDispatch?.(action)
    rawDispatch(action)
  }

  return (
    <>
      <Board state={state} dispatch={dispatch} level={level} highlight={new Set()} />
      <output data-testid="board-state">{JSON.stringify(state)}</output>
    </>
  )
}

function readState(): BoardState {
  return JSON.parse(screen.getByTestId('board-state').textContent ?? '{}') as BoardState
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
/* Review fix — selection must never move a node.                     */
/* ------------------------------------------------------------------ */

describe('Board selection', () => {
  it('selects an off-grid gate without moving it, changing the circuit or adding history', async () => {
    const user = userEvent.setup()
    render(<LiveBoard initial={withGate} />)
    const before = readState()

    await user.click(screen.getByLabelText('gate AND'))
    const after = readState()

    expect(after.circuit).toEqual(before.circuit)
    expect(after.circuit.nodes[0]).toEqual(gate)
    expect(after.selected).toBe('g')
    expect(after.history).toHaveLength(0)
  })

  it('does not select a bulb when its body is clicked', async () => {
    const user = userEvent.setup()
    const initial: BoardState = {
      circuit: { nodes: specNodes(l3), wires: [] },
      pendingWire: null,
      selected: null,
      history: [],
    }
    render(<LiveBoard initial={initial} />)
    const before = readState()

    await user.click(screen.getByLabelText('bulb Y'))
    const after = readState()

    expect(after.circuit).toEqual(before.circuit)
    expect(after.selected).toBeNull()
    expect(after.history).toHaveLength(0)
    expect(after.circuit.nodes.some(node => node.kind === 'output')).toBe(true)
  })

  it('does not select a switch when its body is clicked', async () => {
    const user = userEvent.setup()
    const initial: BoardState = {
      circuit: { nodes: specNodes(l3), wires: [] },
      pendingWire: null,
      selected: null,
      history: [],
    }
    render(<LiveBoard initial={initial} />)
    const before = readState()

    await user.click(screen.getByLabelText('switch A'))
    const after = readState()

    expect(after.circuit).toEqual(before.circuit)
    expect(after.selected).toBeNull()
    expect(after.history).toHaveLength(0)
  })

  it('does not delete an input or output node even if it is the selected id', async () => {
    const dispatch = vi.fn()
    const user = userEvent.setup()
    const furniture: BoardState = {
      circuit: { nodes: specNodes(l3), wires: [] },
      pendingWire: null,
      selected: 'out:Y',
      history: [],
    }
    render(<Board state={furniture} dispatch={dispatch} level={l3} highlight={new Set()} />)

    screen.getByLabelText('circuit board area').focus()
    await user.keyboard('{Delete}')

    expect(dispatch).not.toHaveBeenCalledWith({ type: 'DELETE_NODE', id: 'out:Y' })
  })

  it('keeps the truth-table result visible when a gate is selected', async () => {
    const user = userEvent.setup()
    render(<LiveBoard initial={withGate} />)

    await user.click(screen.getByLabelText('gate AND'))

    expect(readState().circuit).toEqual(withGate.circuit)
  })
})

/* ------------------------------------------------------------------ */
/* Task 10 / A3b — the four interaction defects found in review.      */
/* ------------------------------------------------------------------ */

describe('Board keyboard and hit-target defects', () => {
  it('builds a wire end-to-end by keyboard with Enter', async () => {
    const user = userEvent.setup()
    const actions: BoardAction[] = []
    const wired: BoardState = {
      circuit: { nodes: [...specNodes(l3), gate], wires: [] },
      pendingWire: null,
      selected: null,
      history: [],
    }
    render(<LiveBoard initial={wired} onDispatch={action => actions.push(action)} />)

    screen.getByLabelText('output pin A').focus()
    await user.keyboard('{Enter}')
    screen.getByLabelText('input pin G0').focus()
    await user.keyboard('{Enter}')

    expect(actions).toContainEqual({
      type: 'BEGIN_WIRE',
      pin: { node: 'in:A', pin: 0 },
    })
    expect(actions).toContainEqual({
      type: 'COMPLETE_WIRE',
      pin: { node: 'g', pin: 0 },
    })
    expect(readState().circuit.wires).toEqual([
      { from: { node: 'in:A', pin: 0 }, to: { node: 'g', pin: 0 } },
    ])
  })

  it('selects a gate when its body has focus and Enter is pressed', async () => {
    const user = userEvent.setup()
    render(<LiveBoard initial={withGate} />)

    screen.getByLabelText('gate AND').focus()
    await user.keyboard('{Enter}')

    expect(readState().selected).toBe('g')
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

  it('deletes the selected gate with Delete', async () => {
    const user = userEvent.setup()
    render(<LiveBoard initial={withGate} />)

    const body = screen.getByLabelText('gate AND')
    body.focus()
    await user.keyboard('{Enter}')
    await user.keyboard('{Delete}')

    expect(screen.queryByLabelText('gate AND')).not.toBeInTheDocument()
  })
})

/* ------------------------------------------------------------------ */
/* Review fix — internal "node" wording never reaches the player.     */
/* ------------------------------------------------------------------ */

function NoteBoard({ state }: { state: BoardState }) {
  const [message, setMessage] = useState<string | null>(null)

  return (
    <>
      <Board
        state={state}
        dispatch={vi.fn()}
        level={l3}
        highlight={new Set()}
        onWireRejected={setMessage}
      />
      {message ? <p role="status">{message}</p> : null}
    </>
  )
}

describe('Board wire rejection copy', () => {
  it('renders a player-facing note that never says "node"', async () => {
    const user = userEvent.setup()
    const ghost: BoardState = {
      circuit: { nodes: [gate], wires: [] },
      pendingWire: { node: 'ghost', pin: 0 },
      selected: null,
      history: [],
    }
    render(<NoteBoard state={ghost} />)

    await user.click(screen.getByLabelText('input pin G0'))

    const note = screen.getByRole('status')
    expect(note).toHaveTextContent('That wire has nothing on one end.')
    expect(note).not.toHaveTextContent(/node/i)
  })
})

/* ------------------------------------------------------------------ */
/* Accessibility: the board is a group of real controls, not one image. */
/* ------------------------------------------------------------------ */

describe('Board accessibility', () => {
  it('exposes the board and its pins instead of presenting them as one image', () => {
    render(<Board state={withGate} dispatch={vi.fn()} level={l3} highlight={new Set()} />)

    expect(screen.getByRole('group', { name: 'circuit board' })).toBeInTheDocument()
    expect(screen.queryByRole('img', { name: 'circuit board' })).not.toBeInTheDocument()
    expect(screen.getByLabelText('output pin A')).toHaveAttribute('role', 'button')
    expect(screen.getByLabelText('input pin G0')).toHaveAttribute('role', 'button')
  })

  it('never nests a pin button inside the gate body button', () => {
    render(<Board state={withGate} dispatch={vi.fn()} level={l3} highlight={new Set()} />)

    const body = screen.getByLabelText('gate AND')
    expect(body).toHaveAttribute('role', 'button')
    expect(body.querySelectorAll('[role="button"]')).toHaveLength(0)
  })

  it('announces the pin the player selects', async () => {
    const user = userEvent.setup()
    render(
      <Board
        state={withGate}
        dispatch={vi.fn()}
        level={l3}
        highlight={new Set()}
      />,
    )

    await user.click(screen.getByLabelText('output pin A'))

    const live = screen.getByTestId('pin-announcement')
    expect(live).toHaveAttribute('aria-live', 'polite')
    expect(live).toHaveTextContent('output pin A selected')
  })
})

/* ------------------------------------------------------------------ */
/* Task 13 fix — pin 0 must not sit under pin 1's hit target.         */
/* ------------------------------------------------------------------ */

function bandOf(el: Element) {
  const top = Number(el.getAttribute('y'))
  const height = Number(el.getAttribute('height'))
  return { top, height, bottom: top + height }
}

describe('Board input pin hit areas', () => {
  it('gives a two-input gate two non-overlapping bands of at least 40px', () => {
    render(<Board state={withGate} dispatch={vi.fn()} level={l3} highlight={new Set()} />)

    const pin0 = screen.getByTestId('pin-g-in-0')
    const pin1 = screen.getByTestId('pin-g-in-1')

    expect(pin0.tagName.toLowerCase()).toBe('rect')
    expect(pin1.tagName.toLowerCase()).toBe('rect')

    const band0 = bandOf(pin0)
    const band1 = bandOf(pin1)
    expect(band0.height).toBeGreaterThanOrEqual(40)
    expect(band1.height).toBeGreaterThanOrEqual(40)
    expect(band0.bottom).toBeLessThanOrEqual(band1.top)
  })

  it('keeps each visible dot inside its own band', () => {
    render(<Board state={withGate} dispatch={vi.fn()} level={l3} highlight={new Set()} />)

    for (const pin of [0, 1]) {
      const band = bandOf(screen.getByTestId(`pin-g-in-${pin}`))
      const dotY = Number(screen.getByTestId(`pin-dot-g-in-${pin}`).getAttribute('cy'))
      expect(dotY).toBeGreaterThan(band.top)
      expect(dotY).toBeLessThan(band.bottom)
    }
  })

  it('wires pin 0 when pin 0 is clicked, not its neighbour', async () => {
    const dispatch = vi.fn()
    const user = userEvent.setup()
    render(<Board state={pending} dispatch={dispatch} level={l3} highlight={new Set()} />)

    await user.click(screen.getByTestId('pin-g-in-0'))

    expect(dispatch).toHaveBeenCalledWith({
      type: 'COMPLETE_WIRE',
      pin: { node: 'g', pin: 0 },
    })
    expect(dispatch).not.toHaveBeenCalledWith({
      type: 'COMPLETE_WIRE',
      pin: { node: 'g', pin: 1 },
    })
  })
})
