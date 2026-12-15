import { describe, expect, it } from 'vitest'
import { ZOOM_MAX, clampZoomBox, panBox, zoomAt, zoomLevelOf } from './zoom'
import type { Box } from './intro'

/**
 * Zoom is magnification, never bench space: these tests pin what a player
 * would notice — the spot under the cursor stays put, the view never leaves
 * the bench, and the zoom stops at both ends.
 */

const full: Box = { x: -40, y: -40, w: 800, h: 400 }

describe('zoomAt', () => {
  it('holds the anchor fixed while scaling', () => {
    const anchor = { x: 100, y: 50 }
    const next = zoomAt(full, full, anchor, 2)

    expect(next.w).toBe(400)
    expect(next.h).toBe(200)
    /* The anchor keeps its relative spot: (100 + 40) / 800 = 0.175. */
    expect(next.x).toBeCloseTo(100 - 0.175 * 400, 5)
    expect(anchor.x).toBeGreaterThanOrEqual(next.x)
    expect(anchor.x).toBeLessThanOrEqual(next.x + next.w)
  })

  it('a null anchor zooms around the box centre', () => {
    const next = zoomAt(full, full, null, 2)

    expect(next.x + next.w / 2).toBeCloseTo(full.x + full.w / 2, 5)
    expect(next.y + next.h / 2).toBeCloseTo(full.y + full.h / 2, 5)
  })

  it('clamps at ZOOM_MAX', () => {
    const once = zoomAt(full, full, { x: 0, y: 0 }, 10)
    const twice = zoomAt(once, full, { x: 0, y: 0 }, 10)

    expect(twice.w).toBe(full.w / ZOOM_MAX)
    expect(zoomLevelOf(full, twice)).toBe(ZOOM_MAX)
  })

  it('clamps at 1x: zooming out at rest returns the full box', () => {
    expect(zoomAt(full, full, { x: 0, y: 0 }, 0.5)).toEqual(full)
  })

  it('ignores non-finite or non-positive factors', () => {
    for (const factor of [0, -2, Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(zoomAt(full, full, { x: 0, y: 0 }, factor)).toEqual(full)
    }
  })
})

describe('clampZoomBox', () => {
  it('clamps pan so the box stays inside the bench', () => {
    const runaway: Box = { x: -500, y: 900, w: 400, h: 200 }
    const next = clampZoomBox(runaway, full)

    expect(next.x).toBe(full.x)
    expect(next.y).toBe(full.y + full.h - next.h)
  })

  it('keeps the full box exactly', () => {
    expect(clampZoomBox(full, full)).toEqual(full)
  })
})

describe('panBox', () => {
  /* A centred 2x window: x in [-40, 360] for this bench. */
  const half: Box = { x: 160, y: 80, w: 400, h: 200 }

  it('slides the window opposite the fingers, size untouched', () => {
    const next = panBox(half, full, 50, 10)

    expect(next.x).toBeCloseTo(110, 5)
    expect(next.y).toBeCloseTo(70, 5)
    expect(next.w).toBe(400)
    expect(next.h).toBe(200)
  })

  it('clamps at the bench edge, never leaving the board', () => {
    const next = panBox(half, full, -10000, 0)

    expect(next.x).toBe(full.x + full.w - next.w)
  })

  it('panning at rest cannot move the full box', () => {
    expect(panBox(full, full, 50, 50)).toEqual(full)
  })

  it('ignores non-finite deltas', () => {
    for (const d of [Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(panBox(half, full, d, 0)).toEqual(half)
      expect(panBox(half, full, 0, d)).toEqual(half)
    }
  })
})

describe('zoomLevelOf', () => {
  it('reads the level off any box', () => {
    expect(zoomLevelOf(full, { ...full, w: full.w / 3, h: full.h / 3 })).toBe(3)
    expect(zoomLevelOf(full, full)).toBe(1)
  })
})
