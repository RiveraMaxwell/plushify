import { buildUvMapGeometry } from '../../../geometry/uvMap'
import type { PatternPiece, ProjectModel } from '../../../types/project'

export function piecesPatternLayout(model: ProjectModel | undefined, pieces: PatternPiece[] | undefined) { return model && pieces ? buildUvMapGeometry(model, pieces) : undefined }