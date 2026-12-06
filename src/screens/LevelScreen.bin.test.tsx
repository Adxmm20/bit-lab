import { afterEach, describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { LevelScreen } from './LevelScreen'
import { l2 } from '../game/levels/02-inverter'
import { l8 } from '../game/levels/08-four-bit-adder'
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

function bin() {
  return screen.getByRole('button', { name: /delete/i })
}

describe('LevelScreen bin', () => {
  it('starts disabled when nothing is selected', () => {
    render(<LevelScreen level={l2} onSolved={vi.fn()} />)

    expect(bin()).toBeDisabled()
    expect(bin().closest('svg')).toBeNull()
  })

  it('is never armed by a switch or a bulb', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l2} onSolved={vi.fn()} />)

    await user.click(screen.getByLabelText('switch A'))
    expect(bin()).toBeDisabled()

    await user.click(screen.getByLabelText('bulb Y'))
    expect(bin()).toBeDisabled()
  })

  it('deletes the selected gate and its wires when clicked', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l2} onSolved={vi.fn()} />)

    await user.click(screen.getByTestId('palette-NOT'))
    await user.click(screen.getByLabelText('output pin A'))
    await user.click(screen.getByLabelText('input pin G10'))
    expect(screen.getAllByTestId('wire')).toHaveLength(1)

    await user.click(screen.getByLabelText('gate NOT'))
    expect(bin()).toBeEnabled()
    expect(bin()).toHaveAccessibleName('Delete selected gate')

    await user.click(bin())

    expect(screen.queryByLabelText('gate NOT')).not.toBeInTheDocument()
    expect(screen.queryAllByTestId('wire')).toHaveLength(0)
    expect(bin()).toBeDisabled()
  })

  it('names a selected chip and deletes it', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l8} onSolved={vi.fn()} />)

    await user.click(screen.getByTestId('palette-chip-full-adder'))
    await user.click(screen.getByLabelText('chip Full Adder'))

    expect(bin()).toHaveAccessibleName('Delete selected chip')

    await user.click(bin())

    expect(screen.queryByLabelText('chip Full Adder')).not.toBeInTheDocument()
  })

  it('does nothing while a palette part is armed on a phone', async () => {
    setViewport('phone')
    const user = userEvent.setup()
    render(<LevelScreen level={l2} onSolved={vi.fn()} />)

    /* Place one gate, then select it. */
    await user.click(screen.getByTestId('palette-NOT'))
    screen.getByLabelText('circuit board area').focus()
    await user.keyboard('{Enter}')
    await user.click(screen.getByLabelText('gate NOT'))
    expect(bin()).toBeEnabled()

    /* Arming another part hands the next board tap to placement. */
    await user.click(screen.getByTestId('palette-NOT'))
    expect(bin()).toBeDisabled()

    fireEvent.click(bin())

    expect(screen.getByLabelText('gate NOT')).toBeInTheDocument()
  })

  it('keeps the keyboard Delete path working', async () => {
    const user = userEvent.setup()
    render(<LevelScreen level={l2} onSolved={vi.fn()} />)

    await user.click(screen.getByTestId('palette-NOT'))
    await user.click(screen.getByLabelText('gate NOT'))
    screen.getByLabelText('circuit board area').focus()
    await user.keyboard('{Delete}')

    expect(screen.queryByLabelText('gate NOT')).not.toBeInTheDocument()
  })
})
