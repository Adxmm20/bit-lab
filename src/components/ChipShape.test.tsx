import { describe, expect, it, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { ChipShape } from './ChipShape'
import { Palette } from './Palette'
import type { Circuit, CircuitNode } from '../engine/types'
import { inputPinsOf, outputPinsOf } from '../engine/graph'
import { chipCircuits } from '../game/levels'

const chips = chipCircuits()

const chipNode: CircuitNode & { kind: 'chip' } = {
  id: 'C',
  kind: 'chip',
  levelId: 'full-adder',
  x: 100,
  y: 40,
}

function renderChip(props: Partial<Parameters<typeof ChipShape>[0]> = {}) {
  return render(<ChipShape node={chipNode} title="Full Adder" chips={chips} {...props} />)
}

function bandOf(el: Element) {
  const top = Number(el.getAttribute('y'))
  const height = Number(el.getAttribute('height'))
  const width = Number(el.getAttribute('width'))
  const left = Number(el.getAttribute('x'))
  return { top, height, width, left, right: left + width, bottom: top + height }
}

describe('ChipShape', () => {
  it('renders a chip with its title, declared pins and pin names', () => {
    renderChip()

    expect(screen.getByText('Full Adder')).toBeInTheDocument()
    expect(screen.getByLabelText('input pin C0')).toBeInTheDocument()
    expect(screen.getByLabelText('input pin C1')).toBeInTheDocument()
    expect(screen.getByLabelText('input pin C2')).toBeInTheDocument()
    expect(screen.getByLabelText('output pin C3')).toBeInTheDocument()
    expect(screen.getByLabelText('output pin C4')).toBeInTheDocument()

    // The names beside the pins come from the chip's level spec.
    expect(screen.getByTestId('chip-pin-name-in-C-0')).toHaveTextContent('A')
    expect(screen.getByTestId('chip-pin-name-in-C-1')).toHaveTextContent('B')
    expect(screen.getByTestId('chip-pin-name-in-C-2')).toHaveTextContent('Cin')
    expect(screen.getByTestId('chip-pin-name-out-C-3')).toHaveTextContent('S')
    expect(screen.getByTestId('chip-pin-name-out-C-4')).toHaveTextContent('Cout')
  })

  it('wires the exact pins inputPinsOf and outputPinsOf report', async () => {
    // A chip's pins are one typed list: inputs 0..n-1, outputs n..n+m-1.
    // Task 14's review flagged that chipPins uses reference-circuit numbers;
    // a chip rendered in a level must wire with the helpers' external numbers.
    const onPinClick = vi.fn()
    const user = userEvent.setup()
    renderChip({ onPinClick })

    const inputs = inputPinsOf(chipNode, { chips })
    const outputs = outputPinsOf(chipNode, { chips })
    expect(inputs).toEqual([
      { node: 'C', pin: 0 },
      { node: 'C', pin: 1 },
      { node: 'C', pin: 2 },
    ])
    expect(outputs).toEqual([
      { node: 'C', pin: 3 },
      { node: 'C', pin: 4 },
    ])

    for (const input of inputs) {
      await user.click(screen.getByLabelText(`input pin C${input.pin}`))
      expect(onPinClick).toHaveBeenLastCalledWith(input, 'in')
    }
    for (const output of outputs) {
      await user.click(screen.getByLabelText(`output pin C${output.pin}`))
      expect(onPinClick).toHaveBeenLastCalledWith(output, 'out')
    }
  })

  it('takes its pin counts from the chip map, not from any stale prop', () => {
    // Four inputs and one output: the pins must follow the mapped circuit even
    // though it is not the full adder this component usually renders.
    const wide: Circuit = {
      nodes: [
        { id: 'i0', kind: 'input', label: 'A', x: 0, y: 0 },
        { id: 'i1', kind: 'input', label: 'B', x: 0, y: 0 },
        { id: 'i2', kind: 'input', label: 'C', x: 0, y: 0 },
        { id: 'i3', kind: 'input', label: 'D', x: 0, y: 0 },
        { id: 'o0', kind: 'output', label: 'Y', x: 0, y: 0 },
      ],
      wires: [],
    }
    const node: CircuitNode & { kind: 'chip' } = {
      id: 'C',
      kind: 'chip',
      levelId: 'wide',
      x: 100,
      y: 40,
    }

    render(<ChipShape node={node} title="Wide" chips={{ wide }} />)

    expect(screen.getByLabelText('input pin C3')).toBeInTheDocument()
    expect(screen.queryByLabelText('input pin C4')).not.toBeInTheDocument()
    expect(screen.getByLabelText('output pin C4')).toBeInTheDocument()
    expect(screen.queryByLabelText('output pin C5')).not.toBeInTheDocument()
  })

  it('gives every pin a non-overlapping hit band of at least 44px tall and 44px wide', () => {
    renderChip()

    for (const [role, pins] of [
      ['in', [0, 1, 2]],
      ['out', [3, 4]],
    ] as const) {
      const bands = pins.map(pin => bandOf(screen.getByTestId(`pin-C-${role}-${pin}`)))
      /* 44px is the smallest touch target that still feels certain. */
      for (const band of bands) {
        expect(band.height).toBeGreaterThanOrEqual(44)
        expect(band.width).toBeGreaterThanOrEqual(44)
      }
      for (let i = 0; i < bands.length - 1; i++) {
        expect(bands[i].bottom).toBeLessThanOrEqual(bands[i + 1].top)
      }
    }
  })

  it('keeps each visible dot inside its own band, on both axes', () => {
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
      const dot = screen.getByTestId(dotId)
      const dotY = Number(dot.getAttribute('cy'))
      const dotX = Number(dot.getAttribute('cx'))
      expect(dotY).toBeGreaterThan(band.top)
      expect(dotY).toBeLessThan(band.bottom)
      /* The output bands moved inward in this change; a band that slid off
         its own dot horizontally would otherwise pass every other test. */
      expect(dotX).toBeGreaterThan(band.left)
      expect(dotX).toBeLessThan(band.right)
    }
  })

  it('starts a wire from a focused pin with Enter', async () => {
    const onPinClick = vi.fn()
    const user = userEvent.setup()
    renderChip({ onPinClick })

    screen.getByLabelText('output pin C3').focus()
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
