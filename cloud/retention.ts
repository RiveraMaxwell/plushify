/**
 * Rolling version window (design §6.6). Pure so the nightly sweep and the upload path share one
 * rule and one test: keep the current version, keep the newest previous one, keep anything inside
 * the window, drop the rest.
 */
export interface RetentionVersion {
  version: number
  createdAt: string
}

export interface RetentionPlan {
  keep: number[]
  drop: number[]
}

export function pruneVersions(versions: RetentionVersion[], currentVersion: number, now: number, retentionDays: number): RetentionPlan {
  const newestFirst = [...versions].sort((left, right) => right.version - left.version)
  const cutoff = now - retentionDays * 86_400_000
  const keep = new Set<number>([currentVersion])
  const previous = newestFirst.find((candidate) => candidate.version !== currentVersion)
  if (previous) keep.add(previous.version)
  for (const candidate of newestFirst) if (Date.parse(candidate.createdAt) >= cutoff) keep.add(candidate.version)
  return {
    keep: newestFirst.filter((candidate) => keep.has(candidate.version)).map((candidate) => candidate.version),
    drop: newestFirst.filter((candidate) => !keep.has(candidate.version)).map((candidate) => candidate.version),
  }
}
