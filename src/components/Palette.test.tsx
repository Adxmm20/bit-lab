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

  it('explains a gate when its ? is pressed, without placing or dragging', () => {
    render(<Palette gates={['AND', 'OR']} onPlace={place} onDragGate={vi.fn()} />)

    fireEvent.click(screen.getByTestId('palette-info-AND'))

    const card = screen.getByTestId('gate-info')
    expect(card).toHaveTextContent('AND')
    expect(card).toHaveTextContent(/every input/i)
    /* The truth table carries the engine's rows, not decorative marks. */
    expect(card.querySelectorAll('tbody tr')).toHaveLength(4)
    expect(place).not.toHaveBeenCalled()
  })

  it('only one explanation is open at a time; pressing ? again closes it', () => {
    render(<Palette gates={['AND', 'OR']} onPlace={place} />)

    fireEvent.click(screen.getByTestId('palette-info-AND'))
    fireEvent.click(screen.getByTestId('palette-info-OR'))
    expect(screen.getByTestId('gate-info')).toHaveTextContent('OR')

    fireEvent.click(screen.getByTestId('palette-info-OR'))
    expect(screen.queryByTestId('gate-info')).not.toBeInTheDocument()
  })

  it('pressing ? never disturbs the gate button: a click still places', () => {
    render(<Palette gates={['AND']} onPlace={place} />)

    fireEvent.click(screen.getByTestId('palette-info-AND'))
    fireEvent.click(screen.getByTestId('palette-AND'))

    expect(place).toHaveBeenCalledWith('AND')
  })

  it('gives every gate kind a ? — the sandbox palette shows all six', () => {
    /* The sandbox offers NAND and NOR that no level does; if a kind loses
       its explanation, its ? must vanish rather than render inert. */
    render(
      <Palette
        gates={['NOT', 'AND', 'OR', 'XOR', 'NAND', 'NOR']}
        onPlace={place}
        orientation="column"
      />,
    )

    for (const kind of ['NOT', 'AND', 'OR', 'XOR', 'NAND', 'NOR']) {
      expect(screen.getByTestId(`palette-info-${kind}`)).toBeInTheDocument()
    }

    fireEvent.click(screen.getByTestId('palette-info-NOR'))
    expect(screen.getByTestId('gate-info')).toHaveTextContent('NOR')
  })

  it('hovering the ? shows the explanation; moving the mouse away hides it', () => {
    render(<Palette gates={['AND']} onPlace={place} orientation="column" />)

    fireEvent.mouseEnter(screen.getByTestId('palette-info-AND'))
    expect(screen.getByTestId('gate-info')).toHaveTextContent('AND')

    fireEvent.mouseLeave(screen.getByTestId('palette-info-AND'))
    expect(screen.queryByTestId('gate-info')).not.toBeInTheDocument()
    expect(place).not.toHaveBeenCalled()
  })

  it('pressing the ? never begins a drag of the gate it sits on', () => {
    const drag = vi.fn()
    render(<Palette gates={['AND']} onPlace={place} onDragGate={drag} orientation="column" />)

    fireEvent.pointerDown(screen.getByTestId('palette-info-AND'), { button: 0 })

    expect(drag).not.toHaveBeenCalled()
    expect(place).not.toHaveBeenCalled()
  })

  it('a pinned card survives the mouse leaving; pressing ? again closes it', () => {
    render(<Palette gates={['AND']} onPlace={place} orientation="column" />)
    const badge = screen.getByTestId('palette-info-AND')

    fireEvent.click(badge)
    fireEvent.mouseLeave(badge)
    expect(screen.getByTestId('gate-info')).toBeInTheDocument()

    fireEvent.click(badge)
    expect(screen.queryByTestId('gate-info')).not.toBeInTheDocument()
  })

  it('focusing the ? shows the explanation for keyboard users; blurring hides it', () => {
    render(<Palette gates={['AND']} onPlace={place} orientation="column" />)
    const badge = screen.getByTestId('palette-info-AND')

    fireEvent.focus(badge)
    expect(screen.getByTestId('gate-info')).toHaveTextContent('AND')

    fireEvent.blur(badge)
    expect(screen.queryByTestId('gate-info')).not.toBeInTheDocument()
  })

  it('the desktop explanation overlays the palette instead of pushing it apart', () => {
    render(<Palette gates={['AND']} onPlace={place} orientation="column" />)

    fireEvent.mouseEnter(screen.getByTestId('palette-info-AND'))

    const card = screen.getByTestId('gate-info')
    expect(card.style.position).toBe('absolute')
    /*
     * The overlay overhangs the board column (the rail is only 150px), so it
     * must never eat a click meant for the board beneath it.
     */
    expect(card.style.pointerEvents).toBe('none')
    /* The badge names the card it controls, for assistive tech. */
    expect(screen.getByTestId('palette-info-AND')).toHaveAttribute(
      'aria-controls',
      'gate-info-card',
    )
    expect(card).toHaveAttribute('id', 'gate-info-card')
  })

  it('the touch layout ignores hover: a tap must pin, not flash', () => {
    /* In the touch row the card takes its own line in the flow, so showing it
       before the click would move the badge out from under the finger and
       swallow the tap — the card would flash and vanish. Hover is a desktop
       affordance there; only a press pins it. */
    render(<Palette gates={['AND']} onPlace={place} />)

    fireEvent.mouseEnter(screen.getByTestId('palette-info-AND'))
    fireEvent.focus(screen.getByTestId('palette-info-AND'))
    expect(screen.queryByTestId('gate-info')).not.toBeInTheDocument()

    fireEvent.click(screen.getByTestId('palette-info-AND'))
    expect(screen.getByTestId('gate-info')).toHaveTextContent('AND')
  })

  it('the touch-row card takes its own full-width line below the gates', () => {
    /*
     * The card is a sibling of the gate buttons, not a child of one gate's
     * wrapper: inside the wrapper it renders BESIDE the button (the wrapper
     * is an unwrapped flex row), stretches that button to the card's height,
     * and grows the sticky sheet over the board. Below the gates is where a
     * thumb expects it.
     */
    render(<Palette gates={['AND', 'OR']} onPlace={place} />)

    fireEvent.click(screen.getByTestId('palette-info-AND'))

    const card = screen.getByTestId('gate-info')
    expect(card.parentElement).toBe(screen.getByTestId('palette'))
    expect(card).toHaveStyle({ flex: '0 0 100%' })
  })
})
