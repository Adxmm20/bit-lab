import type { LevelResult } from './scoring'

export type Progress = {
  version: 1
  levels: Record<string, { stars: number; bestGates: number }>
}

export const PROGRESS_KEY = 'bit-lab-progress'

function emptyProgress(): Progress {
  return { version: 1, levels: {} }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function finiteNumber(value: unknown, fallback: number): number {
  return typeof value === 'number' && Number.isFinite(value) ? value : fallback
}

/**
 * Read progress defensively. Corrupt JSON, an unknown schema version, or a
 * storage implementation that throws all degrade to a clean empty file rather
 * than breaking the level screen.
 */
export function loadProgress(storage: Storage): Progress {
  try {
    const raw = storage.getItem(PROGRESS_KEY)
    if (!raw) return emptyProgress()

    const parsed: unknown = JSON.parse(raw)
    if (!isRecord(parsed) || parsed.version !== 1) return emptyProgress()

    const levels: Progress['levels'] = {}
    const source = isRecord(parsed.levels) ? parsed.levels : {}
    for (const [id, entry] of Object.entries(source)) {
      if (!isRecord(entry)) continue
      const stars = Math.min(3, Math.max(0, Math.round(finiteNumber(entry.stars, 0))))
      const bestGates = Math.max(0, Math.floor(finiteNumber(entry.bestGates, 0)))
      levels[id] = { stars, bestGates }
    }

    return { version: 1, levels }
  } catch {
    return emptyProgress()
  }
}

export function saveProgress(storage: Storage, progress: Progress): void {
  try {
    storage.setItem(PROGRESS_KEY, JSON.stringify(progress))
  } catch {
    // Private-mode storage and quota failures must never break play.
  }
}

/** Keep the best of both runs: more stars, fewer gates. */
export function mergeResult(progress: Progress, result: LevelResult): Progress {
  /* An unsolved attempt must never appear on the level map as progress. */
  if (!result.solved) return progress

  const previous = progress.levels[result.levelId]
  const stars = Math.max(previous?.stars ?? 0, result.stars)
  const bestGates = previous ? Math.min(previous.bestGates, result.gates) : result.gates

  return {
    version: 1,
    levels: {
      ...progress.levels,
      [result.levelId]: { stars, bestGates },
    },
  }
}

/**
 * The only place that reaches for the browser's storage. Components receive a
 * `Storage` argument instead, which keeps their tests pure and injectable.
 */
export function getBrowserStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.localStorage : null
  } catch {
    return null
  }
}
