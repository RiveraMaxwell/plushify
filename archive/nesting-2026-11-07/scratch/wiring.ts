import type { ProjectSceneSelection } from '../app/src/features/preview/projectScenes'
import type { DocumentCommand } from '../app/src/hooks/useDocumentSession'

// Scratch type probe: the exact expression App.tsx passes as SceneProvider's `store`.
export const store = (selection: ProjectSceneSelection): DocumentCommand => ({ type: 'replace-scenes', ...selection })
