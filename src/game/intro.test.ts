import { describe, expect, it } from 'vitest'
import { INTRO_TIMING, INTRO_TOTAL_MS, focusBox, introFrame, lerpBox } from './intro'
import type { Box } from './intro'

/**
 * The opening camera. These tests pin the two things a player would notice:
 * every switch is inside the frame it settles on, and the frame returns to the
 * whole board before the player is allowed to touch it.
 */

const full: Box = { x: -40, y: -40, w: 720, h: 400 }

/** One switch column: a 48-wide body at x=40, centred on y=112. */
const singleSwitch = { left: 40, top: 100, right: 88, bottom: 124 }

/** Level 8's eight switches: one tall column down the left edge. */
const eightSwitches = { left: 40, top: 60, right: 88, bottom: 340 }

describe('focusBox', () => {
  it('keeps the board aspect ratio', () => {
    const box = focusBox(full, singleSwitch, 2.6)

    expect(box.w / box.h).toBeCloseTo(full.w / full.h, 10)
  })

  it('frames the whole switch column', () => {
    const box = focusBox(full, singleSwitch, 2.6)

    expect(box.x).toBeLessThanOrEqual(singleSwitch.left)
    expect(box.x + box.w).toBeGreaterThanOrEqual(singleSwitch.right)
    expect(box.y).toBeLessThanOrEqual(singleSwitch.top)
    expect(box.y + box.h).toBeGreaterThanOrEqual(singleSwitch.bottom)
  })

  it('stays inside the board, padding included', () => {
    const box = focusBox(full, singleSwitch, 2.6)

    expect(box.x).toBeGreaterThanOrEqual(full.x)
    expect(box.y).toBeGreaterThanOrEqual(full.y)
    expect(box.x + box.w).toBeLessThanOrEqual(full.x + full.w + 1e-9)
    expect(box.y + box.h).toBeLessThanOrEqual(full.y + full.h + 1e-9)
  })

  it('never zooms further than asked', () => {
    const box = focusBox(full, singleSwitch, 2.6)

    expect(box.w).toBeGreaterThanOrEqual(full.w / 2.6 - 1e-9)
  })

  it('pulls back far enough to hold a dense switch column', () => {
    const box = focusBox(full, eightSwitches, 2.6)

    expect(box.y).toBeLessThanOrEqual(eightSwitches.top)
    expect(box.y + box.h).toBeGreaterThanOrEqual(eightSwitches.bottom)
    /* Eight switches need most of the board's height, so the zoom is gentle. */
    expect(box.w).toBeGreaterThan(full.w / 1.2)
  })

  it('never zooms out past the whole board', () => {
    const box = focusBox(full, { left: 0, top: 0, right: full.w, bottom: full.h }, 2.6)

    expect(box).toEqual(full)
  })
})

describe('lerpBox', () => {
  it('returns the ends exactly', () => {
    const other: Box = { x: 0, y: 0, w: 100, h: 50 }

    expect(lerpBox(full, other, 0)).toEqual(full)
    expect(lerpBox(full, other, 1)).toEqual(other)
  })

  it('clamps outside 0..1', () => {
    const other: Box = { x: 0, y: 0, w: 100, h: 50 }

    expect(lerpBox(full, other, -2)).toEqual(full)
    expect(lerpBox(full, other, 2)).toEqual(other)
  })
})

describe('introFrame', () => {
  const focus = focusBox(full, singleSwitch, 2.6)

  it('opens on the whole board with everything lit', () => {
    const frame = introFrame(0, full, focus)

    expect(frame).toEqual({ box: full, light: 'all', active: true, settle: 0 })
  })

  it('zooms in on the switches while everything else dims', () => {
    const frame = introFrame(INTRO_TOTAL_MS * 0.45, full, focus)

    expect(frame.light).toBe('focus')
    expect(frame.active).toBe(true)
    expect(frame.box.w).toBeLessThan(full.w)
  })

  it('settles on the switch frame and holds it', () => {
    const frame = introFrame(INTRO_TOTAL_MS * 0.7, full, focus)

    expect(frame.box).toEqual(focus)
    expect(frame.light).toBe('focus')
  })

  it('hands the board back on the whole view with no spotlight', () => {
    expect(introFrame(INTRO_TOTAL_MS - 1, full, focus).light).toBe('none')
    expect(introFrame(INTRO_TOTAL_MS, full, focus)).toEqual({
      box: full,
      light: 'none',
      active: false,
      settle: 1,
    })
  })

  it('grows a shrunken board back only on the way out', () => {
    expect(introFrame(INTRO_TOTAL_MS * 0.7, full, focus).settle).toBe(0)

    const halfwayOut = introFrame(INTRO_TOTAL_MS - INTRO_TIMING.exit / 2, full, focus).settle
    expect(halfwayOut).toBeCloseTo(0.5, 5)
  })

  it('treats a negative clock as the start', () => {
    expect(introFrame(-500, full, focus).box).toEqual(full)
  })
})
