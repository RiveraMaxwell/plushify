import { describe, expect, it } from 'vitest'
import { keepNewestAuto, MAX_AUTO_SNAPSHOTS_PER_PROJECT, type DocumentSnapshot } from './documentHistory'

function snapshot(projectId: string, capturedAt: string, reason: 'auto' | 'manual'): DocumentSnapshot {
  return { id: `${projectId}::${capturedAt}`, projectId, name: 'x', capturedAt, reason, document: {} as DocumentSnapshot['document'] }
}

describe('keepNewestAuto', () => {
  it('keeps all manual snapshots regardless of age', () => {
    const rows = [snapshot('p', '2026-01-01', 'manual'), snapshot('p', '2026-01-02', 'auto')]
    expect(keepNewestAuto(rows)).toHaveLength(2)
  })
  it('caps auto snapshots per project to the newest MAX', () => {
    const rows = Array.from({ length: MAX_AUTO_SNAPSHOTS_PER_PROJECT + 3 }, (_, index) =>
      snapshot('p', `2026-01-${String(index + 1).padStart(2, '0')}T00:00:00.000Z`, 'auto'))
    const kept = keepNewestAuto(rows)
    expect(kept).toHaveLength(MAX_AUTO_SNAPSHOTS_PER_PROJECT)
    expect(kept.some((row) => row.capturedAt === '2026-01-01T00:00:00.000Z')).toBe(false)
    expect(kept.some((row) => row.capturedAt === '2026-01-13T00:00:00.000Z')).toBe(true)
  })
  it('does not count manual rows against the auto cap', () => {
    const rows = [
      snapshot('p', '2026-01-01', 'manual'),
      ...Array.from({ length: MAX_AUTO_SNAPSHOTS_PER_PROJECT }, (_, index) =>
        snapshot('p', `2026-02-${String(index + 1).padStart(2, '0')}T00:00:00.000Z`, 'auto')),
    ]
    expect(keepNewestAuto(rows)).toHaveLength(MAX_AUTO_SNAPSHOTS_PER_PROJECT + 1)
  })
})
