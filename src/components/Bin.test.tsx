import { describe, it, expect, vi } from 'vitest'
import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Bin } from './Bin'

const noop = () => {}

describe('Bin', () => {
  it('is disabled when nothing is selected', () => {
    render(<Bin active={false} armed={false} onDelete={noop} />)

    expect(screen.getByRole('button', { name: /delete/i })).toBeDisabled()
  })

  it('deletes when clicked with a part selected', async () => {
    const onDelete = vi.fn()
    const user = userEvent.setup()
    render(<Bin active armed={false} onDelete={onDelete} noun="gate" />)

    await user.click(screen.getByRole('button', { name: /delete/i }))

    expect(onDelete).toHaveBeenCalledTimes(1)
  })

  it('highlights while a part is dragged over it', () => {
    render(<Bin active armed onDelete={noop} noun="gate" />)

    const bin = screen.getByRole('button', { name: /delete/i })
    expect(bin).toHaveAttribute('data-over', 'true')
    expect(bin).toHaveAccessibleName('Release to delete')
    /* Highlighted, not dimmed: the bin must read as the target. */
    expect(bin).toBeEnabled()
  })

  it('does not fire while a dragged part is over it', async () => {
    const onDelete = vi.fn()
    const user = userEvent.setup()
    render(<Bin active armed onDelete={onDelete} noun="gate" />)

    await user.click(screen.getByRole('button', { name: /delete/i }))

    expect(onDelete).not.toHaveBeenCalled()
  })

  it('names the selected part: a gate or a chip', () => {
    const { rerender } = render(<Bin active armed={false} onDelete={noop} noun="gate" />)
    expect(screen.getByRole('button', { name: 'Delete selected gate' })).toBeInTheDocument()

    rerender(<Bin active armed={false} onDelete={noop} noun="chip" />)
    expect(screen.getByRole('button', { name: 'Delete selected chip' })).toBeInTheDocument()
  })

  it('deletes with Enter and Space when active', async () => {
    const onDelete = vi.fn()
    const user = userEvent.setup()
    render(<Bin active armed={false} onDelete={onDelete} noun="gate" />)

    const bin = screen.getByRole('button', { name: /delete/i })
    bin.focus()
    await user.keyboard('{Enter}')
    await user.keyboard(' ')

    expect(onDelete).toHaveBeenCalledTimes(2)
  })
})
