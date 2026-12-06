import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import { StarRating } from './StarRating'

describe('StarRating', () => {
  it('renders nothing for an unsolved run', () => {
    render(<StarRating stars={0} />)
    expect(screen.queryByTestId('star-rating')).not.toBeInTheDocument()
  })

  it('renders the filled count for a solved run', () => {
    render(<StarRating stars={2} />)
    expect(screen.getByLabelText('2 of 3 stars')).toBeInTheDocument()
  })
})
