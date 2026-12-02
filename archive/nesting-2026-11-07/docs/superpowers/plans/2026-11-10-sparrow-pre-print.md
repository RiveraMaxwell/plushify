# Sparrow Pre-Print Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Add `/pre-print`, a temporary Sparrow-backed print workspace for one fixture or saved project at a time, without changing production Print behavior or project settings.

**Architecture:** Reuse Lab2's source enumeration and loading, and reuse the existing print UI where a minimal input/layout seam permits. Add a distinct Sparrow print-layout function that takes temporary settings and does not mutate or persist the source project. Keep `/pre-print` separate from production routes and `/lab2` batch comparison.

**Tech Stack:** React 19, React Router 7, TypeScript, existing Sparrow WASM client, Vitest, Testing Library, Vite.

**Spec:** `app/docs/superpowers/specs/2026-11-10-sparrow-pre-print-design.md`

## Global Constraints

- Keep app-specific project loading, test controls, and route integration in app source.
- Keep WASM bindings, binary, worker, and Rust bridge in `app/packages/sparrow-wasm`.
- Do not archive `/pre-print` or its implementation. **Superseded 2026-11-15 — see the
  `sparrow-adoption-plan.md` §5.2 / §5.7 / D6 change: retire `/pre-print` once workspace Print
  adopts the Sparrow layout, keeping only the shared adapter and its production tests.**
- Do not modify the production Print route, project persistence schema, or normal print settings.
- Use existing dependencies and patterns; no new dependencies.

---

### Task 1: Temporary Sparrow layout inputs

**Files:**
- Modify: `app/src/features/print/printLayout.ts`
- Test: `app/src/features/print/printLayout.test.ts` (or existing focused print-layout test file)

**Interfaces:**
- Consume existing `ProductionDocument`, `PaperSize`, `AdvancedPrintSettings`, and Sparrow client APIs.
- Produce an async pre-print layout entry point taking a project and temporary paper/allowance/margin/overlap overrides; return the existing page/layout shape plus solver error information or a rejected error that the route can display. Never mutate the project.

- [ ] Read current Sparrow print and tile APIs; write a focused test with a valid project asserting the override values reach layout and source `productionProfile` remains unchanged.
- [ ] Add a test that a Sparrow rejection remains visible to the caller and is not replaced by production shelf packing.
- [ ] Run the focused test and confirm it fails for the missing pre-print entry point.
- [ ] Implement the smallest layout entry point, adapting temporary inputs over resolved project settings and using existing Sparrow conversion/cache helpers.
- [ ] Run the focused tests and confirm they pass; run the existing print-layout tests.

### Task 2: Pre-print route and source controls

**Files:**
- Create: `app/src/features/print/PrePrintPage.tsx`
- Modify: `app/src/App.tsx`
- Reuse: `app/src/features/lab/sources.ts`, `app/src/features/lab/runLab.ts`, `app/src/hooks/useProjects.ts`
- Test: `app/src/features/print/PrePrintPage.test.tsx`

**Interfaces:**
- Use `fixtureNames`, `fixtureSource`, and `savedSource` from `lab/sources.ts`.
- Convert sources to `ProductionDocument` through the existing `LabSource.load()`.
- Route at `/pre-print`; saved source offers `/workspace/:id` link; fixtures and saved projects are selectable individually.

- [ ] Write route tests for the picker, fixture selection, saved project selection/Open project link, unavailable source, invalid production document, and no sources.
- [ ] Run the tests and confirm they fail because `/pre-print` does not exist.
- [ ] Add the route and page. Handle loading and source errors visibly; do not add all-fixture batch mode.
- [ ] Confirm tests pass and `/lab2` route behavior remains unchanged.

### Task 3: Temporary controls and print rendering

**Files:**
- Modify: `app/src/features/print/PrintStudio.tsx` only if a small explicit layout/configuration seam is needed; production defaults and callbacks remain unchanged.
- Modify: `app/src/features/print/PrePrintPage.tsx`
- Test: `app/src/features/print/PrePrintPage.test.tsx` and focused print-layout tests.

**Interfaces:**
- Pre-print state holds paper size, pattern seam allowance, page margin, and tile overlap for the current page session.
- Pass temporary state to the Sparrow layout path only. Never call a project profile-save callback from pre-print.
- Reuse existing print preview/render components; show Sparrow errors in an accessible visible state.

- [ ] Add tests that changing each temporary setting updates the requested layout input while leaving the selected project unchanged.
- [ ] Add a test that solver failure displays an error and no unrelated production layout is shown.
- [ ] Implement the four controls using existing print control conventions and connect them to the Sparrow layout function.
- [ ] Test print preview layout plus back/navigation link and verify the normal Print workspace is unaffected.

### Task 4: Verification

**Files:**
- No further source files unless a failing focused check reveals a necessary scoped fix.

- [ ] Run focused route and print-layout tests.
- [ ] Run `npm test -- --run` from `app` (equivalently `npm run test -- --run` if supported by the repository script).
- [ ] Run `npm run lint` from `app`.
- [ ] Run `npm run build` from `app`.
- [ ] Review the final diff and confirm production Print behavior and persistence schema are unchanged.