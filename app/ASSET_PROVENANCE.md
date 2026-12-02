# Asset Provenance

This document covers visual and binary assets shipped directly by Riverify.
Package-manager dependencies are governed by their own package licenses.

## Project-authored assets

The following files are simple SVG drawings authored for this repository:

- `public/favicon.svg`
- `public/brand-mark.svg`
- `public/orientation-arrow.svg`
- `public/editor-icons/overview.svg`
- `public/editor-icons/seams.svg`
- `public/editor-icons/pattern.svg`
- `public/editor-icons/colors.svg`
- `public/editor-icons/markings.svg`
- `public/editor-icons/size.svg`
- `public/editor-icons/print.svg`

They are distributed under the same license as the Riverify source code.

## Brand mark

Every logo in the app (topbar, lab header, editor rail) is `public/brand-mark.svg`
rendered into a `.brand-mark` box (App.css). Rebranding = replace that one file:
keep it square, keep a transparent background, and it scales into the box as-is.
No code change is needed to swap the artwork.

The human size reference is generated at runtime from Three.js primitives in
`src/features/size/HumanReference.tsx`; it has no separate binary asset.

## Fonts

Riverify does not ship font files or request web fonts. It uses local fallback
families provided by the user's operating system.
