import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { Board } from './Board'
import type { BoardState } from '../game/board'
import { l2 } from '../game/levels/02-inverter'
import { l3 } from '../game/levels/03-only-when-both'

/**
 * The zoom controls. jsdom has no matchMedia, so by default no pointer is
 * "fine" and the controls stay hidden — the same gate the desktop-only wire
 * rubber band uses. Each test that needs the controls stubs matchMedia for
 * '(pointer: fine)'; pin geometry (cursor anchoring, pinch) is verified in a
 * real browser, not here.
 */

const empty: BoardState = {
  circuit: { nodes: [], wires: [] },
  pendingWire: null,
  selected: null,
  history: [],
}

function stubFinePointer() {
  vi.stubGlobal(
    'matchMedia',
    vi.fn().mockImplementation((query: string) => ({
      matches: query === '(pointer: fine)',
      addEventListener: vi.fn(),
      removeEventListener: vi.fn(),
    })),
  )
}

afterEach(() => {
  vi.unstubAllGlobals()
})

function viewBoxAttr(): string {
  return screen.getByRole('group', { name: 'circuit board' }).getAttribute('viewBox')!
}

describe('Board zoom controls', () => {
  it('no controls without a fine pointer', () => {
    render(<Board state={empty} dispatch={vi.fn()} level={l3} highlight={new Set()} />)
    expect(screen.queryByTestId('zoom-in')).toBeNull()
    expect(screen.queryByTestId('zoom-out')).toBeNull()
    expect(screen.queryByTestId('zoom-reset')).toBeNull()
  })

  it('controls render with a fine pointer', () => {
    stubFinePointer()
    render(<Board state={empty} dispatch={vi.fn()} level={l3} highlight={new Set()} />)
    expect(screen.getByRole('group', { name: 'Board zoom' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Zoom in' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Zoom out' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Reset zoom' })).toBeInTheDocument()
  })

  it('zoom in changes the viewBox and reset restores it exactly', () => {
    stubFinePointer()
    render(<Board state={empty} dispatch={vi.fn()} level={l3} highlight={new Set()} />)
    const rest = viewBoxAttr()

    fireEvent.click(screen.getByTestId('zoom-in'))
    const zoomed = viewBoxAttr()
    expect(zoomed).not.toEqual(rest)
    /* 1.5x in: the viewBox width is the resting width over 1.5. */
    expect(Number(zoomed.split(' ')[2])).toBeCloseTo(Number(rest.split(' ')[2]) / 1.5, 4)

    fireEvent.click(screen.getByTestId('zoom-reset'))
    expect(viewBoxAttr()).toBe(rest)
  })

  it('zoom out is disabled at rest, zoom in disabled at the cap', () => {
    stubFinePointer()
    render(<Board state={empty} dispatch={vi.fn()} level={l3} highlight={new Set()} />)

    expect(screen.getByTestId('zoom-out')).toBeDisabled()
    expect(screen.getByTestId('zoom-reset')).toBeDisabled()

    for (let i = 0; i < 10; i++) fireEvent.click(screen.getByTestId('zoom-in'))
    expect(screen.getByTestId('zoom-in')).toBeDisabled()
    expect(screen.getByTestId('zoom-out')).toBeEnabled()
  })

  it('a new level resets the zoom', () => {
    stubFinePointer()
    const { rerender } = render(
      <Board state={empty} dispatch={vi.fn()} level={l3} highlight={new Set()} />,
    )

    fireEvent.click(screen.getByTestId('zoom-in'))
    expect(screen.getByTestId('zoom-out')).toBeEnabled()

    rerender(<Board state={empty} dispatch={vi.fn()} level={l2} highlight={new Set()} />)
    /* Resting again: the new level's own full box, zoom gone. */
    expect(screen.getByTestId('zoom-out')).toBeDisabled()
    expect(screen.getByTestId('zoom-reset')).toBeDisabled()
  })
})

describe('Board zoom gestures', () => {
  it('ctrl+wheel zooms in, plain wheel at rest does not', () => {
    stubFinePointer()
    render(<Board state={empty} dispatch={vi.fn()} level={l3} highlight={new Set()} />)
    const board = screen.getByRole('group', { name: 'circuit board area' })
    const rest = viewBoxAttr()

    /* A plain wheel is the page's, not the board's. */
    fireEvent.wheel(board, { deltaY: -200 })
    expect(viewBoxAttr()).toBe(rest)

    fireEvent.wheel(board, { deltaY: -200, ctrlKey: true })
    const zoomed = viewBoxAttr()
    expect(Number(zoomed.split(' ')[2])).toBeLessThan(Number(rest.split(' ')[2]))

    /* And a ctrl wheel back out returns to exactly the resting box. */
    fireEvent.wheel(board, { deltaY: 400, ctrlKey: true })
    expect(viewBoxAttr()).toBe(rest)
  })

  it('a Firefox page-mode ctrl+wheel tick still zooms', () => {
    stubFinePointer()
    render(<Board state={empty} dispatch={vi.fn()} level={l3} highlight={new Set()} />)
    const board = screen.getByRole('group', { name: 'circuit board area' })
    const restWidth = Number(viewBoxAttr().split(' ')[2])

    /* One page of scroll is not one pixel: without the normalisation this
     * tick is a ~0.5% zoom, i.e. dead. */
    fireEvent.wheel(board, { deltaY: -1, ctrlKey: true, deltaMode: 2 })
    expect(Number(viewBoxAttr().split(' ')[2])).toBeLessThan(restWidth * 0.9)
  })

  it('a two-finger pinch zooms in and ends cleanly', async () => {
    stubFinePointer()
    render(<Board state={empty} dispatch={vi.fn()} level={l3} highlight={new Set()} />)
    const board = screen.getByRole('group', { name: 'circuit board area' })
    const rest = viewBoxAttr()

    fireEvent.pointerDown(board, { pointerId: 1, clientX: 100, clientY: 100 })
    fireEvent.pointerDown(board, { pointerId: 2, clientX: 200, clientY: 100 })
    /* Fingers spreading apart: the view magnifies, on the next frame. */
    fireEvent.pointerMove(board, { pointerId: 1, clientX: 60, clientY: 100 })
    fireEvent.pointerMove(board, { pointerId: 2, clientX: 240, clientY: 100 })
    await waitFor(() =>
      expect(Number(viewBoxAttr().split(' ')[2])).toBeLessThan(Number(rest.split(' ')[2])),
    )

    const pinched = viewBoxAttr()
    fireEvent.pointerUp(board, { pointerId: 1 })
    fireEvent.pointerUp(board, { pointerId: 2 })
    /* The gesture ended: stray moves of a lifted finger do nothing. */
    fireEvent.pointerMove(board, { pointerId: 1, clientX: 500, clientY: 500 })
    expect(viewBoxAttr()).toBe(pinched)
  })

  it('drawing the fingers back together returns to rest', async () => {
    stubFinePointer()
    render(<Board state={empty} dispatch={vi.fn()} level={l3} highlight={new Set()} />)
    const board = screen.getByRole('group', { name: 'circuit board area' })
    const rest = viewBoxAttr()

    fireEvent.pointerDown(board, { pointerId: 1, clientX: 100, clientY: 100 })
    fireEvent.pointerDown(board, { pointerId: 2, clientX: 200, clientY: 100 })
    fireEvent.pointerMove(board, { pointerId: 1, clientX: 60, clientY: 100 })
    fireEvent.pointerMove(board, { pointerId: 2, clientX: 240, clientY: 100 })
    await waitFor(() =>
      expect(Number(viewBoxAttr().split(' ')[2])).toBeLessThan(Number(rest.split(' ')[2])),
    )

    /* And back to the original spread: the view returns to exactly rest. */
    fireEvent.pointerMove(board, { pointerId: 1, clientX: 100, clientY: 100 })
    fireEvent.pointerMove(board, { pointerId: 2, clientX: 200, clientY: 100 })
    await waitFor(() => expect(viewBoxAttr()).toBe(rest))
  })
})

describe('Pan while the view is zoomed', () => {
  /**
   * The zoomed viewBox window is the whole view: without a pan gesture the
   * parts outside the window are unreachable — a touch swipe drives the
   * wrapper's own scroll and a desktop wheel is the page's. Here, a plain
   * wheel slides the window. jsdom has no screen matrix, so client pixels
   * are read as board units and the pan is exactly the wheel distance.
   */
  it('a plain wheel pans the zoomed view', () => {
    stubFinePointer()
    render(<Board state={empty} dispatch={vi.fn()} level={l3} highlight={new Set()} />)
    const board = screen.getByRole('group', { name: 'circuit board area' })

    fireEvent.click(screen.getByTestId('zoom-in'))
    const zoomed = viewBoxAttr().split(' ')

    /* Scrolling up slides the window up the bench, without zooming. */
    fireEvent.wheel(board, { deltaY: -50 })
    const panned = viewBoxAttr().split(' ')
    expect(Number(panned[1])).toBeCloseTo(Number(zoomed[1]) - 50, 4)
    expect(panned[2]).toBe(zoomed[2])
    expect(panned[0]).toBe(zoomed[0])
  })

  it('one finger slides the zoomed view with it', async () => {
    render(<Board state={empty} dispatch={vi.fn()} level={l3} highlight={new Set()} />)
    const board = screen.getByRole('group', { name: 'circuit board area' })
    const rest = viewBoxAttr()

    /* No fine pointer: zoom by pinching, as a phone would. */
    fireEvent.pointerDown(board, { pointerId: 1, clientX: 100, clientY: 100 })
    fireEvent.pointerDown(board, { pointerId: 2, clientX: 200, clientY: 100 })
    fireEvent.pointerMove(board, { pointerId: 1, clientX: 60, clientY: 100 })
    fireEvent.pointerMove(board, { pointerId: 2, clientX: 240, clientY: 100 })
    await waitFor(() =>
      expect(Number(viewBoxAttr().split(' ')[2])).toBeLessThan(Number(rest.split(' ')[2])),
    )
    fireEvent.pointerUp(board, { pointerId: 1 })
    fireEvent.pointerUp(board, { pointerId: 2 })
    const zoomed = viewBoxAttr().split(' ')

    /* A swipe that travels past the drag threshold pans: the content
     * follows the finger, so the window moves the opposite way. */
    fireEvent.pointerDown(board, { pointerId: 3, clientX: 100, clientY: 100 })
    fireEvent.pointerMove(board, { pointerId: 3, clientX: 200, clientY: 120 })
    const panned = viewBoxAttr().split(' ')
    expect(Number(panned[0])).toBeCloseTo(Number(zoomed[0]) - 100, 4)
    expect(Number(panned[1])).toBeCloseTo(Number(zoomed[1]) - 20, 4)
    expect(panned[2]).toBe(zoomed[2])
    fireEvent.pointerUp(board, { pointerId: 3 })
  })

  it('a tap-sized touch does not pan', async () => {
    render(<Board state={empty} dispatch={vi.fn()} level={l3} highlight={new Set()} />)
    const board = screen.getByRole('group', { name: 'circuit board area' })
    const rest = viewBoxAttr()

    fireEvent.pointerDown(board, { pointerId: 1, clientX: 100, clientY: 100 })
    fireEvent.pointerDown(board, { pointerId: 2, clientX: 200, clientY: 100 })
    fireEvent.pointerMove(board, { pointerId: 1, clientX: 60, clientY: 100 })
    fireEvent.pointerMove(board, { pointerId: 2, clientX: 240, clientY: 100 })
    await waitFor(() =>
      expect(Number(viewBoxAttr().split(' ')[2])).toBeLessThan(Number(rest.split(' ')[2])),
    )
    fireEvent.pointerUp(board, { pointerId: 1 })
    fireEvent.pointerUp(board, { pointerId: 2 })
    const zoomed = viewBoxAttr()

    /* Pin taps must keep clicking: travel under the threshold is a tap. */
    fireEvent.pointerDown(board, { pointerId: 3, clientX: 100, clientY: 100 })
    fireEvent.pointerMove(board, { pointerId: 3, clientX: 102, clientY: 101 })
    fireEvent.pointerUp(board, { pointerId: 3 })
    expect(viewBoxAttr()).toBe(zoomed)
  })

  it('one finger at rest does not pan the view', () => {
    render(<Board state={empty} dispatch={vi.fn()} level={l3} highlight={new Set()} />)
    const board = screen.getByRole('group', { name: 'circuit board area' })
    const rest = viewBoxAttr()

    /* At rest a swipe still belongs to the wrapper's own scrolling. */
    fireEvent.pointerDown(board, { pointerId: 1, clientX: 100, clientY: 100 })
    fireEvent.pointerMove(board, { pointerId: 1, clientX: 250, clientY: 100 })
    fireEvent.pointerUp(board, { pointerId: 1 })
    expect(viewBoxAttr()).toBe(rest)
  })

  it('a mouse drag on the empty bench pans the zoomed view', () => {
    stubFinePointer()
    render(<Board state={empty} dispatch={vi.fn()} level={l3} highlight={new Set()} />)
    const board = screen.getByRole('group', { name: 'circuit board area' })

    fireEvent.click(screen.getByTestId('zoom-in'))
    const zoomed = viewBoxAttr().split(' ')

    /* Desktop has no touch: a press-drag-release on the bare bench is the
     * pan. A press on a part is that part's drag, not a pan. */
    fireEvent.pointerDown(board, { pointerId: 1, pointerType: 'mouse', button: 0, clientX: 100, clientY: 100 })
    fireEvent.pointerMove(board, { pointerId: 1, clientX: 220, clientY: 100 })
    const panned = viewBoxAttr().split(' ')
    expect(Number(panned[0])).toBeCloseTo(Number(zoomed[0]) - 120, 4)
    expect(panned[2]).toBe(zoomed[2])
    fireEvent.pointerUp(board, { pointerId: 1 })
  })
})
