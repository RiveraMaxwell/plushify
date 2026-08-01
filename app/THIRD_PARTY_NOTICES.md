# Third-Party Notices

Stitchform does not currently ship standalone third-party visual assets.

Runtime and development libraries installed through npm retain their respective
licenses and notices. See `package.json`, `package-lock.json`, and each package's
license metadata for the authoritative dependency list.

## Production geometry

- **clipper-lib 6.4.2** — JavaScript translation of Clipper polygon clipping and
  offsetting; repository: `https://github.com/junmer/clipper-lib`; package license:
  **Boost Software License 1.0 (BSL-1.0)**. It is used only for closed-contour seam
  allowance in `src/features/print/clipperOffset.ts`.
- **@types/clipper-lib 6.4.0** — TypeScript declaration package for the dependency.