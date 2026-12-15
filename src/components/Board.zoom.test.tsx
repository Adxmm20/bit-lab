import { describe, it, expect, vi, afterEach } from 'vitest'
import { render, screen, fireEvent } from '@testing-library/react'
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
