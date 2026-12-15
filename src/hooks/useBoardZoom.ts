import { useCallback, useEffect, useRef, useState } from 'react'
import { ZOOM_MAX, ZOOM_STEP, zoomAt, zoomLevelOf } from '../game/zoom'
import type { Point } from '../game/geometry'
import type { Box } from '../game/intro'

/**
 * The board's zoom state, after the opening camera.
 *
 * The viewBox has two owners in sequence: `useBoardIntro` writes it directly
 * while the opening move plays, and this hook owns it afterwards, through
 * React. While `enabled` is false (the camera is playing) every mutator is a
 * no-op, so the two writers can never fight; when the camera finishes it
 * writes the resting box, which is exactly what this hook shows at rest, so
 * the handoff has no snap.
 */

export type BoardZoom = {
  /** The effective viewBox; null means resting (use `full`). */
  box: Box | null
  /** 1..ZOOM_MAX, for disabled states and announcements. */
  level: number
  /** True when the view is zoomed past the whole bench. */
  zoomed: boolean
  /**
   * Zoom by `factor` around `anchor` (null = the current box's centre).
   * Stable identity: safe in effect deps.
   */
  zoomAt: (anchor: Point | null, factor: number) => void
  zoomIn: (anchor?: Point | null) => void
  zoomOut: (anchor?: Point | null) => void
  reset: () => void
}

/** A pinch that lands within a hair of 1x is resting, not 1.0000001x. */
const REST_EPSILON = 1e-6

export function useBoardZoom(options: {
  full: Box
  /** Changing this key resets the zoom (the board passes the level id). */
  resetKey: string
  /** While false (the opening camera is playing) every mutator is a no-op. */
  enabled: boolean
}): BoardZoom {
  const { full, resetKey, enabled } = options
  const [box, setBox] = useState<Box | null>(null)

  /* A new level starts at the whole bench, always. */
  useEffect(() => {
    setBox(null)
  }, [resetKey])

  const fullRef = useRef(full)
  const boxRef = useRef(box)
  const enabledRef = useRef(enabled)
  useEffect(() => {
    fullRef.current = full
    boxRef.current = box
    enabledRef.current = enabled
  }, [full, box, enabled])

  const zoomAtNow = useCallback((anchor: Point | null, factor: number) => {
    if (!enabledRef.current) return
    const current = boxRef.current ?? fullRef.current
    const next = zoomAt(current, fullRef.current, anchor, factor)
    /*
     * Landed back at the whole bench: rest, don't store a full-sized box.
     * The epsilon swallows float drift from a long pinch, so "fingers back
     * together" really is the resting view, exactly.
     */
    setBox(zoomLevelOf(fullRef.current, next) <= 1 + REST_EPSILON ? null : next)
  }, [])

  const zoomIn = useCallback((anchor?: Point | null) => zoomAtNow(anchor ?? null, ZOOM_STEP), [zoomAtNow])
  const zoomOut = useCallback(
    (anchor?: Point | null) => zoomAtNow(anchor ?? null, 1 / ZOOM_STEP),
    [zoomAtNow],
  )
  const reset = useCallback(() => setBox(null), [])

  const level = box ? zoomLevelOf(full, box) : 1
  return { box, level, zoomed: level > 1, zoomAt: zoomAtNow, zoomIn, zoomOut, reset }
}
