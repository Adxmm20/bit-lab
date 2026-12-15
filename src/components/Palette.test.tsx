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
})
