import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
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
})
