import { parseProjectData } from '../../persistence/riverifyArchive'
import type { StudioDocument } from '../../types/project'

/** One document `/lab` can inspect. `load` is deferred so picking a row holds one project in memory. */
export interface LabSource {
  id: string
  name: string
  group: 'test_file' | 'Saved'
  load: () => Promise<StudioDocument>
}

/**
 * Dev-only: every `.riverify` in `test_file/`, served by the `stretch-lab-fixtures` plugin in
 * `vite.config.ts`. `[]` when the route is absent (a production build), so the lab degrades to
 * saved projects.
 */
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
    group: 'test_file',
    load: async () => {
      const response = await fetch(`/__lab/fixtures?name=${encodeURIComponent(name)}`)
      if (!response.ok) throw new Error(`${name} is not readable — run "npm run dev" so the lab can read test_file/.`)
      const { project } = await parseProjectData(new Uint8Array(await response.arrayBuffer()))
      return project
    },
  }
}
