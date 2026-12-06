import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Sandbox } from './Sandbox'

describe('Sandbox', () => {
  it('offers every gate and no spec table', () => {
    render(<Sandbox />)
    for (const g of ['NOT', 'AND', 'OR', 'XOR', 'NAND', 'NOR']) {
      expect(screen.getByRole('button', { name: g })).toBeInTheDocument()
    }
    expect(screen.queryByText(/cases/)).not.toBeInTheDocument()
  })

  it('has no Run button, truth table or stars', () => {
    render(<Sandbox />)

    expect(screen.queryByRole('button', { name: /^run$/i })).not.toBeInTheDocument()
    expect(screen.queryByRole('table')).not.toBeInTheDocument()
    expect(screen.queryByLabelText(/stars/i)).not.toBeInTheDocument()
  })

  it('places a gate and takes it back with Undo', async () => {
    const user = userEvent.setup()
    render(<Sandbox />)

    await user.click(screen.getByRole('button', { name: 'AND' }))
    expect(screen.getByLabelText('gate AND')).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /undo/i }))
    expect(screen.queryByLabelText('gate AND')).not.toBeInTheDocument()
  })

  it('evaluates the circuit live as the switches change', async () => {
    const user = userEvent.setup()
    render(<Sandbox />)

    await user.click(screen.getByLabelText('output pin A'))
    await user.click(screen.getByLabelText('input pin Y'))
    expect(screen.getByTestId('bulb-out:Y')).toHaveAttribute('data-lit', 'false')

    await user.click(screen.getByRole('button', { name: 'switch A' }))
    expect(screen.getByTestId('bulb-out:Y')).toHaveAttribute('data-lit', 'true')
  })

  it('explains a rejected wire instead of dropping it silently', async () => {
    const user = userEvent.setup()
    render(<Sandbox />)

    await user.click(screen.getByLabelText('input pin Y'))

    expect(screen.getByRole('status')).toHaveTextContent(/start a wire from an output pin/i)
  })

  it('deletes a selected gate with the bin', async () => {
    const user = userEvent.setup()
    render(<Sandbox />)

    await user.click(screen.getByRole('button', { name: 'AND' }))
    await user.click(screen.getByLabelText('gate AND'))

    const bin = screen.getByRole('button', { name: /delete/i })
    expect(bin).toBeEnabled()

    await user.click(bin)

    expect(screen.queryByLabelText('gate AND')).not.toBeInTheDocument()
    expect(bin).toBeDisabled()
  })
})
