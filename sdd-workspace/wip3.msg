Bake piece name/ID labels into the 3D texture

- pieceInfoLabels.ts: per-piece pill footprint via largestInscribedCircle, font = 20% of smaller UV side, min readable font 5 (skip unreadable pieces)
- uvMirror: extract isMirroredCopy for reuse
- PatternWorkspace: per-piece <g> grouping so labels render above seams