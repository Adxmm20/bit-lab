import { describe, expect, it } from 'vitest'
import type { GateKind } from '../engine/types'
import { gateInfo } from './gateInfo'

/**
 * The `?` on a palette button: what the player reads when they ask what a
 * gate does. The words are hand-written; the truth table is not — it is
 * computed from the engine's own gate function, so the card can never
 * disagree with the simulation the player is staring at.
 */

const ALL: GateKind[] = ['NOT', 'AND', 'OR', 'XOR', 'NAND', 'NOR']

describe('gateInfo', () => {
  it('explains every gate kind a palette can offer', () => {
    for (const kind of ALL) {
      const info = gateInfo(kind)
      expect(info, kind).not.toBeNull()
      expect(info?.body, kind).toMatch(/\./)
      expect(info?.columns.length, kind).toBeGreaterThanOrEqual(2)
      expect(info?.rows.length, kind).toBe(2 ** (info!.columns.length - 1))
    }
  })

  it('each truth table agrees with the engine, row by row', () => {
    /* Hand-checked expectations: if applyGate ever changes, the card must
       change with it — this pins the wiring, not restates it. */
    const last = (kind: GateKind) => gateInfo(kind)!.rows.map(r => r[r.length - 1])

    expect(last('NOT')).toEqual([1, 0])
    expect(last('AND')).toEqual([0, 0, 0, 1])
    expect(last('OR')).toEqual([0, 1, 1, 1])
    expect(last('XOR')).toEqual([0, 1, 1, 0])
    expect(last('NAND')).toEqual([1, 1, 1, 0])
    expect(last('NOR')).toEqual([1, 0, 0, 0])
  })

  it('never speaks engine jargon at the player', () => {
    const banned = /\b(node|edge|graph|instance|component|state|combinational|boolean)\b/i
    for (const kind of ALL) {
      expect(gateInfo(kind)!.body, kind).not.toMatch(banned)
    }
  })
})
