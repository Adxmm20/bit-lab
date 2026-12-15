import { afterEach, describe, expect, it } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { SpecTable } from './SpecTable'
import type { SpecRow } from '../engine/truth'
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
  // jsdom has no matchMedia; leaving the stub behind would leak between files.
  delete (window as { matchMedia?: unknown }).matchMedia
})

const eightRows: SpecRow[] = Array.from({ length: 8 }, (_, i) => {
  const bit = (i % 2) as 0 | 1
  return { in: [bit], out: [1], actual: [bit], pass: i % 2 === 1 }
})

describe('SpecTable input names', () => {
  it('uses the input names as column headers instead of IN', () => {
    render(
      <SpecTable
        rows={[{ in: [0, 1], out: [1], actual: [1], pass: true }]}
        outputs={['Y']}
        inputs={['A', 'B']}
      />,
    )

    expect(screen.getByRole('columnheader', { name: 'A' })).toBeInTheDocument()
    expect(screen.getByRole('columnheader', { name: 'B' })).toBeInTheDocument()
    expect(screen.queryByRole('columnheader', { name: /^in$/i })).not.toBeInTheDocument()
  })

  it('splits the row into one cell per input', () => {
    render(
      <SpecTable
        rows={[{ in: [0, 1], out: [1], actual: [1], pass: true }]}
        outputs={['Y']}
        inputs={['A', 'B']}
      />,
    )

    const row = screen.getByLabelText('pass: in 0 1, got 1')
    expect(row.querySelectorAll('td')).toHaveLength(4) // A, B, Y, Result
  })
})

describe('SpecTable on a phone', () => {
  it('collapses the table to one row with a pager', () => {
    setViewport('phone')
    render(<SpecTable rows={eightRows} outputs={['Y']} inputs={['A']} />)

    expect(screen.getAllByRole('row')).toHaveLength(1)
    expect(screen.getByText('1/8 ▸')).toBeInTheDocument()
  })

  it('advances to the next case when the pager is tapped', async () => {
    setViewport('phone')
    const user = userEvent.setup()
    render(<SpecTable rows={eightRows} outputs={['Y']} inputs={['A']} />)

    await user.click(screen.getByText('1/8 ▸'))
    expect(screen.getByText('2/8 ▸')).toBeInTheDocument()

    await user.click(screen.getByLabelText('Previous case'))
    expect(screen.getByText('1/8 ▸')).toBeInTheDocument()
  })

  it('labels the result cell so the one-row pager reads on its own', () => {
    setViewport('phone')
    render(<SpecTable rows={eightRows} outputs={['Y']} inputs={['A']} />)

    expect(screen.getByText('Result')).toBeInTheDocument()
  })
})

describe('SpecTable failure text', () => {
  it('marks failing rows with text, not colour alone', () => {
    render(
      <SpecTable
        rows={[{ in: [0], out: [1], actual: [0], pass: false }]}
        outputs={['Y']}
        inputs={['A']}
      />,
    )
    expect(screen.getByText(/got 0, expected 1/)).toBeInTheDocument()
  })
})
