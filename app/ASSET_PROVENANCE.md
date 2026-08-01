# Asset Provenance

This document covers visual and binary assets shipped directly by Stitchform.
Package-manager dependencies are governed by their own package licenses.

## Project-authored assets

The following files are simple SVG drawings authored for this repository:

- `public/favicon.svg`
- `public/orientation-arrow.svg`
- `public/editor-icons/overview.svg`
- `public/editor-icons/seams.svg`
- `public/editor-icons/pattern.svg`
- `public/editor-icons/colors.svg`
- `public/editor-icons/markings.svg`
- `public/editor-icons/size.svg`
- `public/editor-icons/print.svg`

They are distributed under the same license as the Stitchform source code.

The human size reference is generated at runtime from Three.js primitives in
`src/features/size/HumanReference.tsx`; it has no separate binary asset.

## Removed unresolved assets

The provenance pass removed the unused Vite/React starter artwork, an unused
social-icon sprite, an unused hero image, the old GLB human mesh, and the public
archive-password file. None are included in production output.

## Fonts

Stitchform does not ship font files or request web fonts. It uses local fallback
families provided by the user's operating system.

## Archive separation

No file under `archive/` is part of the application distribution. A SHA-256
comparison found no exact match between the audited app assets and Archive
assets before unresolved app assets were removed.