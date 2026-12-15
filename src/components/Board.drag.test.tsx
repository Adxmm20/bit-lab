import { beforeEach, describe, expect, it, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import { Board, specNodes } from './Board'
import type { BoardState, DragPart } from '../game/board'
import { l3 } from '../game/levels/03-only-when-both'

/**
 * The jsdom half of drag-to-place: the ghost, the drop callback and the
 * cancel paths. jsdom has no SVG geometry, so `toSvgPoint` is mocked to a
 * fixed board point and the svg's `getScreenCTM` stubbed to exist — the one
 * honest way to drive the coordinate path. Where the ghost actually follows
 * the pointer, and whether the drop lands where the ghost showed, is
 * browser-only like every other pointer-geometry affordance.
 */

vi.mock('../game/geometry', async importOriginal => {
  const actual = await importOriginal<typeof import('../game/geometry')>()
  return { ...actual, toSvgPoint: () => ({ ...mockPoint }) }
})

/* The mocked board point, mutable so one test can aim off the bench. */
const { mockPoint } = vi.hoisted(() => ({ mockPoint: { x: 300, y: 200 } }))

const gate: DragPart = { kind: 'gate', gate: 'AND' }

const idle: BoardState = {
  circuit: { nodes: [...specNodes(l3)], wires: [] },
  pendingWire: null,
  selected: null,
  history: [],
}

/** jsdom's SVG has no screen matrix; give it just enough of one to exist. */
function stubScreenCtm() {
  const svg = document.querySelector('svg')
  if (!svg) throw new Error('no svg rendered')
  svg.getScreenCTM = () => ({ inverse: () => ({}) }) as DOMMatrix
}

async function fire(type: string, init: { buttons?: number } = {}) {
  /* Window events are outside React's event system, so the state updates they
     cause need act() to flush before an assertion can see them. A dragging
     pointer holds a button; tests that mean otherwise pass buttons: 0. */
  await act(async () => {
    window.dispatchEvent(new MouseEvent(type, { clientX: 10, clientY: 10, buttons: 1, ...init }))
  })
}

describe('Board drag-to-place', () => {
  /* One test aims the mocked point off the bench; reset it for the others. */
  beforeEach(() => {
    mockPoint.x = 300
    mockPoint.y = 200
  })

  it('shows a grid-snapped ghost for the dragged part over the board', async () => {
    render(<Board state={idle} dispatch={vi.fn()} level={l3} highlight={new Set()} dragPart={gate} />)
    stubScreenCtm()

    await fire('pointermove')

    /* 300-50=250 snaps to 240; 200-32=168 is already on the 24px grid. */
    const ghost = screen.getByTestId('drop-ghost')
    expect(ghost.querySelector('rect')?.getAttribute('x')).toBe('240')
    expect(ghost.querySelector('rect')?.getAttribute('y')).toBe('168')
    expect(ghost).toHaveTextContent('AND')
  })

  it('places the part where the pointer released, then stops listening', async () => {
    const onDropPart = vi.fn()
    const { rerender } = render(
      <Board
        state={idle}
        dispatch={vi.fn()}
        level={l3}
        highlight={new Set()}
        dragPart={gate}
        onDropPart={onDropPart}
      />,
    )
    stubScreenCtm()

    await fire('pointerup')
    expect(onDropPart).toHaveBeenCalledWith({ x: 300, y: 200 })

    /* The screen re-renders with no dragPart once the drop lands. */
    rerender(<Board state={idle} dispatch={vi.fn()} level={l3} highlight={new Set()} />)
    await fire('pointerup')
    expect(onDropPart).toHaveBeenCalledTimes(1)
    expect(screen.queryByTestId('drop-ghost')).not.toBeInTheDocument()
  })

  it('cancels cleanly on pointercancel, placing nothing', async () => {
    const onDropPart = vi.fn()
    const onCancelDrag = vi.fn()
    render(
      <Board
        state={idle}
        dispatch={vi.fn()}
        level={l3}
        highlight={new Set()}
        dragPart={gate}
        onDropPart={onDropPart}
        onCancelDrag={onCancelDrag}
      />,
    )
    stubScreenCtm()

    await fire('pointermove')
    expect(screen.getByTestId('drop-ghost')).toBeInTheDocument()

    await fire('pointercancel')
    expect(onCancelDrag).toHaveBeenCalledTimes(1)
    expect(onDropPart).not.toHaveBeenCalled()
    expect(screen.queryByTestId('drop-ghost')).not.toBeInTheDocument()
  })

  it('a release with no readable geometry cancels instead of placing at a bogus point', async () => {
    const onDropPart = vi.fn()
    const onCancelDrag = vi.fn()
    render(
      <Board
        state={idle}
        dispatch={vi.fn()}
        level={l3}
        highlight={new Set()}
        dragPart={gate}
        onDropPart={onDropPart}
        onCancelDrag={onCancelDrag}
      />,
    )
    /* No getScreenCTM stub: the board is not laid out, so no honest point. */

    await fire('pointerup')

    expect(onCancelDrag).toHaveBeenCalledTimes(1)
    expect(onDropPart).not.toHaveBeenCalled()
  })

  it('a release off the bench cancels: the drag never places outside the board', async () => {
    mockPoint.x = 4000
    const onDropPart = vi.fn()
    const onCancelDrag = vi.fn()
    render(
      <Board
        state={idle}
        dispatch={vi.fn()}
        level={l3}
        highlight={new Set()}
        dragPart={gate}
        onDropPart={onDropPart}
        onCancelDrag={onCancelDrag}
      />,
    )
    stubScreenCtm()

    await fire('pointerup')

    expect(onCancelDrag).toHaveBeenCalledTimes(1)
    expect(onDropPart).not.toHaveBeenCalled()
  })

  it('a window blur cancels the drag instead of stranding a held part', async () => {
    const onDropPart = vi.fn()
    const onCancelDrag = vi.fn()
    render(
      <Board
        state={idle}
        dispatch={vi.fn()}
        level={l3}
        highlight={new Set()}
        dragPart={gate}
        onDropPart={onDropPart}
        onCancelDrag={onCancelDrag}
      />,
    )
    stubScreenCtm()

    await fire('pointermove')
    expect(screen.getByTestId('drop-ghost')).toBeInTheDocument()

    await fire('blur')

    expect(onCancelDrag).toHaveBeenCalledTimes(1)
    expect(onDropPart).not.toHaveBeenCalled()
    expect(screen.queryByTestId('drop-ghost')).not.toBeInTheDocument()
  })

  it('a pointer move with no button held cancels a stranded drag', async () => {
    const onDropPart = vi.fn()
    const onCancelDrag = vi.fn()
    const { rerender } = render(
      <Board
        state={idle}
        dispatch={vi.fn()}
        level={l3}
        highlight={new Set()}
        dragPart={gate}
        onDropPart={onDropPart}
        onCancelDrag={onCancelDrag}
      />,
    )
    stubScreenCtm()

    /* The pointer was released outside the window: the mouseup went to
       another app, no blur fired, and the drag is stranded. The next move
       reports no buttons held — that is the tell. */
    /* The parent clears dragPart on cancel; mirror that rerender. */
    await fire('pointermove', { buttons: 0 })
    rerender(
      <Board state={idle} dispatch={vi.fn()} level={l3} highlight={new Set()} onDropPart={onDropPart} />,
    )
    await fire('pointerup')

    expect(onCancelDrag).toHaveBeenCalledTimes(1)
    expect(onDropPart).not.toHaveBeenCalled()
    expect(screen.queryByTestId('drop-ghost')).not.toBeInTheDocument()
  })

  it('renders no ghost when nothing is being dragged', async () => {
    render(<Board state={idle} dispatch={vi.fn()} level={l3} highlight={new Set()} />)
    stubScreenCtm()

    await fire('pointermove')

    expect(screen.queryByTestId('drop-ghost')).not.toBeInTheDocument()
  })
})
