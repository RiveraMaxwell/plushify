import type { CoordinateFrame, ProjectModel } from '../../types/project'
import { dimensionsFromFrameScale } from './sizeMath'

export function SizeWorkspace({ model, modelToPhysicalScale, coordinateFrame }: { model: ProjectModel; modelToPhysicalScale: number; coordinateFrame: CoordinateFrame }) {
  const dimensions = dimensionsFromFrameScale(model, { modelToPhysicalScale }, coordinateFrame)
  return <section className="size-workspace">
    <div className="size-workspace-head"><span>Scale drawings</span><small>Shape is illustrative / measurements are exact</small></div>
    <div className="silhouette-grid">
      <Silhouette title="Front" width={dimensions.width} height={dimensions.height} accent="#72b8aa" />
      <Silhouette title="Side" width={dimensions.length} height={dimensions.height} accent="#ef7d60" />
    </div>
  </section>
}

function Silhouette({ title, width, height, accent }: { title: string; width: number; height: number; accent: string }) {
  const ratio = Math.max(width / Math.max(height, 0.01), 0.08)
  const drawWidth = Math.min(118, 118 * ratio), drawHeight = Math.min(118, 118 / ratio)
  return <figure><figcaption><span>{title}</span><b>{format(width)} × {format(height)} cm</b></figcaption><svg viewBox="0 0 180 150" role="img" aria-label={`${title} silhouette, ${format(width)} by ${format(height)} centimeters`}><line x1="20" y1="132" x2="160" y2="132" /><line x1="15" y1="15" x2="15" y2="132" /><path d={`M ${90 - drawWidth / 2} ${132 - drawHeight * .58} C ${90 - drawWidth * .58} ${132 - drawHeight}, ${90 - drawWidth * .28} ${132 - drawHeight * 1.08}, 90 ${132 - drawHeight} C ${90 + drawWidth * .28} ${132 - drawHeight * 1.08}, ${90 + drawWidth * .58} ${132 - drawHeight}, ${90 + drawWidth / 2} ${132 - drawHeight * .58} C ${90 + drawWidth * .44} ${132 - drawHeight * .18}, ${90 + drawWidth * .28} 132, 90 132 C ${90 - drawWidth * .28} 132, ${90 - drawWidth * .44} ${132 - drawHeight * .18}, ${90 - drawWidth / 2} ${132 - drawHeight * .58} Z`} fill={accent} /><text x="90" y="147">{format(width)} cm</text><text transform="translate(8 76) rotate(-90)">{format(height)} cm</text></svg></figure>
}

function format(value: number): string { return (Math.round(value * 10) / 10).toLocaleString() }