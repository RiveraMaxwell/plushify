import { DoubleSide, MeshStandardMaterial, type ColorRepresentation } from 'three'

/** The grey-teal the human size reference is painted in. */
export const HUMAN_COLOR = '#8da39b'

/**
 * What the app's own surfaces are shaded with: matte, unmetalized and double sided, with the polygon
 * offset that keeps a coplanar face — a marking, a spot marker — off the surface under it. The human
 * reference is painted with it, and so is every mesh of a custom scene, so a scene and the human
 * standing in it read as one material instead of a lit scene beside a flat mannequin.
 */
export const REFERENCE_SHADING = {
  roughness: 0.78,
  metalness: 0,
  side: DoubleSide,
  polygonOffset: true,
  polygonOffsetFactor: 1,
  polygonOffsetUnits: 1,
}

export function referenceMaterial(color: ColorRepresentation = HUMAN_COLOR): MeshStandardMaterial {
  return new MeshStandardMaterial({ color, ...REFERENCE_SHADING })
}
