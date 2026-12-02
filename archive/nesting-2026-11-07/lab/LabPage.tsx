/**
 * `/lab2` — the nesting lab as its own page, outside the document workspace.
 *
 * In dev the population is every `.riverify` in `test_file/` (served by the `lab-fixtures` plugin),
 * so the page measures the same documents `nesting/lab/compare.ts` does. Saved projects stay the
 * fallback: they are all a production build can offer. The SVGnest arms here run the speed levers of
 * `app/docs/svgnest-speed-report.md`; that whole page *is* the tuned lab, there is no second one.
 */
import { useEffect, useMemo, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { useProjects } from '../../hooks/useProjects'
import { BrandLink } from '../layout/Header'
import { LabWorkspace } from './LabWorkspace'
import { ALL_FIXTURES, fixtureNames, fixtureSource, savedSource } from './sources'

export function LabPage() {
  const { projects, loading } = useProjects()
  const [searchParams, setSearchParams] = useSearchParams()
  const [fixtures, setFixtures] = useState<string[]>([])
  // `?source=` holds `*`, `fixture:<name>`, or a saved project id; the default is the whole fixture folder.
  const source = searchParams.get('source') ?? (fixtures.length ? ALL_FIXTURES : projects[0]?.id ?? '')

  useEffect(() => { void fixtureNames().then(setFixtures) }, [])

  const sources = useMemo(() => [...fixtures.map(fixtureSource), ...projects.map(savedSource)], [fixtures, projects])
  const selected = source === ALL_FIXTURES
    ? sources.filter((entry) => entry.id.startsWith('fixture:'))
    : sources.filter((entry) => entry.id === source)

  return <main className="app-shell lab-page">
    <header className="topbar">
      <BrandLink label="Back to dashboard" />
      <div className="lab-topbar-actions">
        <label className="lab-project-pick">Documents
          <select value={source} onChange={(event) => setSearchParams({ source: event.target.value })} disabled={!sources.length}>
            {!sources.length && <option value="">Nothing to measure</option>}
            {!!fixtures.length && <option value={ALL_FIXTURES}>All test files ({fixtures.length})</option>}
            {!!fixtures.length && <optgroup label="test_file">
              {fixtures.map((name) => <option key={name} value={`fixture:${name}`}>{name}</option>)}
            </optgroup>}
            {!!projects.length && <optgroup label="Saved projects">
              {projects.map((entry) => <option key={entry.id} value={entry.id}>{entry.name}</option>)}
            </optgroup>}
          </select>
        </label>
        {source && !source.startsWith('fixture:') && source !== ALL_FIXTURES && <Link className="project-import" to={`/workspace/${source}`}>Open project</Link>}
      </div>
    </header>
    {loading
      ? <p className="lab-empty lab-page-note" role="status">Reading projects…</p>
      : !sources.length
        ? <div className="lab-empty lab-page-note"><p>Nothing to measure yet.</p><Link to="/new">Create a project</Link></div>
        : !selected.length
          ? <p className="lab-empty lab-page-note">That document is no longer available. <Link to="/lab2">Back to all test files</Link></p>
          : <LabWorkspace key={source} sources={selected} />}
  </main>
}

