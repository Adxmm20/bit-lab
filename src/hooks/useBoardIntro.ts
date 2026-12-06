import { useCallback, useEffect, useRef, useState } from 'react'
import type { RefObject } from 'react'
import { introFrame } from '../game/intro'
import type { Box, IntroLight } from '../game/intro'

/**
 * Drives the level-start camera.
 *
 * The frame is written straight onto the SVG each animation frame instead of
 * through React: the board can hold a hundred parts, and re-rendering all of
 * them sixty times a second to move a camera is waste. Only the glow changes
 * (three times in the whole move) go through state.
 *
 * The whole move is skipped when the player asked for reduced motion, and
 * without `matchMedia` (jsdom) there is no camera at all: the board is simply
 * ready, which keeps tests free of timers.
 */

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)'

/** Whether this machine should see the opening camera. */
export function introAllowed(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return false
  if (typeof window.requestAnimationFrame !== 'function') return false
  return !window.matchMedia(REDUCED_MOTION).matches
}

type IntroOptions = {
  /** The level asked for an opening camera. */
  enabled: boolean
  /** The resting viewBox: the whole bench. */
  full: Box
  /** The slice the camera settles on: the switches. */
  focus: Box
  svgRef: RefObject<SVGSVGElement | null>
  boardRef: RefObject<HTMLDivElement | null>
  /**
   * The board's real CSS width on a phone, where it is wider than the screen.
   * Undefined when the board already fits, so there is nothing to grow back.
   */
  restWidth?: number
}

export type BoardIntro = {
  /** The camera owns the board: the player cannot edit until it ends or is skipped. */
  active: boolean
  /** What the opening glow covers. */
  light: IntroLight
  /** End the move now and hand the board back. */
  skip: () => void
}

function viewBoxOf(box: Box): string {
  return `${box.x} ${box.y} ${box.w} ${box.h}`
}

export function useBoardIntro({
  enabled,
  full,
  focus,
  svgRef,
  boardRef,
  restWidth,
}: IntroOptions): BoardIntro {
  const allowed = enabled && introAllowed()
  const [active, setActive] = useState(allowed)
  const [light, setLight] = useState<IntroLight>(allowed ? 'all' : 'none')
  const activeRef = useRef(allowed)
  const lightRef = useRef<IntroLight>(allowed ? 'all' : 'none')
  /* The screen-sized width, read once when the board starts growing back. */
  const fitWidth = useRef<number | null>(null)

  const finish = useCallback(() => {
    activeRef.current = false
    lightRef.current = 'none'
    svgRef.current?.setAttribute('viewBox', viewBoxOf(full))
    setLight('none')
    setActive(false)
  }, [full, svgRef])

  const skip = useCallback(() => {
    if (!activeRef.current) return
    finish()
  }, [finish])

  useEffect(() => {
    if (!active) return

    const svg = svgRef.current
    if (!svg) return

    const start = window.performance?.now() ?? Date.now()
    let frame = 0

    const tick = (now: number) => {
      const next = introFrame(now - start, full, focus)
      svg.setAttribute('viewBox', viewBoxOf(next.box))
      if (next.light !== lightRef.current) {
        lightRef.current = next.light
        setLight(next.light)
      }

      /*
       * A phone board is shrunk to the screen for the opening. Growing it back
       * over the exit, rather than at the last frame, keeps the end of the
       * move continuous: the player never sees the bench change size at once.
       */
      const board = boardRef.current
      if (board && restWidth !== undefined && next.settle > 0) {
        if (fitWidth.current === null) fitWidth.current = board.offsetWidth
        const from = fitWidth.current
        if (restWidth > from) {
          board.style.width = `${from + (restWidth - from) * next.settle}px`
        }
      }

      if (!next.active) {
        finish()
        return
      }
      frame = window.requestAnimationFrame(tick)
    }

    frame = window.requestAnimationFrame(tick)
    return () => window.cancelAnimationFrame(frame)
  }, [active, full, focus, svgRef, boardRef, restWidth, finish])

  /* Once the board is at rest its width is min-width's job, not a leftover style. */
  useEffect(() => {
    if (active) return
    boardRef.current?.style.removeProperty('width')
  }, [active, boardRef])

  return { active, light, skip }
}
