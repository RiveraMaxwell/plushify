import { PrintStudio } from '../../print/PrintStudio'
import type { ProductionProfile } from '../../../types/project'
import type { ProductionDocument } from '../../print/printLayout'

export function ProductionToolViewport({ project, onProfileChange }: { project: ProductionDocument; onProfileChange: (profile: ProductionProfile) => void }) {
  return <PrintStudio project={project} onProfileChange={onProfileChange} />
}