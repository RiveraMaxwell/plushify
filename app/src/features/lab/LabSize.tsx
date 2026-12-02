import { useMemo } from 'react'
import { DEFAULT_FABRIC_WIDTH_CM, type FabricColor, type PatternPiece, type ProjectModel } from '../../types/project'
import { fabricEstimatesFromScale } from '../size/sizeMath'

export interface SizeRow { colorId: string; name: string; areaCm2: number; yards: number }
export interface SizeReadout { rows: SizeRow[]; totalAreaCm2: number }

/** Live fabric readout for one model+pattern: the exact `fabricEstimatesFromScale` Size uses, so the
 *  numbers are identical to the real Size panel. Used twice in the lab — on the imported UVs and on
 *  the current (cut/re-projected) UVs — to show how a cut would change yardage, in memory only. */
export function computeSizeReadout(
  model: ProjectModel,
  pattern: PatternPiece[],
  fabrics: FabricColor[],
  modelToPhysicalScale: number,
  allowanceMm: number,
  fabricWidthCm: number = DEFAULT_FABRIC_WIDTH_CM,
): SizeReadout | undefined {
  const estimates = fabricEstimatesFromScale(model, pattern, fabrics, { modelToPhysicalScale }, allowanceMm, fabricWidthCm)
  if (!estimates.length) return undefined
  const rows = estimates.map((entry) => ({ colorId: entry.colorId, name: entry.name, areaCm2: entry.areaCm2, yards: entry.yards }))
  const totalAreaCm2 = rows.reduce((sum, row) => sum + row.areaCm2, 0)
  return { rows, totalAreaCm2 }
}

/** Side-by-side fabric forecast: imported UVs vs. the current lab UVs, plus a % delta per fabric. */
export function LabSizePanel({ before, after }: { before: SizeReadout | undefined; after: SizeReadout | undefined }) {
  if (!before && !after) return null
  return (
    <section className="lab-size" aria-label="Fabric and size impact (in-memory preview)">
      <h2 className="lab-size-title">Fabric impact <span className="lab-size-hint">(in-memory — nothing saved)</span></h2>
      <div className="lab-size-grid">
        <SizeColumn label="Imported UVs" readout={before} />
        <SizeColumn label="Current (lab) UVs" readout={after} highlight />
      </div>
      {before && after && <Delta before={before} after={after} />}
      <p className="lab-size-note">
        This is the same forecast Size uses (<code>fabricEstimatesFromScale</code>), run on the lab's
        imported model and on the current cut/re-projected model. Compare them to judge a cut's real
        size cost <em>before</em> it leaves the lab. Nothing here is saved or sent to print.
      </p>
    </section>
  )
}

function SizeColumn({ label, readout, highlight = false }: { label: string; readout: SizeReadout | undefined; highlight?: boolean }) {
  return (
    <div className={highlight ? 'lab-size-col lab-size-col--after' : 'lab-size-col'}>
      <h3 className="lab-size-col-title">{label}</h3>
      {readout ? (
        <dl className="lab-size-list">
          <div><dt>Total cut area</dt><dd>{readout.totalAreaCm2.toFixed(0)} cm²</dd></div>
          {readout.rows.map((row) => (
            <div key={row.colorId}>
              <dt>{row.name}</dt><dd>{row.areaCm2.toFixed(0)} cm² · {row.yards} yd</dd>
            </div>
          ))}
        </dl>
      ) : <p className="lab-size-empty">No fabric</p>}
    </div>
  )
}

function Delta({ before, after }: { before: SizeReadout; after: SizeReadout }) {
  const rows = useMemo(() => {
    const pct = (a: number, b: number) => (a > 0 ? ((b - a) / a) * 100 : 0)
    return [
      { label: 'Total cut area', delta: pct(before.totalAreaCm2, after.totalAreaCm2) },
      ...after.rows.map((row) => {
        const beforeArea = before.rows.find((entry) => entry.colorId === row.colorId)?.areaCm2 ?? 0
        return { label: row.name, delta: pct(beforeArea, row.areaCm2) }
      }),
    ]
  }, [before, after])
  const meaningful = rows.filter((row) => Math.abs(row.delta) > 0.5)
  return (
    <ul className="lab-size-delta">
      {(meaningful.length ? meaningful : [{ label: 'Total cut area', delta: 0 }]).map((row) => (
        <li key={row.label}>
          {row.label}:{' '}
          <strong className={row.delta > 0.5 ? 'is-up' : row.delta < -0.5 ? 'is-down' : ''}>
            {row.delta > 0 ? '+' : ''}{row.delta.toFixed(1)}%
          </strong>
        </li>
      ))}
    </ul>
  )
}

