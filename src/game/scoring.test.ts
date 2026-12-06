import { describe, it, expect } from 'vitest'
import { starsFor, resultFor } from './scoring'
import type { LevelResult } from './scoring'
import { evaluateSpec } from '../engine/truth'
import { l1 } from './levels/01-light-it-up'
import { l2 } from './levels/02-inverter'
import type { Circuit } from '../engine/types'

describe('starsFor', () => {
  it('awards 3 stars only with both conditions', () => {
    expect(starsFor({ withinPar: true, hintFree: true })).toBe(3)
    expect(starsFor({ withinPar: true, hintFree: false })).toBe(2)
    expect(starsFor({ withinPar: false, hintFree: true })).toBe(2)
    expect(starsFor({ withinPar: false, hintFree: false })).toBe(1)
  })
})

describe('resultFor', () => {
  it('records a perfect solve: solved, within par, hint-free, 3 stars', () => {
    const spec = evaluateSpec(l2.reference, l2.spec)
    expect(resultFor(l2, l2.reference, spec, false)).toEqual({
      levelId: 'the-inverter',
      solved: true,
      withinPar: true,
      hintFree: true,
      stars: 3,
      gates: 1,
    } satisfies LevelResult)
  })

  it('drops to 2 stars when a hint was used', () => {
    const spec = evaluateSpec(l2.reference, l2.spec)
    expect(resultFor(l2, l2.reference, spec, true).stars).toBe(2)
  })

  it('drops to 2 stars when the gate budget is exceeded', () => {
    const extra = [...l2.reference.nodes, { id: 'spare', kind: 'gate' as const, gate: 'NOT' as const, x: 24, y: 24 }]
    const circuit: Circuit = { nodes: extra, wires: l2.reference.wires }
    const spec = evaluateSpec(circuit, l2.spec)

    const result = resultFor(l2, circuit, spec, false)

    expect(result.solved).toBe(true)
    expect(result.withinPar).toBe(false)
    expect(result.stars).toBe(2)
    expect(result.gates).toBe(2)
  })

  it('records an unsolved attempt as unsolved with its real gate count and no stars', () => {
    const spec = evaluateSpec({ nodes: [], wires: [] }, l1.spec)
    const result = resultFor(l1, { nodes: [], wires: [] }, spec, false)

    expect(result.solved).toBe(false)
    expect(result.gates).toBe(0)
    expect(result.stars).toBe(0)
  })
})
