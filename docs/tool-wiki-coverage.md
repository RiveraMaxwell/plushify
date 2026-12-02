# Tool Wiki — Coverage Plan

Scope: user-facing surfaces of the Riverify app only. Internal/dev surfaces excluded.
Source of truth: `src/features/workbench/toolRegistry.ts` (7 workspace tools) + routes in `src/App.tsx`.

## Needs a full wiki tutorial

| # | Surface | Route / tool id | Why it needs one |
|---|---------|-----------------|------------------|
| 1 | Preparation (OBJ import) | `/new`, `/prepare/:draftId` | Multi-step resumable import: dimension/scale prompts, draft resume, conversion to a document. First thing a new user hits; failure here blocks everything else. |
| 2 | Cutter | `/workspace/:id` → `Cutter` | Core tool. Drawing a cut graph on a 3D mesh, knife gestures, seam selection, stretch + cut-quality heatmaps. Highest interaction complexity, most non-obvious controls. |
| 3 | Pattern | `/workspace/:id` → `Pattern` | Piece list derived from the cut graph: piece inspection, equivalence grouping, unfold preview. Users must understand how pieces relate back to their cuts. |
| 4 | Color | `/workspace/:id` → `Color` | Fabric library management + per-piece material assignment. Fabric rows, placement toggles, asset lifecycle. |
| 5 | Marking | `/workspace/:id` → `Marking` | Piece-local 2D decoration: upload artwork, position/scale/rotate in piece-local coordinates, bounds handles. The piece-local coordinate concept is non-obvious. |
| 6 | Size | `/workspace/:id` → `Size` | Scale calibration against a real-world reference. The "why" (imported meshes have arbitrary units) needs explaining before the "how". |
| 7 | Print | `/workspace/:id` → `Print` | Output-only studio: seam allowance, nesting, page tiling, print calibration, export. Many settings; terminal step of the whole workflow. |

## Needs only a short mention (fold into another page)

| Surface | Route / tool id | Why no standalone page |
|---------|-----------------|------------------------|
| Showcase / Document | `/workspace/:id` → `Showcase` | Read-only brief of document state. One section in a workspace-overview page covers it. |
| Project import (`.riverify`) | `/import` | File drop + review screen. A section inside the preparation page. |
| Keyboard shortcuts | in-app `?` overlay | Already self-documenting in-app. Link to the overlay; don't duplicate the table. |

## No tutorial needed

| Surface | Route | Why |
|---------|-------|-----|
| Dashboard | `/` | Standard project list CRUD. |
| Credits | `/credits` | Static page. |
| Lab2 | `/lab2` | Internal/dev nesting experiment tool. Not part of the user workflow. |
| Legacy redirect | `/project/:id/:view?` | Compatibility shim; redirects to `/workspace`. |

## Proposed wiki structure

```
docs/wiki/
  index.md          workspace overview, tool rail, shortcuts pointer
  preparation.md    OBJ import flow (+ .riverify import section)
  cutter.md         cut graph, heatmaps
  pattern.md        piece list
  color.md          materials
  marking.md        decoration
  size.md           calibration
  print.md          production output
```

## Notes

- Write pages in the tool's real UI order (inspector panels top-to-bottom) using the exact labels from `toolRegistry.ts`.
- ADRs in `docs/` document internals; wiki pages are user-facing how-tos, not architecture docs.
- Suggested write order: **Cutter** and **Print** first (highest complexity, most expected user questions), then Preparation, then the rest.
