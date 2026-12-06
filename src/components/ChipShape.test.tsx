import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ChipShape } from './ChipShape'
import { Palette } from './Palette'
import type { CircuitNode } from '../engine/types'
import { outputPinsOf } from '../engine/graph'
import { chipCircuits } from '../game/levels'

const chipNode: CircuitNode & { kind: 'chip' } = {
  id: 'C',
  kind: 'chip',
  levelId: 'full-adder',
  x: 100,
  y: 40,
}

function renderChip(props: Partial<Parameters<typeof ChipShape>[0]> = {}) {
  return render(
    <ChipShape node={chipNode} title="Full Adder" inputs={3} outputs={2} {...props} />,
  )
}

function bandOf(el: Element) {
  const top = Number(el.getAttribute('y'))
  const height = Number(el.getAttribute('height'))
  return { top, height, bottom: top + height }
}

describe('ChipShape', () => {
  it('renders a chip with its title and declared pins', () => {
    renderChip()

    expect(screen.getByText('Full Adder')).toBeInTheDocument()
    expect(screen.getByLabelText('input pin C0')).toBeInTheDocument()
    expect(screen.getByLabelText('input pin C1')).toBeInTheDocument()
    expect(screen.getByLabelText('input pin C2')).toBeInTheDocument()
    expect(screen.getByLabelText('output pin C0')).toBeInTheDocument()
    expect(screen.getByLabelText('output pin C1')).toBeInTheDocument()
  })

  it('uses the external pin numbers outputPinsOf reports, not ordinal pins', () => {
    // A chip's pins are one typed list: inputs 0..n-1, outputs n..n+m-1.
    // Task 14's review flagged that chipPins uses reference-circuit numbers;
    // a chip rendered in a level must wire with these external numbers.
    const onPinClick = vi.fn()
    renderChip({ onPinClick })

    return (async () => {
      const user = userEvent.setup()
      await user.click(screen.getByLabelText('input pin C2'))
      expect(onPinClick).toHaveBeenLastCalledWith({ node: 'C', pin: 2 }, 'in')

      await user.click(screen.getByLabelText('output pin C0'))
      expect(onPinClick).toHaveBeenLastCalledWith({ node: 'C', pin: 3 }, 'out')

      await user.click(screen.getByLabelText('output pin C1'))
      expect(onPinClick).toHaveBeenLastCalledWith({ node: 'C', pin: 4 }, 'out')

      expect(outputPinsOf(chipNode, { chips: chipCircuits() })).toEqual([
        { node: 'C', pin: 3 },
        { node: 'C', pin: 4 },
      ])
    })()
  })

  it('gives every pin a non-overlapping hit band of at least 40px', () => {
    renderChip()

    for (const [role, count] of [
      ['in', 3],
      ['out', 2],
    ] as const) {
      const bands = Array.from({ length: count }, (_, pin) =>
        bandOf(screen.getByTestId(`pin-C-${role}-${role === 'in' ? pin : 3 + pin}`)),
      )
      for (const band of bands) expect(band.height).toBeGreaterThanOrEqual(40)
      for (let i = 0; i < bands.length - 1; i++) {
        expect(bands[i].bottom).toBeLessThanOrEqual(bands[i + 1].top)
      }
    }
  })

  it('keeps each visible dot inside its own band', () => {
    renderChip()

    const dots: Array<[string, string]> = [
      ['pin-dot-C-in-0', 'pin-C-in-0'],
      ['pin-dot-C-in-1', 'pin-C-in-1'],
      ['pin-dot-C-in-2', 'pin-C-in-2'],
      ['pin-dot-C-out-3', 'pin-C-out-3'],
      ['pin-dot-C-out-4', 'pin-C-out-4'],
    ]

    for (const [dotId, bandId] of dots) {
      const band = bandOf(screen.getByTestId(bandId))
      const dotY = Number(screen.getByTestId(dotId).getAttribute('cy'))
      expect(dotY).toBeGreaterThan(band.top)
      expect(dotY).toBeLessThan(band.bottom)
    }
  })

  it('starts a wire from a focused pin with Enter', async () => {
    const onPinClick = vi.fn()
    const user = userEvent.setup()
    renderChip({ onPinClick })

    screen.getByLabelText('output pin C0').focus()
    await user.keyboard('{Enter}')

    expect(onPinClick).toHaveBeenCalledWith({ node: 'C', pin: 3 }, 'out')
  })

  it('selects the chip from its body and fades when dimmed', async () => {
    const onSelect = vi.fn()
    const user = userEvent.setup()
    renderChip({ onSelect, dimmed: true })

    const body = screen.getByLabelText('chip Full Adder')
    expect(body).toHaveAttribute('data-dimmed', 'true')

    await user.click(body)

    expect(onSelect).toHaveBeenCalledWith('C')
  })
})

describe('Palette chips', () => {
  it('offers chips in the palette alongside gates', () => {
    render(
      <Palette
        gates={['NOT']}
        chips={[{ levelId: 'full-adder', title: 'Full Adder' }]}
        onPlace={vi.fn()}
        onPlaceChip={vi.fn()}
      />,
    )

    expect(screen.getByRole('button', { name: 'NOT' })).toBeInTheDocument()
    expect(screen.getByRole('button', { name: 'Full Adder' })).toBeInTheDocument()
  })

  it('placing a chip dispatches a chip node', async () => {
    const onPlaceChip = vi.fn()
    const user = userEvent.setup()
    render(
      <Palette
        gates={['NOT']}
        chips={[{ levelId: 'full-adder', title: 'Full Adder' }]}
        onPlace={vi.fn()}
        onPlaceChip={onPlaceChip}
      />,
    )

    await user.click(screen.getByRole('button', { name: 'Full Adder' }))

    expect(onPlaceChip).toHaveBeenCalledWith('full-adder')
  })

  it('offers no chip section when the level declares no chips', () => {
    render(<Palette gates={['NOT']} onPlace={vi.fn()} />)

    expect(screen.queryByTestId('palette-chips')).not.toBeInTheDocument()
  })
})
