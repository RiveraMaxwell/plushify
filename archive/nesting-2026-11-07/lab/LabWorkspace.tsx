/**
 * Nesting lab (`/lab2`): rerun the comparison over one document, or over every `test_file` fixture.
 *
 * Same arms as `nesting/lab` — shipped packers (`original`), contour nesting and SVGnest (worker) —
 * measured against the Size and Print policies of each loaded project, with the SVGnest arms running
 * the speed levers of `app/docs/svgnest-speed-report.md`. Pages run three arms: the two per-page
 * packers, then SVGnest into the page block (`svgnest-stack-N`,
 * `app/docs/svgnest-stack-print-report.md`), which is the only block arm left — contour's greedy
 * `stack-N` and SVGnest's per-page arm were both dropped once the block won.
 */
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import type { PaperSize } from '../print/printLayout'
import { YARD_CM } from '../size/sizeMath'
import { STACK_COLUMNS, type PrintRun, type SizeRun } from './arms'
import { BOLT_CM, toPiece2D } from './pieces'
import { boltSvg, pagesSvg } from './render'
import { runLab, type LabRun, type LabScope, type SvgNestTuning } from './runLab'
import type { LabSource } from './sources'
import { ORDERING_NAMES, clearNfpCaches } from './svgnest/engine'
import { stopSvgNest } from './svgnestClient'
import { stopSparrow } from '../print/sparrowClient'
import { clearPairCache } from './svgnest/persist'
import { clearSparrowCache } from '../print/sparrow/persist'

type Row = { source: LabSource; run: LabRun; paper: PaperSize }

const time = (ms: number): string => ms < 1000 ? `${Math.round(ms)} ms` : `${(ms / 1000).toFixed(1)} s`
/** The stopwatch under the Run button: MM:SS, so a 14-minute batch reads as one number. */
export const mmss = (ms: number): string => `${String(Math.floor(ms / 60000)).padStart(2, '0')}:${String(Math.floor(ms / 1000) % 60).padStart(2, '0')}`
/** Arm names in first-seen order, so a batch keeps original → contour → svgnest-stack across rows. */
const armsOf = (runs: { arm: string }[][]): string[] => [...new Set(runs.flatMap((run) => run.map((entry) => entry.arm)))]
const pick = <T extends { arm: string }>(arms: T[], arm: string): T | undefined => arms.find((entry) => entry.arm === arm)
/** The fabric a row's yard arms packed, by name: the setting is resolved per document. */
const fabricName = (row: Row): string => row.run.fabrics.find((fabric) => fabric.id === row.run.fabricId)?.name ?? row.run.fabricId

/**
 * One row per document, one column per arm, each cell a number and its cost — the `REPORT.md`
 * shape. The Size arms never include the block, so that column is Print-only.
 */
function Summary({ rows, total }: { rows: Row[]; total: number }) {
  const sizeArms = armsOf(rows.map((row) => row.run.size))
  const printArms = armsOf(rows.map((row) => row.run.print))
  const open = (row: Row) => <th scope="row"><Link to={`/lab?source=${encodeURIComponent(row.source.id)}`}>{row.source.name}</Link></th>
  return <>
    <h3>{rows.length} of {total} documents</h3>
    {sizeArms.length > 0 && <table className="lab-table">
      <caption>Yard sheet — 150 cm bolt, one cold nest each</caption>
      <thead><tr><th>Document</th><th>Pieces (fabric)</th>{sizeArms.map((arm) => <th key={arm}>{arm}</th>)}</tr></thead>
      <tbody>{rows.map((row) => <tr key={row.source.id}>
        {open(row)}
        <td>{row.run.polygons.length}</td>
        {sizeArms.map((arm) => {
          const hit = pick(row.run.size, arm)
          return <td key={arm}>{hit ? `${hit.yards} yd / ${time(hit.ms)}` : '—'}</td>
        })}
      </tr>)}</tbody>
    </table>}
    {printArms.length > 0 && <table className="lab-table">
      <caption>Pages — each document's own paper</caption>
      <thead><tr><th>Document</th><th>Paper</th>{printArms.map((arm) => <th key={arm}>{arm}</th>)}</tr></thead>
      <tbody>{rows.map((row) => <tr key={row.source.id}>
        {open(row)}
        <td>{row.paper}</td>
        {printArms.map((arm) => {
          const hit = pick(row.run.print, arm)
          if (!hit) return <td key={arm}>—</td>
          const seams = hit.cut ? ` · ${hit.cut} cut` : ''
          const missed = hit.missing ?? hit.audit?.missing.length ?? 0
          return <td key={arm}>{`${hit.pages} pg / ${time(hit.ms)}${seams}${missed ? ` · ${missed} missing` : ''}`}</td>
        })}
      </tr>)}</tbody>
    </table>}
  </>
}

/** Per-arm detail for one document: what each arm cost and what the shared audit says about it. */
function DetailTables({ row }: { row: Row }) {
  const best = (values: number[]): number => (values.length ? Math.min(...values) : 0)
  // Only the SVGnest arms have anything to say here, so the column appears with their notes rather
  // than as empty cells for the others.
  const notes = row.run.size.some((arm) => arm.note)
  const pageNotes = row.run.print.some((arm) => arm.note)
  return <>
    {row.run.size.length > 0 && <><h3>Yard sheet — {fabricName(row)}</h3>
    <table className="lab-table">
      <thead><tr><th>Arm</th><th>Yards</th><th>Unplaced</th><th>Overlaps</th><th>Gap</th><th>Time</th>{notes && <th>Levers</th>}</tr></thead>
      <tbody>{row.run.size.map((arm) => <tr key={arm.arm} className={arm.yards === best(row.run.size.map((entry) => entry.yards)) ? 'best' : ''}>
        <th scope="row">{arm.arm}</th>
        <td>{arm.yards}</td>
        <td>{arm.unplaced.length}</td>
        <td>{arm.audit.overlaps}</td>
        <td>{arm.audit.gapViolations + arm.audit.outside.length}</td>
        <td>{time(arm.ms)}</td>
        {notes && <td>{arm.note ?? '—'}</td>}
      </tr>)}</tbody>
    </table></>}
    {row.run.print.length > 0 && <><h3>Paper — {row.paper}</h3>
    <table className="lab-table">
      <thead><tr><th>Arm</th><th>Pages</th><th>Tiled</th><th>Cut / missing</th><th>Overlaps</th><th>Time</th>{pageNotes && <th>Levers</th>}</tr></thead>
      <tbody>{row.run.print.map((arm) => <tr key={arm.arm} className={arm.pages === best(row.run.print.map((entry) => entry.pages)) ? 'best' : ''}>
        <th scope="row">{arm.arm}</th>
        <td>{arm.pages}</td>
        <td>{arm.tiled}</td>
        <td>{arm.cut ?? 0} / {arm.missing ?? arm.audit?.missing.length ?? 0}</td>
        <td>{arm.audit ? arm.audit.overlaps : '—'}</td>
        <td>{time(arm.ms)}</td>
        {pageNotes && <td>{arm.note ?? '—'}</td>}
      </tr>)}</tbody>
    </table></>}
  </>
}

/** The old lab's panels: one figure per arm, yard strip or page grid, drawn from that arm's placements. */
function Previews({ row, labels }: { row: Row; labels: boolean }) {
  const { run } = row
  const printPolygons = toPiece2D(run.templates).polygons
  const pages = (arm: PrintRun) => arm.pageRows.map((placements) => ({ width: run.context.width, height: run.context.height, placements }))
  // An arm that transformed its geometry (sparrow's rotation bake) hands it back; every other arm
  // leaves this unset and the document's own polygons are what its placements offset.
  const yardPieces = (arm: SizeRun) => arm.polygons ?? run.polygons
  const pagePieces = (arm: PrintRun) => arm.polygons ?? printPolygons
  return <section className="lab-panels" aria-label={`Layout previews for ${row.source.name}`}>
    {run.size.map((arm) => <figure key={`size-${arm.arm}`}>
      <figcaption>Yard · {fabricName(row)} · {arm.arm} · {arm.yards} yd · {time(arm.ms)}{arm.note ? ` · ${arm.note}` : ''}</figcaption>
      <div dangerouslySetInnerHTML={{ __html: boltSvg({ width: BOLT_CM, height: arm.yards * YARD_CM, pieces: yardPieces(arm), placements: arm.placements, yardCm: YARD_CM, title: `Yard sheet, ${arm.arm}`, labels }) }} />
    </figure>)}
    {run.print.map((arm) => <figure key={`print-${arm.arm}`}>
      <figcaption>Pages · {arm.arm} · {arm.pages} page{arm.pages === 1 ? '' : 's'} · {time(arm.ms)}</figcaption>
      <div dangerouslySetInnerHTML={{ __html: pagesSvg({
        pages: pages(arm),
        pieces: pagePieces(arm),
        margin: run.context.margin,
        title: `Pages, ${arm.arm}`,
        gridColumns: arm.columns,
        labels,
      }) }} />
    </figure>)}
  </section>
}

export function LabWorkspace({ sources }: { sources: LabSource[] }) {
  const single = sources.length === 1
  const [columns, setColumns] = useState(STACK_COLUMNS)
  const [fabricId, setFabricId] = useState('')
  // Off by default since S2 (`docs/sparrow-vs-svgnest-report.md`): sparrow nests tighter on both
  // scales, so a default run is the fast arms and SVGnest stays the opt-in reference arm.
  const [svgNest, setSvgNest] = useState(false)
  // Off by default: sparrow is the experimental arm (`docs/sparrow-jagua-integration-plan.md`),
  // and its wasm worker chunk is only fetched when someone asks for it.
  const [sparrow, setSparrow] = useState(false)
  const [scope, setScope] = useState<LabScope>('both')
  const [labels, setLabels] = useState(true)
  // The SVGnest levers (`svgnest-speed-report.md` §2, measured in §3.1). Dedupe and the extra passes
  // are free, so they are on; simplification is off, because at 0.05 cm the exact-outline audit
  // already reports gap shortfalls on miltank (3) and at 0.1 cm on primarina (1) — the lever is there
  // to be dialled while watching the Overlaps / Gap columns.
  const [simplify, setSimplify] = useState(0)
  const [dedupe, setDedupe] = useState(true)
  const [allOrders, setAllOrders] = useState(true)
  const [polish, setPolish] = useState(true)
  // Which SVGnest runs (`svgnest-speed-report.md` §3.3/§3.4). Only L4 is a choice: the pool always
  // runs, keeping the pairs in IndexedDB is opt-in.
  const [persist, setPersist] = useState(true)
  const [rows, setRows] = useState<Row[]>([])
  const [busy, setBusy] = useState(false)
  const [elapsed, setElapsed] = useState(0)
  const [progress, setProgress] = useState('')
  const [error, setError] = useState('')
  // The stopwatch: one interval while a run is live. Clearing it on `busy` is what freezes the last
  // value when the run ends, and re-running the effect is what restarts it — `start()` zeroes the
  // display so the reset is instant rather than one tick late.
  useEffect(() => {
    if (!busy) return
    const started = performance.now()
    const id = setInterval(() => setElapsed(performance.now() - started), 200)
    return () => clearInterval(id)
  }, [busy])
  const row = single ? rows[0] : undefined
  const run = row?.run ?? null
  // One fabric id governs the run, so the options are every fabric seen so far: a batch runs the
  // same id against each document, and `runLab` falls back to that document's first fabric.
  const fabricChoices = [...new Map(rows.flatMap((entry) => entry.run.fabrics).map((fabric) => [fabric.id, fabric])).values()]

  async function start() {
    setBusy(true)
    setElapsed(0)
    setError('')
    setRows([])
    setProgress(sources.length > 1 ? `Reading ${sources[0].name}…` : 'Reading pieces…')
    const done: Row[] = []
    try {
      // One document at a time: each fixture is parsed, nested, then dropped before the next loads.
      for (const source of sources) {
        const project = await source.load()
        const paper = project.productionProfile.paper
        const tuning: SvgNestTuning = {
          simplify,
          dedupeShapes: dedupe,
          orderings: allOrders ? ORDERING_NAMES : ['area'],
          polishYards: polish,
          // L4 is the only L3/L4 choice left: the pool always runs (§3.3), keeping its pairs is opt-in.
          persist,
        }
        const settings = { fabricId, paper, columns, svgNest, sparrow, scope, tuning }
        const next = await runLab(project, settings, (partial) => setRows([...done, { source, run: partial, paper }]), (text) => setProgress(single ? text : `${source.name}: ${text}`))
        done.push({ source, run: next, paper })
        setRows([...done])
      }
      setProgress('')
    } catch (reason) {
      const message = reason instanceof Error ? reason.message : 'The lab could not finish.'
      setProgress('')
      if (message !== 'SVGnest stopped.' && message !== 'Sparrow stopped.') setError(`${done.length ? `${done.length} of ${sources.length} finished — ` : ''}${message}`)
    } finally {
      setBusy(false)
    }
  }

  function stop() {
    stopSvgNest()
    stopSparrow()
    setBusy(false)
  }

  /** Every half of the cache, then the same run again: IndexedDB (`plushify-nfp` for SVGnest's
   *  pairs, `plushify-sparrow` for its layouts) and the engine's in-process line, which would
   *  otherwise serve this tab's next run and hide the cold cost. */
  async function cleanCache() {
    setBusy(true)
    setError('')
    setProgress('Clearing the caches…')
    await Promise.all([clearPairCache(), clearSparrowCache()])
    clearNfpCaches()
    setProgress('')
    setBusy(false)
    await start()
  }

  return <div className="lab-studio">
    <aside className="lab-controls">
      <header className="lab-controls-header">
        <h1>Nesting lab 2</h1>
        <p>{single
          ? `Run every packer on ${sources[0].name} and compare what each one costs in yards, pages and seconds.`
          : `Run every packer on all ${sources.length} test files: one row per document with each arm's yards, pages and time, then a panel per arm.`}</p>
        <p>The SVGnest arm runs the speed levers from app/docs/svgnest-speed-report.md (simplify, shape
          dedupe, every order, yard polish). Every other arm — and the audit — keeps the exact cut loops,
          so the SVGnest row's Levers cell carries its own cut-line error. It is the improved
          implementation, always: the pair NFPs are computed in a worker pool (§3.3), and <em>Keep the
          pair NFPs in IndexedDB</em> keeps them for the next run (§3.4), so a re-run pays placement
          only. The Levers cell says what the pool and the cache cost.</p>
      </header>

      <label className="lab-field">Run
        <select value={scope} onChange={(event) => setScope(event.target.value as LabScope)} disabled={busy}>
          <option value="both">Both — yard sheet and pages</option>
          <option value="size">Yard sheet only (fabric forecast)</option>
          <option value="print">Pages only (print layout)</option>
        </select>
      </label>
      <label className="lab-field">Block width (pages)
        <input type="number" min={1} max={40} value={columns} onChange={(event) => setColumns(Math.max(1, Math.min(40, Number(event.target.value) || 1)))} disabled={busy} />
      </label>
      <label className="lab-field">Yard fabric
        <select value={fabricId} onChange={(event) => setFabricId(event.target.value)} disabled={busy}>
          <option value="">first fabric of each document</option>
          {fabricChoices.map((fabric) => <option key={fabric.id} value={fabric.id}>{fabric.name}</option>)}
        </select>
      </label>
      <label className="lab-check">
        <input type="checkbox" checked={svgNest} onChange={(event) => setSvgNest(event.target.checked)} disabled={busy} />
        Include SVGnest (the slow arm: seconds to minutes)
      </label>
      <label className="lab-check">
        <input type="checkbox" checked={sparrow} onChange={(event) => setSparrow(event.target.checked)} disabled={busy} />
        Include sparrow (experimental: 30 s per arm, wasm worker, 90° steps)
      </label>
      <label className="lab-field">SVGnest: simplify cut loops (cm, 0 = exact)
        <select value={simplify} onChange={(event) => setSimplify(Number(event.target.value))} disabled={busy}>
          {[0, 0.05, 0.1, 0.3].map((value) => <option key={value} value={value}>{value === 0 ? '0 — exact loops' : `${value} cm`}</option>)}
        </select>
      </label>
      <label className="lab-check">
        <input type="checkbox" checked={dedupe} onChange={(event) => setDedupe(event.target.checked)} disabled={busy} />
        Reuse one NFP per shape pair (copies, mirrors)
      </label>
      <label className="lab-check">
        <input type="checkbox" checked={allOrders} onChange={(event) => setAllOrders(event.target.checked)} disabled={busy} />
        Try every piece order
      </label>
      <label className="lab-check">
        <input type="checkbox" checked={polish} onChange={(event) => setPolish(event.target.checked)} disabled={busy} />
        Polish the yard: one yard less, both gravities
      </label>
      <label className="lab-check">
        <input type="checkbox" checked={persist} onChange={(event) => setPersist(event.target.checked)} disabled={busy} />
        Keep the pair NFPs in IndexedDB (L4)
      </label>
      <label className="lab-check">
        <input type="checkbox" checked={labels} onChange={(event) => setLabels(event.target.checked)} />
        Number every yard and page
      </label>

      <div className="lab-actions">
        <button type="button" className="lab-run" onClick={() => void start()} disabled={busy}>{busy ? 'Running…' : single ? 'Run comparison' : `Run all ${sources.length}`}</button>
        {busy && <button type="button" className="lab-stop" onClick={stop}>Stop</button>}
        <button type="button" className="lab-clean" onClick={() => void cleanCache()} disabled={busy} title="Drop the stored pair NFPs and sparrow layouts — IndexedDB and this tab's — then run again, so every arm pays for its work from scratch.">Clean cache &amp; re-run</button>
      </div>
      <p className="lab-elapsed">Elapsed {mmss(elapsed)}</p>
      {progress && <p className="lab-progress" role="status">{progress}</p>}
      {error && <p className="lab-error" role="alert">{error}</p>}

      <dl className="lab-facts">
        <div><dt>Documents</dt><dd>{busy || rows.length ? `${rows.length} / ${sources.length}` : sources.length}</dd></div>
        <div><dt>Yard fabric</dt><dd>{row ? fabricName(row) : '—'}</dd></div>
        <div><dt>Pieces (fabric)</dt><dd>{run?.polygons.length ?? '—'}</dd></div>
        <div><dt>Pieces (print)</dt><dd>{run?.templates.length ?? '—'}</dd></div>
        <div><dt>Bolt</dt><dd>{BOLT_CM} cm</dd></div>
        <div><dt>Paper</dt><dd>{rows.length ? [...new Set(rows.map((row) => row.paper))].join(' · ') : '—'}</dd></div>
        <div><dt>SVGnest levers</dt><dd>{[
          simplify ? `simplify @${simplify} cm` : 'exact loops',
          dedupe && 'shapes shared',
          allOrders && `${ORDERING_NAMES.length} orders`,
          polish && 'polish',
          persist && 'pairs kept in IndexedDB (L4)',
        ].filter(Boolean).join(' · ')}</dd></div>
      </dl>
    </aside>
    <main className="lab-output">{!rows.length
      ? <p className="lab-empty">{single
        ? 'Run the comparison to fill this page. The non-SVGnest arms finish in a second; SVGnest runs its own search, which the levers above are there to shorten.'
        : `Run all ${sources.length} test files to fill this page. Each document keeps its own paper size and packs the chosen yard fabric — its first one unless the id exists there.`}</p>
      : <>
        {!single && <Summary rows={rows} total={sources.length} />}
        {rows.map((row) => <section key={row.source.id}>
          <h2>{single
            ? row.source.name
            : <Link to={`/lab?source=${encodeURIComponent(row.source.id)}`}>{row.source.name}</Link>}</h2>
          <DetailTables row={row} />
          <Previews row={row} labels={labels} />
        </section>)}
      </>}
    </main>
  </div>
}
