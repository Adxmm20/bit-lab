// Sanctioned DOM adapter for the game layer: only the scroll-container lookup
// in this file touches the document; the velocity maths stays pure.
/**
 * Edge scrolling: hold a dragged part near the edge of the board's viewport and
 * the board scrolls underneath it.
 *
 * The velocity maths is pure arithmetic so it can be tested without a browser;
 * only `findScrollContainer` touches the DOM.
 */

export type EdgeRect = {
  left: number
  top: number
  right: number
  bottom: number
}

export type EdgeVelocity = {
  vx: number
  vy: number
}

/**
 * Scroll velocity for a pointer at `pointer`, inside the visible `rect`.
 *
 * Each axis is independent: within `threshold` of an edge, speed ramps linearly
 * from zero at the inner edge of the band to `maxSpeed` on the edge itself,
 * signed toward that edge. Outside the band, and for a pointer outside the
 * rect entirely, the axis is still.
 */
export function edgeScrollVelocity(
  pointer: { x: number; y: number },
  rect: EdgeRect,
  threshold: number,
  maxSpeed: number,
): EdgeVelocity {
  const inside =
    pointer.x >= rect.left &&
    pointer.x <= rect.right &&
    pointer.y >= rect.top &&
    pointer.y <= rect.bottom
  if (!inside || threshold <= 0) return { vx: 0, vy: 0 }

  return {
    vx: axisVelocity(pointer.x - rect.left, rect.right - pointer.x, threshold, maxSpeed),
    vy: axisVelocity(pointer.y - rect.top, rect.bottom - pointer.y, threshold, maxSpeed),
  }
}

/** One axis: `before`/`after` are the distances to the two edges of the band. */
function axisVelocity(before: number, after: number, threshold: number, maxSpeed: number): number {
  /* Whichever edge is closer owns the axis; ties are still (no direction). */
  if (before === after) return 0
  if (before >= threshold && after >= threshold) return 0
  const distance = Math.min(before, after)
  const strength = 1 - Math.max(0, distance) / threshold
  const speed = Math.min(maxSpeed, maxSpeed * strength)
  return before < after ? -speed : speed
}

/** The CSS overflow values that actually let an element scroll by script. */
const SCROLLABLE = /^(auto|scroll|overlay)$/

/**
 * The nearest ancestor of `el` that can scroll in either axis.
 *
 * "Can scroll" means both that its overflow allows it and that its content is
 * actually larger than its viewport: a `overflow: hidden` board wrapper, or an
 * `overflow: auto` box with nothing to scroll, must not swallow the gesture.
 * With no such ancestor the document scroller is the answer, so vertical edge
 * motion still works on a tall board in a normal page.
 */
export function findScrollContainer(el: HTMLElement | null): HTMLElement | null {
  let node: HTMLElement | null = el

  while (node) {
    if (typeof window !== 'undefined' && typeof window.getComputedStyle === 'function') {
      const style = window.getComputedStyle(node)
      const canX = SCROLLABLE.test(style.overflowX)
      const canY = SCROLLABLE.test(style.overflowY)
      if ((canX && node.scrollWidth > node.clientWidth) || (canY && node.scrollHeight > node.clientHeight)) {
        return node
      }
    }
    node = node.parentElement
  }

  if (typeof document === 'undefined') return null
  return (document.scrollingElement as HTMLElement | null) ?? document.documentElement
}
