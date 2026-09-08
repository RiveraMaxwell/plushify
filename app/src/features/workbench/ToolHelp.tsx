import type { WorkspaceToolId } from './toolRegistry'

const COPY: Record<WorkspaceToolId, string> = {
  Showcase: 'Review the document brief and statistics, rename the project, or export a .riverify archive. Nothing here changes the pattern.',
  Cutter: 'Choose which edges of the 3D model become seams. Click a vertex to start a cut path, click again to close it, then Apply — pieces form around your seams.',
  Pattern: 'See the printable pieces that come out of your cuts. Rename them, set copy counts, and drag an arrow to choose the nap (fur) or stretch direction.',
  Color: 'Assign fabrics to pieces. Pick a brush to paint pieces in the 3D view, edit each fabric’s color and fur, and use the mirror button to paint both sides at once.',
  Marking: 'Compose embroidery or printed details on the 2D piece map. Upload an image, place it on a piece, then scale and rotate it before printing.',
  Size: 'Calibrate the real-world size of the finished plush. Measure a known distance on the model (or use the human reference) so printed pages come out to scale.',
  Print: 'Lay pieces out on paper with seam allowance. Adjust paper size, margins, and copies, then print or export the pages.',
}

export function ToolHelp({ tool }: { tool: WorkspaceToolId }) {
  return <details className="tool-help">
    <summary>How this step works</summary>
    <p>{COPY[tool]}</p>
  </details>
}
