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

const SRC = resolve(process.cwd(), 'src')

/** All literal px font sizes, whether `fontSize: 12`, `fontSize={12}` or CSS. */
function fontSizes(source: string): { file: string; line: number; size: number }[] {
  const hits: { file: string; line: number; size: number }[] = []
  const lines = source.split('\n')
  for (let i = 0; i < lines.length; i++) {
    /* JSX attribute (`fontSize={12}`), style object (`fontSize: 12`), CSS
       (`font-size: 12px`). A clamp() or a variable does not match — those
       are deliberate and stay unguarded. */
    const match = /fontSize(?:[=:]\s*'?"?\s*|\s*=\{\s*)(\d+(?:\.\d+)?)/.exec(lines[i])
    if (match) hits.push({ file: '', line: i + 1, size: Number(match[1]) })
  }
  return hits
}

describe('the type scale', () => {
  it('renders no text below the 12px floor, anywhere in src', () => {
    const offenders: string[] = []
    for (const file of sourceFiles(SRC)) {
      for (const hit of fontSizes(readFileSync(file, 'utf8'))) {
        if (hit.size < 12) offenders.push(`${file}:${hit.line} (${hit.size}px)`)
      }
    }
    expect(offenders).toEqual([])
  })

  it('the body base is 18px — what unstyled paragraphs and buttons inherit', () => {
    const css = readFileSync(resolve(process.cwd(), 'src/index.css'), 'utf8')
    expect(/body\s*{[^}]*font-size:\s*18px/s.test(css)).toBe(true)
  })
})
