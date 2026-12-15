/// <reference types="node" />
import { describe, expect, it } from 'vitest'
import { readFileSync } from 'node:fs'
import { resolve } from 'node:path'

/*
 * Colour is a token, so contrast is a property of tokens.css, not of any one
 * screen. This file re-reads both theme blocks and checks the pairs the UI
 * actually paints: dim ink carries the level brief, hints and the floating-pin
 * note, so it must clear WCAG AA on the bench, the board and the surface cards
 * in both themes.
 */

/** The Nth `:root` block's body: 0 is the light theme, 1 the dark variant. */
function rootBlock(index: number): string {
  const css = readFileSync(resolve(process.cwd(), 'src/styles/tokens.css'), 'utf8')
  let cursor = -1
  for (let i = 0; i <= index; i++) {
    cursor = css.indexOf(':root', cursor + 1)
    if (cursor === -1) throw new Error(`tokens.css has no :root block #${index}`)
  }
  const start = css.indexOf('{', cursor)
  return css.slice(start + 1, css.indexOf('}', start))
}

function token(block: string, name: string): string {
  const match = new RegExp(`--${name}:\\s*(#[0-9a-fA-F]{6})`).exec(block)
  if (!match) throw new Error(`token --${name} not found in the light :root block`)
  return match[1]
}

/** Every `--name: value;` declaration in a block, comments stripped. */
function declarations(block: string): Map<string, string> {
  const stripped = block.replace(/\/\*[\s\S]*?\*\//g, '')
  const map = new Map<string, string>()
  for (const match of stripped.matchAll(/(--[\w-]+)\s*:\s*([^;]+);/g)) {
    map.set(match[1], match[2].trim())
  }
  /*
   * A custom-property line that did not parse (say, a lost semicolon) must
   * fail loudly here, not silently drop out of the comparison: otherwise a
   * broken edit passes the drift guard while shipping a dead stylesheet.
   */
  for (const line of stripped.split('\n')) {
    const trimmed = line.trim()
    if (!trimmed.startsWith('--')) continue
    const name = trimmed.slice(0, trimmed.indexOf(':'))
    if (!map.has(name)) throw new Error(`unparsed custom property: ${trimmed}`)
  }
  return map
}

/** The body of the `@media (prefers-color-scheme: dark)` fallback block. */
function osFallbackBlock(): string {
  const css = readFileSync(resolve(process.cwd(), 'src/styles/tokens.css'), 'utf8')
  const cursor = css.indexOf('@media (prefers-color-scheme: dark)')
  if (cursor === -1) throw new Error('tokens.css has no prefers-color-scheme fallback block')
  /* The inner :root rule, not the media query's own braces. */
  const inner = css.indexOf(':root', cursor)
  const start = css.indexOf('{', inner)
  return css.slice(start + 1, css.indexOf('}', start))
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

describe('dim-ink token contrast (WCAG AA)', () => {
  for (const [theme, index] of [
    ['light', 0],
    ['dark', 1],
  ] as const) {
    it(`keeps dim ink readable in the ${theme} theme on every surface it paints`, () => {
      const root = rootBlock(index)
      for (const surface of ['lab-bg', 'lab-board', 'lab-surface', 'lab-surface-raised']) {
        expect(contrast(token(root, 'lab-ink-dim'), token(root, surface))).toBeGreaterThanOrEqual(
          4.5,
        )
      }
    })
  }
})

describe('dark-theme duplication', () => {
  it('the OS fallback block cannot drift from the chosen-dark block', () => {
    /*
     * The dark theme exists twice: once for a stored choice
     * (:root[data-theme='dark']) and once for the pre-mount, follow-the-OS
     * paint (@media ... :root:not([data-theme])). CSS cannot share rules
     * between an attribute selector and a media query, so the two blocks are
     * copied by hand. This guard keeps the copies identical: if one is
     * edited, the page would flip colours the moment React mounts, and
     * nothing else would catch it.
     */
    const chosen = declarations(rootBlock(1))
    const fallback = declarations(osFallbackBlock())

    expect(fallback.size).toBe(chosen.size)
    for (const [name, value] of chosen) {
      expect(fallback.get(name)).toBe(value)
    }
  })

  it('the rim glow follows the accent colour in both themes', () => {
    /*
     * Teal is the accent and amber means live/on only. The rim is an
     * interactive-state glow, so its gradient must be built from the accent
     * token's own colour — if someone re-tints the accent, a rim left behind
     * at the old colour is exactly the drift this catches. The bleed is the
     * same story with one more trap: its tint is a hand-copied rgba, so it
     * gets its own check rather than sharing the hex comparison.
     */
    for (const index of [0, 1]) {
      const root = rootBlock(index)
      const accent = token(root, 'lab-accent')
      const rim = /--lab-rim:\s*linear-gradient\(90deg,\s*transparent,\s*(#[0-9a-fA-F]{6})/.exec(
        root,
      )
      if (!rim) throw new Error(`tokens.css root #${index} has no --lab-rim gradient`)
      expect(rim[1].toLowerCase()).toBe(accent.toLowerCase())

      const bleed = /--lab-rim-bleed:\s*[^;]*rgba\(\s*(\d+)\s*,\s*(\d+)\s*,\s*(\d+)\s*,/.exec(
        root,
      )
      if (!bleed) throw new Error(`tokens.css root #${index} has no --lab-rim-bleed tint`)
      const rgb = [1, 3, 5].map(i => parseInt(accent.slice(i, i + 2), 16))
      expect(`${Number(bleed[1])}, ${Number(bleed[2])}, ${Number(bleed[3])}`).toBe(
        `${rgb[0]}, ${rgb[1]}, ${rgb[2]}`,
      )
    }
  })
})
