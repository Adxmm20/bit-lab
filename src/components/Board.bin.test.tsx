import { useEffect, useReducer, useRef, useState } from 'react'
import { describe, it, expect, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { Board } from './Board'
import { boardReducer } from '../game/board'
import type { BoardAction, BoardState } from '../game/board'
import { l3 } from '../game/levels/03-only-when-both'
import { l8 } from '../game/levels/08-four-bit-adder'

const gate = { id: 'g', kind: 'gate' as const, gate: 'AND' as const, x: 216, y: 140 }

const withGate: BoardState = {
  circuit: { nodes: [gate], wires: [] },
  pendingWire: null,
  selected: null,
  history: [],
}

const withFurniture: BoardState = {
  circuit: {
    nodes: [
      { id: 'in:A', kind: 'input', label: 'A', x: 40, y: 80 },
      { id: 'out:Y', kind: 'output', label: 'Y', x: 632, y: 80 },
      gate,
    ],
    wires: [],
  },
  pendingWire: null,
  selected: null,
  history: [],
}

const withChip: BoardState = {
  circuit: {
    nodes: [{ id: 'c1', kind: 'chip', levelId: 'full-adder', x: 216, y: 140 }],
    wires: [],
  },
  pendingWire: null,
  selected: null,
  history: [],
}

const BIN_RECT = { left: 100, top: 100, right: 200, bottom: 200, width: 100, height: 100 }

/**
 * A Board with an HTML bin target beside it, wired the way the level screens
 * wire it. jsdom has no layout, so the bin's rect is mocked: that is enough to
 * prove the client-coordinate test and the delete-before-relocate order.
 */
function DragBoard({
  initial,
  level = l3,
  binRect = BIN_RECT,
  onDispatch,
}: {
  initial: BoardState
  level?: typeof l3
  binRect?: { left: number; top: number; right: number; bottom: number; width: number; height: number }
  onDispatch?: (action: BoardAction) => void
}) {
  const [state, rawDispatch] = useReducer(boardReducer, initial)
  const binRef = useRef<HTMLDivElement | null>(null)
  const [over, setOver] = useState(false)

  function dispatch(action: BoardAction) {
    onDispatch?.(action)
    rawDispatch(action)
  }

  useEffect(() => {
    const bin = binRef.current
    if (!bin) return
    bin.getBoundingClientRect = () =>
      ({ ...binRect, x: binRect.left, y: binRect.top, toJSON: () => binRect }) as DOMRect
  }, [binRect])

  return (
    <>
      <Board
        state={state}
        dispatch={dispatch}
        level={level}
        highlight={new Set()}
        binRef={binRef}
        onDragOverBin={setOver}
      />
      <div ref={binRef} data-testid="bin-target" />
      <output data-testid="over-bin">{String(over)}</output>
      <output data-testid="board-state">{JSON.stringify(state)}</output>
    </>
  )
}

function readState(): BoardState {
  return JSON.parse(screen.getByTestId('board-state').textContent ?? '{}') as BoardState
}

function press(el: Element, clientX: number, clientY: number) {
  fireEvent.pointerDown(el, {
    pointerId: 1,
    pointerType: 'mouse',
    button: 0,
    clientX,
    clientY,
  })
}

function move(clientX: number, clientY: number) {
  fireEvent.pointerMove(window, { pointerId: 1, clientX, clientY })
}

function release(clientX: number, clientY: number) {
  fireEvent.pointerUp(window, { pointerId: 1, clientX, clientY })
}

describe('Board drag onto the bin', () => {
  it('reports the part over the bin and deletes it on release instead of relocating it', () => {
    const actions: BoardAction[] = []
    render(<DragBoard initial={withGate} onDispatch={action => actions.push(action)} />)

    press(screen.getByLabelText('gate AND'), 150, 150)
    move(160, 160)

    expect(screen.getByTestId('over-bin')).toHaveTextContent('true')

    release(160, 160)

    expect(readState().circuit.nodes).toHaveLength(0)
    expect(actions.filter(action => action.type === 'DELETE_NODE')).toEqual([
      { type: 'DELETE_NODE', id: 'g' },
    ])
    expect(actions.some(action => action.type === 'MOVE_NODE')).toBe(false)
    expect(screen.getByTestId('over-bin')).toHaveTextContent('false')
  })

  it('deletes even when the release lands on the bin without a last move inside it', () => {
    const actions: BoardAction[] = []
    render(<DragBoard initial={withGate} onDispatch={action => actions.push(action)} />)

    press(screen.getByLabelText('gate AND'), 150, 150)
    move(300, 300)
    release(160, 160)

    expect(readState().circuit.nodes).toHaveLength(0)
    expect(actions.filter(action => action.type === 'DELETE_NODE')).toHaveLength(1)
  })

  it('clears the highlight and relocates normally when the part leaves the bin', () => {
    const actions: BoardAction[] = []
    render(<DragBoard initial={withGate} onDispatch={action => actions.push(action)} />)

    press(screen.getByLabelText('gate AND'), 150, 150)
    move(160, 160)
    expect(screen.getByTestId('over-bin')).toHaveTextContent('true')

    move(400, 400)
    expect(screen.getByTestId('over-bin')).toHaveTextContent('false')

    release(400, 400)

    expect(readState().circuit.nodes).toHaveLength(1)
    expect(actions.some(action => action.type === 'DELETE_NODE')).toBe(false)
  })

  it('never deletes a switch or a bulb dragged across the bin', () => {
    const actions: BoardAction[] = []
    render(<DragBoard initial={withFurniture} onDispatch={action => actions.push(action)} />)

    press(screen.getByLabelText('switch A'), 150, 150)
    move(160, 160)
    release(160, 160)

    press(screen.getByLabelText('bulb Y'), 150, 150)
    move(160, 160)
    release(160, 160)

    expect(readState().circuit.nodes.map(node => node.id)).toEqual(['in:A', 'out:Y', 'g'])
    expect(actions.some(action => action.type === 'DELETE_NODE')).toBe(false)
  })

  it('deletes a chip dropped on the bin', () => {
    render(<DragBoard initial={withChip} level={l8} />)

    press(screen.getByLabelText('chip Full Adder'), 150, 150)
    move(160, 160)
    release(160, 160)

    expect(readState().circuit.nodes).toHaveLength(0)
  })
})

/* A bin that is not laid out (jsdom default) must never claim a drop. */
describe('Board bin without a usable rect', () => {
  it('treats a zero-sized bin as not under the pointer', () => {
    const onDragOverBin = vi.fn()
    const dispatch = vi.fn()

    function Bare() {
      const binRef = useRef<HTMLDivElement | null>(null)
      return (
        <>
          <Board
            state={withGate}
            dispatch={dispatch}
            level={l3}
            highlight={new Set()}
            binRef={binRef}
            onDragOverBin={onDragOverBin}
          />
          <div ref={binRef} />
        </>
      )
    }

    render(<Bare />)

    press(screen.getByLabelText('gate AND'), 0, 0)
    move(10, 10)
    release(10, 10)

    expect(onDragOverBin).not.toHaveBeenCalledWith(true)
    expect(dispatch).not.toHaveBeenCalledWith({ type: 'DELETE_NODE', id: 'g' })
  })
})
