import type { Ref } from 'react'

type BinProps = {
  /** A deletable part is selected: clicking the bin deletes it. */
  active: boolean
  /** A dragged part is over the bin: highlight it and let the drop own deletion. */
  armed: boolean
  /** The selected part's kind, so the label says "gate", "chip" or "wire". */
  noun?: 'gate' | 'chip' | 'wire'
  onDelete: () => void
  /** The board screens attach this so `Board` can hit-test the drop in client space. */
  ref?: Ref<HTMLButtonElement>
}

/**
 * A fixed-size bin drawn as HTML, not as an SVG child. Inside the board's SVG
 * it would scale with each level's viewBox — enormous on level 8's wide board
 * and tiny on level 1 — so it lives in the HTML layer instead.
 *
 * Two ways in: click it while a part is selected, or drag a part onto it.
 * `armed` is the drag-over state; while it is true the bin is not clickable,
 * because releasing the part is what deletes it.
 */
export function Bin({ active, armed, noun, onDelete, ref }: BinProps) {
  const label = armed
    ? 'Release to delete'
    : active
      ? `Delete selected ${noun ?? 'part'}`
      : 'Delete selected part'

  return (
    <button
      ref={ref}
      type="button"
      className="lab-bin lab-rim"
      data-over={armed ? 'true' : 'false'}
      aria-label={label}
      disabled={!active}
      onClick={() => {
        /* A dragged part is over the bin: the drop owns the delete. */
        if (!armed) onDelete()
      }}
      /* A disabled bin must not swallow a board tap meant for placement. */
      style={{ pointerEvents: active ? undefined : 'none' }}
    >
      {/* Lid, handle and body: two strokes and an outline. */}
      <svg
        width="24"
        height="24"
        viewBox="0 0 24 24"
        aria-hidden="true"
        focusable="false"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.7"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <line x1="9" y1="4.5" x2="15" y2="4.5" />
        <line x1="4.5" y1="7" x2="19.5" y2="7" />
        <path d="M7 7l1.2 12.5h7.6L17 7" />
      </svg>
    </button>
  )
}
