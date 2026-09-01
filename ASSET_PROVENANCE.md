# Asset Provenance

This document covers visual and binary assets shipped directly by Riverify.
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

They are distributed under the same license as the Riverify source code.

The human size reference is generated at runtime from Three.js primitives in
`src/features/size/HumanReference.tsx`; it has no separate binary asset.

## Fonts

Riverify does not ship font files or request web fonts. It uses local fallback
families provided by the user's operating system.
