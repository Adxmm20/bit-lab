import { useCallback, useEffect, useRef, useState } from 'react'
import { ZOOM_STEP, panBox, zoomAt, zoomLevelOf } from '../game/zoom'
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
  /** 1..ZOOM_MAX, for the buttons' disabled states. */
  level: number
  /** True when the view is zoomed past the whole bench. */
  zoomed: boolean
  /**
   * Zoom by `factor` around `anchor` (null = the current box's centre).
   * Stable identity: safe in effect deps.
   */
  zoomAt: (anchor: Point | null, factor: number) => void
  /**
   * Pan the zoomed window by the board-space distance the fingers moved.
   * At rest or while the camera plays, a no-op.
   */
  panBy: (dx: number, dy: number) => void
  zoomIn: (anchor?: Point | null) => void
  zoomOut: (anchor?: Point | null) => void
  reset: () => void
}

/** A pinch that lands within a hair of 1x is resting, not 1.0000001x. */
const REST_EPSILON = 1e-6

/**
 * The zoom belongs to one level. Storing the key it was made under lets the
 * derived `box` fall back to rest the moment the key changes — a reset
 * without an effect and its extra render.
 */
type ZoomState = { key: string; box: Box | null }

export function useBoardZoom(options: {
  full: Box
  /** Changing this key resets the zoom (the board passes the level id). */
  resetKey: string
  /** While false (the opening camera is playing) every mutator is a no-op. */
  enabled: boolean
}): BoardZoom {
  const { full, resetKey, enabled } = options
  const [zoomState, setZoomState] = useState<ZoomState>({ key: resetKey, box: null })
  /* Another level's zoom is not this level's: it reads as rest. */
  const box = zoomState.key === resetKey ? zoomState.box : null

  /*
   * Mutators read the slowly-changing values (full bench, enabled, key)
   * through refs so their identities stay stable — but the box itself is
   * read from state *inside the updaters*. A real pinch fires many moves
   * per frame; reading it from a ref would let a burst of events replace
   * each other instead of compounding, and the view would lag behind the
   * fingers.
   */
  const fullRef = useRef(full)
  const enabledRef = useRef(enabled)
  const keyRef = useRef(resetKey)
  useEffect(() => {
    fullRef.current = full
    enabledRef.current = enabled
    keyRef.current = resetKey
  }, [full, enabled, resetKey])

  /* The box this level is currently showing; resting reads as the full bench. */
  const currentOf = (prev: ZoomState): Box =>
    (prev.key === keyRef.current ? prev.box : null) ?? fullRef.current

  const zoomAtNow = useCallback((anchor: Point | null, factor: number) => {
    if (!enabledRef.current) return
    setZoomState(prev => {
      const next = zoomAt(currentOf(prev), fullRef.current, anchor, factor)
      /*
       * Landed back at the whole bench: rest, don't store a full-sized box.
       * The epsilon swallows float drift from a long pinch, so "fingers back
       * together" really is the resting view, exactly.
       */
      const resting = zoomLevelOf(fullRef.current, next) <= 1 + REST_EPSILON
      return { key: keyRef.current, box: resting ? null : next }
    })
  }, [])

  const panByNow = useCallback((dx: number, dy: number) => {
    if (!enabledRef.current) return
    setZoomState(prev => {
      const current = prev.key === keyRef.current ? prev.box : null
      /* Resting: the clamp pins a full-sized box to the bench anyway. */
      if (!current) return prev
      return { key: keyRef.current, box: panBox(current, fullRef.current, dx, dy) }
    })
  }, [])

  const zoomIn = useCallback((anchor?: Point | null) => zoomAtNow(anchor ?? null, ZOOM_STEP), [zoomAtNow])
  const zoomOut = useCallback(
    (anchor?: Point | null) => zoomAtNow(anchor ?? null, 1 / ZOOM_STEP),
    [zoomAtNow],
  )
  const reset = useCallback(() => setZoomState({ key: keyRef.current, box: null }), [])

  const level = box ? zoomLevelOf(full, box) : 1
  return { box, level, zoomed: level > 1, zoomAt: zoomAtNow, panBy: panByNow, zoomIn, zoomOut, reset }
}
