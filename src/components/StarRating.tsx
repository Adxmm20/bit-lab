type StarRatingProps = {
  stars: number
  /** Overrides the default "n of 3 stars" spoken label. */
  label?: string
}

const MAX_STARS = 3

/** Filled and empty stars, labelled so the score is never colour-only. */
export function StarRating({ stars, label }: StarRatingProps) {
  const filled = Math.max(0, Math.min(MAX_STARS, Math.round(stars)))
  if (filled === 0) return null

  return (
    <span
      role="img"
      aria-label={label ?? `${filled} of ${MAX_STARS} stars`}
      data-testid="star-rating"
      style={{ display: 'inline-flex', gap: 2, fontSize: 22, lineHeight: 1 }}
    >
      {Array.from({ length: MAX_STARS }, (_, index) => (
        <span
          key={index}
          aria-hidden="true"
          style={{ color: index < filled ? 'var(--lab-accent)' : 'var(--lab-line-strong)' }}
        >
          {index < filled ? '★' : '☆'}
        </span>
      ))}
    </span>
  )
}
