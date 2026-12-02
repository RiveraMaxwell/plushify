/**
 * The numbers the vault message shows next to a save. Computed here because the server would need
 * the print layout and the coordinate-frame maths to derive them, and it has neither.
 *
 * `projectId` is the local workspace UUID: metadata only. It never becomes a key, so a leaked UUID
 * still cannot touch a cloud save (see config.ts on why the two ids stay separate).
 */
import { dimensionsFromFrameScale } from '../features/size/sizeMath'
import { createPrintLayout, createSparrowPrintLayout } from '../features/print/printLayout'
import { archiveSummary } from '../persistence/riverifyArchive'
import type { StudioDocument } from '../types/project'

export interface CloudMeta {
  projectId?: string
  pieces?: number
  colors?: number
  /** Centimetres, in the app's length × width × height order. */
  size?: [number, number, number]
  pages?: number
}

export async function cloudMeta(project: StudioDocument): Promise<CloudMeta> {
  const { id } = project
  try {
    const { sourceMesh: mesh, pieceSet, materialPlan, productionProfile } = project
    const size = dimensionsFromFrameScale(mesh.model, { modelToPhysicalScale: mesh.modelToPhysicalScale }, mesh.coordinateFrame)
    // Same count the Print workspace shows: the cover page plus every sheet of the layout. Sparrow
    // is the print path now, so the caption has to ask it — the shelf-pack count would be ~40% high.
    // Warm from the IndexedDB cache in the normal case; the shelf-pack fallback keeps a save possible
    // if the solver fails, which matters more here than the number being exact.
    const source = { name: project.name, sourceMesh: mesh, pieceSet, materialPlan, productionProfile }
    const pages = await createSparrowPrintLayout(source, productionProfile.paper)
      .then((layout) => layout.pages.length + 1)
      .catch(() => createPrintLayout(source, productionProfile.paper).pages.length + 1)
    return { projectId: id, pieces: archiveSummary(project).pieces, colors: materialPlan.fabrics.length, size: [size.length, size.width, size.height], pages }
  } catch {
    // The caption is decoration: an uncut or broken project still uploads, just with fewer rows.
    return { projectId: id }
  }
}
