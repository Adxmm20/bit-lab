/**
 * Board zoom: magnification, never bench space.
 *
 * A zoomed view is just a smaller viewBox on the same fixed bench. The math
 * here is pure so it can be tested: scale around an anchor the player is
 * looking at (a cursor, a pinch midpoint, or the box centre), then clamp so
 * the zoom stops at both ends and the view never leaves the bench. Drop
 * rules, bench size and every interaction are untouched — the board's
 * pointer maths already runs through the screen matrix, which encodes the
 * zoom.
 */

import type { Box } from './intro'
import type { Point } from './geometry'

/** Zoom never exceeds this; 1 is the whole bench. */
export const ZOOM_MAX = 3

/** One button press is worth this much zoom. */
export const ZOOM_STEP = 1.5

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

/** How zoomed a box is: 1 is resting, ZOOM_MAX is closest. */
export function zoomLevelOf(full: Box, box: Box): number {
  return full.w / box.w
}

/**
 * Keep a zoom box honest: width within `[full.w / ZOOM_MAX, full.w]`, height
 * at the full box's own aspect, and the origin clamped so the view stays
 * inside the bench — the player can never get lost off the board.
 */
export function clampZoomBox(box: Box, full: Box): Box {
  const w = clamp(box.w, full.w / ZOOM_MAX, full.w)
  const h = w * (full.h / full.w)
  const x = clamp(box.x, full.x, full.x + full.w - w)
  const y = clamp(box.y, full.y, full.y + full.h - h)
  return { x, y, w, h }
}

/**
 * Slide a zoomed window by the board-space distance the fingers moved: the
 * content follows the fingers, so the window moves the opposite way. The
 * clamp is the pan's whole job — a player can drag the view around a zoomed
 * bench but never off it. Non-finite deltas leave the box untouched.
 */
export function panBox(box: Box, full: Box, dx: number, dy: number): Box {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return box
  return clampZoomBox({ x: box.x - dx, y: box.y - dy, w: box.w, h: box.h }, full)
}

/**
 * Zoom `box` by `factor` (above 1 zooms in, below 1 out) around `anchor`,
 * kept at the same relative spot inside the view. A null anchor uses the
 * box's own centre. Factors that are not finite or not positive leave the
 * box untouched — a stray wheel event must never fold the view.
 */
export function zoomAt(box: Box, full: Box, anchor: Point | null, factor: number): Box {
  if (!Number.isFinite(factor) || factor <= 0) return box

  const level = zoomLevelOf(full, box)
  const target = clamp(level * factor, 1, ZOOM_MAX)
  const w = full.w / target

  /* The anchor's relative position, held fixed through the scale. */
  const focus = anchor ?? { x: box.x + box.w / 2, y: box.y + box.h / 2 }
  const rx = (focus.x - box.x) / box.w
  const ry = (focus.y - box.y) / box.h

  const unclamped = {
    x: focus.x - rx * w,
    y: focus.y - ry * (w * (full.h / full.w)),
    w,
    h: w * (full.h / full.w),
  }
  return clampZoomBox(unclamped, full)
}
