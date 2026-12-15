import { act, renderHook } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useBoardZoom } from './useBoardZoom'
import { ZOOM_MAX, ZOOM_STEP } from '../game/zoom'
import type { Box } from '../game/intro'

/**
 * The zoom hook owns the board's viewBox after the opening camera: these
 * tests pin the state a player would notice — the zoom stops at both ends,
 * comes back to exactly the whole bench, resets per level, and does nothing
 * while the opening camera is still playing.
 */

const full: Box = { x: -40, y: -40, w: 800, h: 400 }

describe('useBoardZoom', () => {
  it('zoom in then out returns to resting null', () => {
    const { result } = renderHook(() => useBoardZoom({ full, resetKey: 'l1', enabled: true }))

    act(() => result.current.zoomIn())
    expect(result.current.level).toBeCloseTo(ZOOM_STEP, 5)
    expect(result.current.zoomed).toBe(true)

    act(() => result.current.zoomOut())
    expect(result.current.box).toBeNull()
    expect(result.current.level).toBe(1)
    expect(result.current.zoomed).toBe(false)
  })

  it('mutators are inert while disabled', () => {
    const { result } = renderHook(() => useBoardZoom({ full, resetKey: 'l1', enabled: false }))

    act(() => result.current.zoomIn())
    act(() => result.current.zoomAt({ x: 0, y: 0 }, 2))
    expect(result.current.box).toBeNull()
    expect(result.current.level).toBe(1)
  })

  it('reset clears the box', () => {
    const { result } = renderHook(() => useBoardZoom({ full, resetKey: 'l1', enabled: true }))

    act(() => result.current.zoomAt({ x: 0, y: 0 }, 2))
    act(() => result.current.reset())
    expect(result.current.box).toBeNull()
  })

  it('changing resetKey resets the zoom', () => {
    const { result, rerender } = renderHook(
      ({ key }: { key: string }) => useBoardZoom({ full, resetKey: key, enabled: true }),
      { initialProps: { key: 'l1' } },
    )

    act(() => result.current.zoomIn())
    rerender({ key: 'l2' })
    expect(result.current.box).toBeNull()
    expect(result.current.level).toBe(1)
  })

  it('zoomAt with a null anchor uses the centre', () => {
    const { result } = renderHook(() => useBoardZoom({ full, resetKey: 'l1', enabled: true }))

    act(() => result.current.zoomAt(null, 2))
    expect(result.current.box!.x + result.current.box!.w / 2).toBeCloseTo(full.x + full.w / 2, 5)
    expect(result.current.box!.y + result.current.box!.h / 2).toBeCloseTo(full.y + full.h / 2, 5)
  })

  it('never exceeds ZOOM_MAX', () => {
    const { result } = renderHook(() => useBoardZoom({ full, resetKey: 'l1', enabled: true }))

    for (let i = 0; i < 10; i++) act(() => result.current.zoomIn())
    expect(result.current.level).toBe(ZOOM_MAX)
  })

  it('keeps mutator identities stable', () => {
    const { result, rerender } = renderHook(
      ({ key }: { key: string }) => useBoardZoom({ full, resetKey: key, enabled: true }),
      { initialProps: { key: 'l1' } },
    )
    const { zoomIn, zoomOut, reset, zoomAt: zoomAtFn, panBy } = result.current

    act(() => zoomIn())
    rerender({ key: 'l1' })

    expect(result.current.zoomIn).toBe(zoomIn)
    expect(result.current.zoomOut).toBe(zoomOut)
    expect(result.current.reset).toBe(reset)
    expect(result.current.zoomAt).toBe(zoomAtFn)
    expect(result.current.panBy).toBe(panBy)
  })

  it('enabled changes without a resetKey change keep the zoom', () => {
    const { result, rerender } = renderHook(
      ({ enabled }: { enabled: boolean }) => useBoardZoom({ full, resetKey: 'l1', enabled }),
      { initialProps: { enabled: true } },
    )

    act(() => result.current.zoomIn())
    rerender({ enabled: false })
    expect(result.current.zoomed).toBe(true)
  })

  it('a burst of mutator calls compounds instead of replacing', () => {
    const { result } = renderHook(() => useBoardZoom({ full, resetKey: 'l1', enabled: true }))

    /*
     * A real pinch fires many moves per frame; each must build on the last
     * one's result, or the view under-zooms behind the fingers.
     */
    act(() => {
      result.current.zoomAt(null, 1.2)
      result.current.zoomAt(null, 1.2)
      result.current.zoomAt(null, 1.2)
    })
    expect(result.current.level).toBeCloseTo(1.2 ** 3, 5)
  })

  it('panBy slides the window and keeps the zoom level', () => {
    const { result } = renderHook(() => useBoardZoom({ full, resetKey: 'l1', enabled: true }))

    act(() => result.current.zoomAt(null, 2))
    const before = { ...result.current.box! }

    act(() => result.current.panBy(30, 0))
    expect(result.current.box!.x).toBeCloseTo(before.x - 30, 5)
    expect(result.current.box!.w).toBeCloseTo(before.w, 5)
    expect(result.current.level).toBeCloseTo(2, 5)
  })

  it('panBy at rest is a no-op', () => {
    const { result } = renderHook(() => useBoardZoom({ full, resetKey: 'l1', enabled: true }))

    act(() => result.current.panBy(30, 0))
    expect(result.current.box).toBeNull()
    expect(result.current.level).toBe(1)
  })

  it('panBy is inert while the opening camera plays', () => {
    const { result, rerender } = renderHook(
      ({ enabled }: { enabled: boolean }) => useBoardZoom({ full, resetKey: 'l1', enabled }),
      { initialProps: { enabled: true } },
    )

    act(() => result.current.zoomAt(null, 2))
    const before = { ...result.current.box! }
    rerender({ enabled: false })

    act(() => result.current.panBy(30, 0))
    expect(result.current.box).toEqual(before)
  })
})
