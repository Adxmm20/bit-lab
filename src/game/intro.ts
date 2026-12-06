/**
 * The camera the board opens on.
 *
 * A level starts with a short, wordless hint: the whole bench is shown with
 * every switch, gate and bulb lit, then the view settles on the switch column
 * before pulling back to the full board. On a phone — where the board is wider
 * than the screen — this is often the only moment the player sees all of it.
 *
 * Pure arithmetic, no DOM: the board applies the frame it returns.
 */

/** A slice of board space, matching an SVG viewBox. */
export type Box = { x: number; y: number; w: number; h: number }

/** The bounding rectangle of the parts the camera should settle on. */
export type Area = { left: number; top: number; right: number; bottom: number }

/** What the opening glow should cover: everything, just the switches, or nothing. */
export type IntroLight = 'all' | 'focus' | 'none'

export type IntroFrame = {
  box: Box
  light: IntroLight
  /** False once the camera has handed the board back. */
  active: boolean
  /**
   * How far a phone board has grown back to its resting width, 0..1. The board
   * is shrunk to the screen for the opening and grows to its real size as the
   * camera pulls back, so there is no snap at the end.
   */
  settle: number
}

/**
 * Room kept around the switch column: bench to aim a wire into on the right,
 * and enough air above and below that no switch touches the frame's edge.
 */
const FOCUS_PAD_X = 130
const FOCUS_PAD_Y = 48

/** How far in from the board's left edge the switch column is anchored. */
const FOCUS_INSET = 0.06

/** Millisecond beats of the opening move. */
export const INTRO_TIMING = {
  /** The whole bench, everything lit. */
  light: 450,
  /** Camera closes on the switch column. */
  zoom: 850,
  /** The switches held in view. */
  hold: 650,
  /** Camera pulls back to the whole board. */
  exit: 700,
} as const

export const INTRO_TOTAL_MS =
  INTRO_TIMING.light + INTRO_TIMING.zoom + INTRO_TIMING.hold + INTRO_TIMING.exit

function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max)
}

function easeInOutCubic(t: number): number {
  const p = clamp(t, 0, 1)
  return p < 0.5 ? 4 * p * p * p : 1 - (-2 * p + 2) ** 3 / 2
}

/** Blend two frames; `t` is clamped to 0..1 and both ends are returned exactly. */
export function lerpBox(from: Box, to: Box, t: number): Box {
  const p = clamp(t, 0, 1)
  return {
    x: from.x + (to.x - from.x) * p,
    y: from.y + (to.y - from.y) * p,
    w: from.w + (to.w - from.w) * p,
    h: from.h + (to.h - from.h) * p,
  }
}

/**
 * The frame the camera settles on: the switch column, kept at the board's own
 * aspect ratio and never zoomed out past the whole board.
 *
 * The zoom is capped by the column itself, so a level with eight switches is
 * framed barely closer than the whole board: showing every switch matters more
 * than a dramatic move. The frame is anchored near the board's left edge, which
 * leaves the empty bench a wire travels across in view.
 */
export function focusBox(full: Box, area: Area, maxZoom: number): Box {
  const columnW = Math.max(1, area.right - area.left)
  const columnH = Math.max(1, area.bottom - area.top)
  const zoom = Math.max(
    1,
    Math.min(maxZoom, full.w / (columnW + FOCUS_PAD_X), full.h / (columnH + FOCUS_PAD_Y * 2)),
  )

  const w = full.w / zoom
  const h = full.h / zoom
  const centreY = area.top + columnH / 2
  const x = full.x + (full.w - w) * FOCUS_INSET
  const y = clamp(centreY - h / 2, full.y, full.y + full.h - h)

  return { x, y, w, h }
}

/**
 * One frame of the opening at `elapsed` milliseconds after the level opened.
 * Total: the elapsed time is clamped at both ends, so a late first frame or a
 * negative clock still produces a sensible frame.
 */
export function introFrame(elapsed: number, full: Box, focus: Box): IntroFrame {
  if (!Number.isFinite(elapsed) || elapsed <= 0) {
    return { box: full, light: 'all', active: true, settle: 0 }
  }
  if (elapsed >= INTRO_TOTAL_MS) {
    return { box: full, light: 'none', active: false, settle: 1 }
  }

  const { light, zoom, hold, exit } = INTRO_TIMING
  const zoomEnd = light + zoom

  if (elapsed < light) return { box: full, light: 'all', active: true, settle: 0 }

  if (elapsed < zoomEnd) {
    return {
      box: lerpBox(full, focus, easeInOutCubic((elapsed - light) / zoom)),
      light: 'focus',
      active: true,
      settle: 0,
    }
  }

  const holdEnd = zoomEnd + hold
  if (elapsed < holdEnd) {
    return { box: focus, light: 'focus', active: true, settle: 0 }
  }

  const out = (elapsed - holdEnd) / exit
  return {
    box: lerpBox(focus, full, easeInOutCubic(out)),
    light: 'none',
    active: true,
    settle: easeInOutCubic(out),
  }
}
