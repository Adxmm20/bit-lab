/// <reference types="node" />
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

/*
 * Colour is a token, so contrast is a property of tokens.css, not of any one
 * screen. This file re-reads the light `:root` block and checks the pairs the
 * UI actually paints: dim ink on the page background and on the white surface
 * cards. The dark variant is measured separately once it gains a failing pair.
 */

/** The light `:root` block, before the dark media query redefines anything. */
function lightRoot(): string {
  const css = readFileSync(resolve(process.cwd(), 'src/styles/tokens.css'), 'utf8')
  const rootStart = css.indexOf('{', css.indexOf(':root'))
  const rootEnd = css.indexOf('}', rootStart)
  return css.slice(rootStart + 1, rootEnd)
}

function token(block: string, name: string): string {
  const match = new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(block)
  if (!match) throw new Error(`token --${name} not found in the light :root block`)
  return match[1]
}

function channel(value: number): number {
  const c = value / 255
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4
}

function luminance(hex: string): number {
  const n = hex.replace('#', '')
  const [r, g, b] = [0, 2, 4].map(i => parseInt(n.slice(i, i + 2), 16))
  return 0.2126 * channel(r) + 0.7152 * channel(g) + 0.0722 * channel(b)
}

function contrast(a: string, b: string): number {
  const [light, dark] = [luminance(a), luminance(b)].sort((x, y) => y - x)
  return (light + 0.05) / (dark + 0.05)
}

describe('light-theme token contrast (WCAG AA)', () => {
  it('keeps dim ink readable on the page background', () => {
    const root = lightRoot()
    expect(contrast(token(root, 'lab-ink-dim'), token(root, 'lab-bg'))).toBeGreaterThanOrEqual(4.5)
  })

  it('keeps dim ink readable on the white surface cards', () => {
    const root = lightRoot()
    expect(contrast(token(root, 'lab-ink-dim'), token(root, 'lab-surface'))).toBeGreaterThanOrEqual(
      4.5,
    )
  })
})
