# Production allowance geometry policy

## Current boundary

`features/print/productionCompiler.ts` separates contour extraction, allowance, nesting, and tiling behind strategy ports. A contour is rejected when it has fewer than three points, non-finite coordinates, near-zero signed area (absolute area at or below `1e-9`), or a self-intersection.

## Offset implementation, policy, and limits

Production allowance uses `clipper-lib` **6.4.2** (Boost Software License 1.0) through `features/print/clipperOffset.ts`. The adapter converts centimeters to scaled integer coordinates (`1,000,000` integer units per centimeter), applies closed-polygon offsets with miter joins and miter limit `2`, then converts the largest returned contour back to centimeters. Package/version/license/repository provenance is recorded in `THIRD_PARTY_NOTICES.md`.

Input contours must be simple, closed polygons represented without a repeated final point. Holes are identified by loop orientation and offset inward. Coordinates whose scaled values are not safe integers are rejected. Callers must treat any compiler `allowance` issue as a blocked production result rather than silently emitting the contour.

## Acceptance and future replacement

The adapter is covered by deterministic concave-contour immutability tests, and the production compiler is covered by adverse/randomized concave, holed, narrow, near-degenerate, scale-invariance, finite-output, and invalid-contour-reporting tests. Maintain the dependency lock and rerun those tests for any library upgrade.