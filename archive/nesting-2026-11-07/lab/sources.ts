/**
 * Where `/lab` gets its documents. In dev the fixtures in `test_file/` are the default population —
 * every `.riverify` there, same set `nesting/lab/compare.ts` measures — so adding a document adds a
 * row. A build has no `test_file`, so it falls back to the projects saved in this browser.
 */
import { getProject } from '../../persistence/database'
import { parseProjectData } from '../../persistence/riverifyArchive'
import type { StudioDocument } from '../../types/project'
import type { ProductionDocument } from '../print/printLayout'
import { toProductionDocument } from './runLab'

/** One document the lab can measure. `load` is deferred so a batch holds one project in memory. */
export type LabSource = { id: string; name: string; load: () => Promise<ProductionDocument> }

/** Pseudo-id for "every fixture at once". */
export const ALL_FIXTURES = '*'

/** Dev-only: served by the `lab-fixtures` plugin in `vite.config.ts`. `[]` when it is not running. */
export async function fixtureNames(): Promise<string[]> {
  try {
    const response = await fetch('/__lab/fixtures')
    return response.ok ? await response.json() as string[] : []
  } catch {
    return []
  }
}

export function fixtureSource(name: string): LabSource {
  return {
    id: `fixture:${name}`,
    name,
    load: async () => intoProduction((await parseProjectData(await fixtureBytes(name))).project, `test_file/${name}.riverify`),
  }
}

export function savedSource(project: { id: string; name: string }): LabSource {
  return {
    id: project.id,
    name: project.name,
    load: async () => {
      const document = await getProject(project.id)
      if (!document) throw new Error(`“${project.name}” is no longer saved in this browser.`)
      return intoProduction(document, `“${project.name}”`)
    },
  }
}

async function fixtureBytes(name: string): Promise<ArrayBuffer> {
  const response = await fetch(`/__lab/fixtures?name=${encodeURIComponent(name)}`)
  if (!response.ok) throw new Error(`${name} is not readable — run the app with "npm run dev" so the lab can read test_file/.`)
  return response.arrayBuffer()
}

function intoProduction(document: StudioDocument, label: string): ProductionDocument {
  const project = toProductionDocument(document)
  if (!project) throw new Error(`${label} has no cut pattern or production plan yet.`)
  return project
}
