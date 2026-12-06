import { describe, expect, it } from 'vitest'
import { edgeScrollVelocity, findScrollContainer } from './edgeScroll'

const rect = { left: 0, top: 0, right: 1000, bottom: 800 }

describe('edgeScrollVelocity', () => {
  it('does not scroll in the middle', () => {
    expect(edgeScrollVelocity({ x: 500, y: 400 }, rect, 60, 14)).toEqual({ vx: 0, vy: 0 })
  })

  it('scrolls left when near the left edge', () => {
    expect(edgeScrollVelocity({ x: 10, y: 400 }, rect, 60, 14).vx).toBeLessThan(0)
  })

  it('scrolls right when near the right edge', () => {
    expect(edgeScrollVelocity({ x: 995, y: 400 }, rect, 60, 14).vx).toBeGreaterThan(0)
  })

  it('scrolls faster the closer the pointer is to the edge', () => {
    const near = Math.abs(edgeScrollVelocity({ x: 55, y: 400 }, rect, 60, 14).vx)
    const closer = Math.abs(edgeScrollVelocity({ x: 2, y: 400 }, rect, 60, 14).vx)
    expect(closer).toBeGreaterThan(near)
  })

  it('never exceeds maxSpeed', () => {
    expect(Math.abs(edgeScrollVelocity({ x: 0, y: 0 }, rect, 60, 14).vx)).toBeLessThanOrEqual(14)
  })

  it('handles both axes at once', () => {
    const v = edgeScrollVelocity({ x: 2, y: 2 }, rect, 60, 14)
    expect(v.vx).toBeLessThan(0)
    expect(v.vy).toBeLessThan(0)
  })

  it('ignores a pointer outside the rect', () => {
    expect(edgeScrollVelocity({ x: -50, y: 400 }, rect, 60, 14)).toEqual({ vx: 0, vy: 0 })
  })

  it('stops scrolling once the pointer is back in the middle of a band axis', () => {
    /* Near the left edge but vertically centred: only the horizontal axis moves. */
    const v = edgeScrollVelocity({ x: 10, y: 400 }, rect, 60, 14)
    expect(v.vx).toBeLessThan(0)
    expect(v.vy).toBe(0)
  })

  it('reaches full speed on the edge itself', () => {
    expect(edgeScrollVelocity({ x: 1000, y: 400 }, rect, 60, 14).vx).toBe(14)
  })
})

describe('findScrollContainer', () => {
  /** jsdom has no layout, so the scroll size has to be declared by hand. */
  function withScrollSize(
    el: HTMLElement,
    size: { scrollWidth: number; clientWidth: number; scrollHeight: number; clientHeight: number },
  ) {
    for (const [key, value] of Object.entries(size)) {
      Object.defineProperty(el, key, { configurable: true, value })
    }
  }

  it('returns the nearest ancestor that overflows in a scrollable axis', () => {
    const outer = document.createElement('div')
    const inner = document.createElement('div')
    outer.appendChild(inner)
    document.body.appendChild(outer)

    outer.style.overflowX = 'auto'
    withScrollSize(outer, {
      scrollWidth: 1200,
      clientWidth: 400,
      scrollHeight: 400,
      clientHeight: 400,
    })

    expect(findScrollContainer(inner)).toBe(outer)
    outer.remove()
  })

  it('skips an ancestor that is scrollable in style but has nothing to scroll', () => {
    const outer = document.createElement('div')
    const middle = document.createElement('div')
    const inner = document.createElement('div')
    outer.appendChild(middle)
    middle.appendChild(inner)
    document.body.appendChild(outer)

    middle.style.overflowY = 'scroll'
    withScrollSize(middle, {
      scrollWidth: 100,
      clientWidth: 100,
      scrollHeight: 100,
      clientHeight: 100,
    })
    outer.style.overflowX = 'auto'
    withScrollSize(outer, {
      scrollWidth: 1200,
      clientWidth: 400,
      scrollHeight: 400,
      clientHeight: 400,
    })

    expect(findScrollContainer(inner)).toBe(outer)
    outer.remove()
  })

  it('falls back to the document scroller when no ancestor scrolls', () => {
    const lonely = document.createElement('div')
    document.body.appendChild(lonely)

    /* jsdom does not implement `scrollingElement`; browsers do, and it is <html>. */
    expect(findScrollContainer(lonely)).toBe(document.scrollingElement ?? document.documentElement)
    lonely.remove()
  })
})
