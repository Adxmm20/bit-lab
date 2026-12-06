import { useEffect, useState } from 'react'

/** The three layouts the game ships: phone, tablet and desktop. */
export type Viewport = 'phone' | 'tablet' | 'desktop'

const DESKTOP_QUERY = '(min-width: 1024px)'
const TABLET_QUERY = '(min-width: 768px)'

/** Read the viewport from `matchMedia`. Without it (jsdom), assume desktop. */
function readViewport(): Viewport {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return 'desktop'
  }
  if (window.matchMedia(DESKTOP_QUERY).matches) return 'desktop'
  if (window.matchMedia(TABLET_QUERY).matches) return 'tablet'
  return 'phone'
}

/**
 * The current layout bucket, kept in sync as the window is resized.
 *
 * Widths come from `matchMedia`, not a resize listener, so the browser decides
 * what "desktop" means and the hook works with any zoom level.
 */
export function useViewport(): Viewport {
  const [viewport, setViewport] = useState<Viewport>(readViewport)

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return

    const desktop = window.matchMedia(DESKTOP_QUERY)
    const tablet = window.matchMedia(TABLET_QUERY)
    const update = () => setViewport(readViewport())

    desktop.addEventListener('change', update)
    tablet.addEventListener('change', update)
    update()

    return () => {
      desktop.removeEventListener('change', update)
      tablet.removeEventListener('change', update)
    }
  }, [])

  return viewport
}
