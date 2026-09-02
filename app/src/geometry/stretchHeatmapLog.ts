// Stretch-heatmap diagnostic log — accumulates structured entries in memory so the user can
// download them as a JSON file and share with the developer for debugging.
// Usage from the browser console:  downloadStretchHeatmapLog()
// or press Ctrl+Shift+D (wired in App.tsx).

type StretchLogEntry = {
  timestamp: string
  type: 'calculate-stretch' | 'seam-rebuild' | 'reproject-piece'
  data: Record<string, unknown>
}

const log: StretchLogEntry[] = []

/** Push a structured entry. */
export function pushLog(type: StretchLogEntry['type'], data: Record<string, unknown>): void {
  log.push({ timestamp: new Date().toISOString(), type, data })
}

/** Download the accumulated log as a JSON file. */
export function downloadLog(): void {
  const blob = new Blob([JSON.stringify(log, null, 2)], { type: 'application/json' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `Stretch_heatmap_${new Date().toISOString().replace(/[:.]/g, '-')}.json`
  a.click()
  URL.revokeObjectURL(url)
}

/** Expose on window for ad-hoc console use. */
if (typeof window !== 'undefined') {
  ;(window as unknown as Record<string, unknown>).downloadStretchHeatmapLog = downloadLog
}

export function getLog(): StretchLogEntry[] { return log }
export function clearLog(): void { log.length = 0 }