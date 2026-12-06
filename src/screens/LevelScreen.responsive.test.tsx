import { afterEach, describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LevelScreen } from './LevelScreen'
import { l2 } from '../game/levels/02-inverter'
import type { Viewport } from '../hooks/useViewport'

/** Pretend the window is a given width by answering the hook's media queries. */
function setViewport(viewport: Viewport) {
  const width = viewport === 'desktop' ? 1280 : viewport === 'tablet' ? 900 : 390
  window.matchMedia = ((query: string) => {
    const min = Number(/min-width:\s*(\d+)px/.exec(query)?.[1] ?? 0)
    return {
      matches: width >= min,
      media: query,
      onchange: null,
      addEventListener: () => {},
      removeEventListener: () => {},
      addListener: () => {},
      removeListener: () => {},
      dispatchEvent: () => false,
    } as MediaQueryList
  }) as typeof window.matchMedia
}

afterEach(() => {
  delete (window as { matchMedia?: unknown }).matchMedia
})

describe('LevelScreen keyboard path', () => {
  it('undoes the last placement with Ctrl+Z', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l2} onSolved={vi.fn()} />)

    await user.click(screen.getByTestId('palette-NOT'))
    expect(screen.getByLabelText('gate NOT')).toBeInTheDocument()

    await user.keyboard('{Control>}z{/Control}')
    expect(screen.queryByLabelText('gate NOT')).not.toBeInTheDocument()
  })
})

describe('LevelScreen phone layout', () => {
  it('arms a palette part and places it on the next board action', async () => {
    setViewport('phone')
    const user = userEvent.setup()
    render(<LevelScreen level={l2} onSolved={vi.fn()} />)

    expect(screen.getByLabelText('circuit board area')).toBeInTheDocument()
    expect(screen.getByTestId('palette')).toHaveAttribute('data-orientation', 'row')

    const not = screen.getByTestId('palette-NOT')
    await user.click(not)
    // Arming alone must not drop a part: the player has not chosen a spot yet.
    expect(screen.queryByLabelText('gate NOT')).not.toBeInTheDocument()
    expect(not).toHaveAttribute('aria-pressed', 'true')

    // Enter on the focused board is the keyboard equivalent of tapping it.
    screen.getByLabelText('circuit board area').focus()
    await user.keyboard('{Enter}')

    expect(screen.getByLabelText('gate NOT')).toBeInTheDocument()
    expect(not).toHaveAttribute('aria-pressed', 'false')
  })

  it('cancels an armed part with Esc', async () => {
    setViewport('phone')
    const user = userEvent.setup()
    render(<LevelScreen level={l2} onSolved={vi.fn()} />)

    await user.click(screen.getByTestId('palette-NOT'))
    await user.keyboard('{Escape}')

    expect(screen.queryByLabelText('gate NOT')).not.toBeInTheDocument()
    expect(screen.getByTestId('palette-NOT')).toHaveAttribute('aria-pressed', 'false')
  })

  it('stacks the layout below the desktop breakpoint', () => {
    setViewport('tablet')
    render(<LevelScreen level={l2} onSolved={vi.fn()} />)

    expect(screen.getByRole('main')).toHaveAttribute('data-viewport', 'tablet')
    expect(screen.getByTestId('palette')).toHaveAttribute('data-orientation', 'row')
  })
})

describe('LevelScreen phone palette sheet', () => {
  it('reserves the palette’s height under the scrolling content', () => {
    setViewport('phone')
    render(<LevelScreen level={l2} onSolved={vi.fn()} />)

    // The sheet is 63px tall in Chromium; 72px is that plus a little air.
    expect(screen.getByRole('main').style.paddingBottom).toBe('72px')
  })

  it('does not reserve the sheet’s height on desktop, where the palette is a rail', () => {
    setViewport('desktop')
    render(<LevelScreen level={l2} onSolved={vi.fn()} />)

    expect(screen.getByRole('main').style.paddingBottom).toBe('var(--lab-space-5)')
  })

  it('keeps the sheet in the board’s lane so it cannot float over the results', () => {
    setViewport('phone')
    render(<LevelScreen level={l2} onSolved={vi.fn()} />)

    const lane = screen.getByTestId('board-lane')
    expect(lane).toContainElement(screen.getByLabelText('circuit board area'))
    expect(lane).toContainElement(screen.getByTestId('palette-sheet'))
  })
})
