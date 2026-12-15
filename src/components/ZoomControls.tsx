import { ZOOM_MAX } from '../game/zoom'

/**
 * The board's zoom cluster: magnifier in / magnifier out / reset-to-fit,
 * pinned to the board's bottom-right corner. Rendered only on fine-pointer
 * machines — touch machines pinch instead. The buttons are real buttons so
 * a keyboard or reader can zoom too; pinch-only would lock zoom away from
 * anyone without the gesture.
 */

type ZoomControlsProps = {
  /** 1 (resting) .. ZOOM_MAX, for the disabled states. */
  level: number
  /** True once the view is zoomed past the whole bench. */
  zoomed: boolean
  onZoomIn: () => void
  onZoomOut: () => void
  onReset: () => void
}

/* Icons are drawn with currentColor so the theme tokens own every colour. */
function MagnifierPlus() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
      <g fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
        <circle cx="7" cy="7" r="4.5" />
        <path d="M10.5 10.5 14 14" />
        <path d="M5.5 7h3" />
        <path d="M7 5.5v3" />
      </g>
    </svg>
  )
}

function MagnifierMinus() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
      <g fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
        <circle cx="7" cy="7" r="4.5" />
        <path d="M10.5 10.5 14 14" />
        <path d="M5.5 7h3" />
      </g>
    </svg>
  )
}

/** Four corner brackets: the standard "fit to screen" glyph. */
function FitFrame() {
  return (
    <svg viewBox="0 0 16 16" width="16" height="16" aria-hidden="true" focusable="false">
      <g fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round">
        <path d="M3 6V3h3" />
        <path d="M13 6V3h-3" />
        <path d="M3 10v3h3" />
        <path d="M13 10v3h-3" />
      </g>
    </svg>
  )
}

export function ZoomControls({ level, zoomed, onZoomIn, onZoomOut, onReset }: ZoomControlsProps) {
  return (
    <div className="lab-zoom" role="group" aria-label="Board zoom">
      <button
        type="button"
        className="lab-zoom-btn lab-rim"
        data-testid="zoom-in"
        aria-label="Zoom in"
        disabled={level >= ZOOM_MAX}
        onClick={onZoomIn}
      >
        <MagnifierPlus />
      </button>
      <button
        type="button"
        className="lab-zoom-btn lab-rim"
        data-testid="zoom-out"
        aria-label="Zoom out"
        disabled={!zoomed}
        onClick={onZoomOut}
      >
        <MagnifierMinus />
      </button>
      <button
        type="button"
        className="lab-zoom-btn lab-rim"
        data-testid="zoom-reset"
        aria-label="Reset zoom"
        disabled={!zoomed}
        onClick={onReset}
      >
        <FitFrame />
      </button>
    </div>
  )
}
