import { describe, expect, it, vi } from 'vitest'
import { fireEvent, render, screen } from '@testing-library/react'
import { Palette } from './Palette'

const place = vi.fn()

describe('Palette', () => {
  it('shows the note line when a level supplies one', () => {
    render(
      <Palette
        gates={['AND', 'OR']}
        onPlace={place}
        note="Every gate takes two inputs. Three signals? Chain two gates."
      />,
    )

    expect(screen.getByTestId('palette-note')).toHaveTextContent(
      'Every gate takes two inputs. Three signals? Chain two gates.',
    )
  })

  it('shows no note line when the level supplies none', () => {
    render(<Palette gates={['AND', 'OR']} onPlace={place} />)

    expect(screen.queryByTestId('palette-note')).not.toBeInTheDocument()
  })

  it('gives the chips row its own line with a top divider in the touch layout', () => {
    render(
      <Palette
        gates={['AND', 'OR']}
        chips={[{ levelId: 'full-adder', title: 'Full Adder' }]}
        onPlace={place}
        orientation="row"
      />,
    )

    /* A side-by-side left divider once made sense; the wrapped row layout put
       chips on their own line, where it read as a stray tick. */
    const chips = screen.getByTestId('palette-chips')
    expect(chips.style.borderTop).not.toBe('')
    expect(chips.style.borderLeft).toBe('')
    expect(chips.style.flexBasis).toBe('100%')
  })

  it('reports a gate drag on pointerdown, before any click can place', () => {
    const dragGate = vi.fn()
    render(<Palette gates={['AND']} onPlace={place} onDragGate={dragGate} />)

    fireEvent.pointerDown(screen.getByTestId('palette-AND'))

    expect(dragGate).toHaveBeenCalledTimes(1)
    expect(dragGate.mock.calls[0][0]).toBe('AND')
    expect(place).not.toHaveBeenCalled()
  })

  it('ignores non-primary buttons: a right-click is not a drag', () => {
    const dragGate = vi.fn()
    render(<Palette gates={['AND']} onPlace={place} onDragGate={dragGate} />)

    fireEvent.pointerDown(screen.getByTestId('palette-AND'), { button: 2 })
    fireEvent.pointerDown(screen.getByTestId('palette-AND'), { button: 1 })

    expect(dragGate).not.toHaveBeenCalled()
  })

  it('reports a chip drag on pointerdown', () => {
    const dragChip = vi.fn()
    render(
      <Palette
        gates={['AND']}
        chips={[{ levelId: 'full-adder', title: 'Full Adder' }]}
        onPlace={place}
        onDragChip={dragChip}
      />,
    )

    fireEvent.pointerDown(screen.getByTestId('palette-chip-full-adder'))

    expect(dragChip).toHaveBeenCalledTimes(1)
    expect(dragChip.mock.calls[0][0]).toBe('full-adder')
    expect(place).not.toHaveBeenCalled()
  })
})
