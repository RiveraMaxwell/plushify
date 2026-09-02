// @ts-nocheck
//
// ============================================================================
//  STRETCH HEATMAP — VERSION 2 (per-piece area balance)
//  Archived reference. Not compiled; not part of the app build.
//  Preserved before the "low-stretch UV map" (archived CV metric) replacement.
// ----------------------------------------------------------------------------
//  Source (as of archiving):
//    app/src/geometry/obj.ts:45-55   — ImportDiagnostics['stretch']['areaBalance'] type
//    app/src/geometry/obj.ts:358-399 — calculateAreaBalance (docblock + body)
//    app/src/geometry/obj.ts:401-406 — median helper
//    app/src/App.tsx:427, 429, 431   — displayedQuality(v2) / inspectedFace(v2) / inspectedBalance
//    app/src/App.tsx:433            — v2 ViewportTool (one long line; see file)
//  NOTE: calculateAreaBalance is invoked at the end of calculateStretch() (see version1_code)
//        and its result is returned as `stretch.areaBalance`. It reuses the `weightedScore` and
//        `cleanScore` closures defined inside calculateStretch.
// ============================================================================

// --- app/src/geometry/obj.ts:45-55 (type) ------------------------------------
export interface AreaBalanceV2 {
  perFace: number[]
  score: number
  worstFace: number
  pieceCount: number
}

// --- app/src/geometry/obj.ts:358-399 (calculateAreaBalance) -----------------
/**
 * Heatmap v2. Same goal as the singular-value modes above - show where the flattening had to fight
 * the shape - but reached from the opposite direction:
 *
 * - Area only. `shapePerFace` already reports shear. A face can be badly sheared while keeping its
 *   area, and can hold its shape while doubling in area; only the second is fixed by adding a dart,
 *   so it is worth reading on its own.
 * - Per piece, not per model. Each piece is scored against its own typical face, so a piece that
 *   cannot be flattened stays local instead of dragging every other piece's reading with it.
 * - Median baseline, not mean. A few blown-out faces cannot move a median, so they read as outliers
 *   instead of shifting the whole piece toward "fine".
 * - Log ratio, so doubling and halving weigh the same. A plain relative difference does not: it
 *   saturates at 1 for any compression while stretch runs unbounded.
 */
function calculateAreaBalance(
  faces: MeshFace[],
  modelAreas: number[],
  uvAreas: number[],
  weightedScore: (values: number[]) => number,
  cleanScore: (value: number) => number,
): AreaBalanceV2 {
  const pieceFaces = new Map<number, number[]>()
  faces.forEach((face, faceId) => {
    const group = pieceFaces.get(face.pieceId)
    if (group) group.push(faceId)
    else pieceFaces.set(face.pieceId, [faceId])
  })
  // Degenerate faces stay Infinity so they render as `invalid` rather than as a perfect score.
  const perFace = new Array<number>(faces.length).fill(Number.POSITIVE_INFINITY)
  pieceFaces.forEach((faceIds) => {
    const ratios = new Map<number, number>()
    faceIds.forEach((faceId) => {
      if (modelAreas[faceId] > 1e-12 && uvAreas[faceId] > 1e-12) ratios.set(faceId, modelAreas[faceId] / uvAreas[faceId])
    })
    const baseline = median([...ratios.values()])
    // A piece with no usable face has no baseline to compare against: leave it invalid.
    if (baseline === undefined || baseline <= 1e-12) return
    ratios.forEach((ratio, faceId) => { perFace[faceId] = Math.abs(Math.log(ratio / baseline)) })
  })
  const worstFace = perFace.reduce((worst, value, faceId) => value > (perFace[worst] ?? -1) ? faceId : worst, 0)
  return { perFace, score: cleanScore(weightedScore(perFace)), worstFace, pieceCount: pieceFaces.size }
}

// --- app/src/geometry/obj.ts:401-406 (median) --------------------------------
function median(values: number[]): number | undefined {
  if (!values.length) return undefined
  const sorted = [...values].sort((left, right) => left - right)
  const middle = sorted.length >> 1
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2
}

// --- app/src/App.tsx:427, 429, 431 (v2 UI wiring) ----------------------------
// displayedQuality (App.tsx:427) — v2 branch:
//   const displayedQuality = ... activeHeatmap === 'v2' ? stretchDiagnostics?.areaBalance.perFace : undefined
// inspectedFace (App.tsx:429) — v2 branch:
//   const inspectedFace = hoveredQualityFace ?? (activeHeatmap === 'v2' ? stretchDiagnostics?.areaBalance.worstFace : stretchDiagnostics?.worstFace)
// inspectedBalance (App.tsx:431):
//   const inspectedBalance = inspectedFace === undefined ? undefined : stretchDiagnostics?.areaBalance.perFace[inspectedFace]

// v2 ViewportTool lives on App.tsx:433 (one long line):
//   <ViewportTool icon="◑" label={`Stretch heatmap v2 ${activeHeatmap === 'v2' ? 'on' : 'off'}`}
//     active={activeHeatmap === 'v2'}
//     onClick={() => setActiveHeatmap((current) => current === 'v2' ? 'none' : 'v2')} />
