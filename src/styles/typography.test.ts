/// <reference types="node" />
import { describe, expect, it } from 'vitest'
import { readFileSync, readdirSync, statSync } from 'node:fs'
import { join, resolve } from 'node:path'

/*
 * Text is a scale, not a pile of local decisions: the player asked for a
 * bigger app and the answer was "+2px everywhere", which set a new floor —
 * nothing renders below 12px, and the body base (what unstyled paragraphs
 * and buttons inherit) is 18px. This guard re-reads the source so neither
 * can quietly drift back.
 */

/** Every .tsx / .css file under src/, tests excluded (they assert, not style). */
function sourceFiles(dir: string): string[] {
  const out: string[] = []
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry)
    if (statSync(full).isDirectory()) {
      out.push(...sourceFiles(full))
      continue
    }
    if (/\.(tsx|css)$/.test(entry) && !/\.test\./.test(entry)) out.push(full)
  }
  return out
}

/**
 * The px font sizes one source line declares, in any syntax the codebase
 * uses. A size must be a bare literal: a style object (`fontSize: 13`),
 * a JSX attribute (`fontSize={13}`), a ternary of literals
 * (`fontSize: dense ? 12 : 14`) or CSS (`font-size: 13px`). Unit-bearing
 * values — '0.9em', clamp(52px, 11vw, 88px) — are deliberate escapes and
 * are not collected, so they cannot false-positive.
 */
export function sizesOnLine(line: string): number[] {
  const sizes: number[] = []

  /* CSS: `font-size: 13px`. */
  for (const css of line.matchAll(/font-size:\s*(\d+(?:\.\d+)?)px/g)) {
    sizes.push(Number(css[1]))
  }

  /* JS: `fontSize`, as a style key or a JSX attribute. Only the value
     expression is scanned (up to the first comma, brace or end of line),
     so a neighbouring property's numbers never leak in. */
  for (const js of line.matchAll(/fontSize\s*[:=]\s*/g)) {
    const rest = line.slice(js.index + js[0].length)
    const value = rest.split(/[},]/)[0]
    /* A bare number: not glued to a unit or an identifier (that is 52px,
       11vw, 0.9em — escapes), not part of a longer token or a decimal
       that itself carries a unit. */
    for (const bare of value.matchAll(/(?<![\w.])(\d+(?:\.\d+)?)(?![\w%.])/g)) {
      sizes.push(Number(bare[1]))
    }
  }

  return sizes
}

const SRC = resolve(process.cwd(), 'src')

describe('the sizesOnLine reader', () => {
  it('collects every numeric literal a fontSize line declares', () => {
    expect(sizesOnLine('    fontSize: 13,')).toEqual([13])
    expect(sizesOnLine('        fontSize={12}')).toEqual([12])
    expect(sizesOnLine('  fontSize: dense ? 12 : 14,')).toEqual([12, 14])
    expect(sizesOnLine('fontSize={bodyH >= 36 ? 20 : 15}')).toEqual([36, 20, 15])
    expect(sizesOnLine('  font-size: 13px;')).toEqual([13])
  })

  it('leaves deliberate escapes alone', () => {
    expect(sizesOnLine("fontSize: 'clamp(52px, 11vw, 88px)'")).toEqual([])
    expect(sizesOnLine("fontSize: '0.9em'")).toEqual([])
    expect(sizesOnLine('fontSize: 15, padding: 8')).toEqual([15])
  })
})

describe('the type scale', () => {
  it('renders no text below the 12px floor, anywhere in src', () => {
    const offenders: string[] = []
    for (const file of sourceFiles(SRC)) {
      const lines = readFileSync(file, 'utf8').split('\n')
      for (let i = 0; i < lines.length; i++) {
        for (const size of sizesOnLine(lines[i])) {
          if (size < 12) offenders.push(`${file}:${i + 1} (${size}px)`)
        }
      }
    }
    expect(offenders).toEqual([])
  })

  it('the body base is 18px — what unstyled paragraphs and buttons inherit', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8')
    expect(/body\s*{[^}]*font-size:\s*18px/s.test(css)).toBe(true)
  })
})
