# Stretch lab 2 — a separate, empty experimental lab

**Status:** built, empty on purpose. Route: **`/lab2`** (dashboard link "Stretch lab 2").
**Separate from:** `/lab` (Stretch lab 1, documented in `stretch-heatmap-lab-plan.md`).

---

## Why a second lab

Stretch lab 1 (`/lab`) is a finished investigation. It carries the stretch-heatmap work: the metric
(`labStretch.ts`, `twolayer`/`median`/`cv`), the gradient (`labColor.ts`), the fabric-impact readout,
and the seam-rebuild machinery it scores (`rebuildFromSeams`, `reprojectAll`, `flattenComponent`).
Every new probe added there risks regressing something that already works.

Stretch lab 2 exists so a **new experiment can start from a clean slate**. It is deliberately empty —
no stretch code is imported — so you can prototype a fresh idea, throw it away, or iterate without ever
touching Lab 1. The two labs share **no code path**: Lab 2 cannot regress the stretch-heatmap work,
and Lab 1 cannot constrain Lab 2.

## What's in it right now (only the neutral plumbing)

- **Document loading** — the real interactive CutTool's input, without the CutTool. Reuses the shared
  `features/lab/labFixtures` loader, so it reads the dev `test_file/*.riverify` fixtures (via the
  `stretch-lab-fixtures` Vite plugin) with a fallback to saved projects, identical to Lab 1.
- **A plain 3D mesh viewport** — just the mesh + its edges, orbit/pan, and a hover readout (face index
  + counts). No heatmap, no seam overlays, no UV pane.
- **In-memory only** — nothing is persisted, and the Cutter is untouched.

That's it. There is **no stretch metric, no heatmap, no seam rebuild, no fabric panel** — those are the
Lab 1 features deliberately left out (see the module header in `Lab2.tsx` for the "add only if needed"
list).

## Files

- `app/src/features/lab2/Lab2.tsx` — the page (`Lab2`) + a standalone `Lab2Viewport`. The only file.
  Wired via `import { Lab2 } from './features/lab2/Lab2'` and `<Route path="/lab2" element={<Lab2 />} />`
  in `App.tsx`, plus the "Stretch lab 2" dashboard link and one `.workspace.lab2 .lab-cut` CSS rule.

## How to use it

- Open **`/lab2`** (or click "Stretch lab 2" on the dashboard) and `npm run dev` running for fixtures.
- Load a document from the picker; the mesh renders. That is the whole feature today.
- To experiment: add a module under `app/src/features/lab2/` and wire it into `Lab2.tsx`. Keep new
  experiment code in `lab2/` — do **not** import from `features/lab/` unless you consciously decide to
  share, so the two labs stay independent.

## Verification

- `npx tsc -b` exit 0.
- `npx oxlint src/features/lab2` → 0 warnings / 0 errors.
- Full geometry + lab suite still green (82 tests) — Lab 2 is additive and touches no shared logic.
- `/lab` (Stretch lab 1) is unchanged.

## Intentionally not built

- Any stretch metric or heatmap (that is Lab 1's job, and already lives in `features/lab/`).
- Any link from Lab 2 back into Lab 1's code, so an experiment here can be deleted freely.
