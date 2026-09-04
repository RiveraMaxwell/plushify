import type { FabricFurSettings } from '../../types/project'

/** Reference free-tier defaults (fabrics.md §4). Also the display fallback when a fabric has no fur yet. */
export const DEFAULT_FUR_SETTINGS: FabricFurSettings = { pileLengthCm: 0, density: 75, structure: 0, bendDeg: 45 }

/** Fur editing + preview are gated behind VITE_FUR_PREVIEW=1; with the flag absent the app is pixel-identical to fur-less behavior. */
export const furPreviewEnabled = import.meta.env.VITE_FUR_PREVIEW === '1'
