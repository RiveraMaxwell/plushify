# ADR-004: Cut graph

Cut selection is an explicit graph of source-mesh edge keys. Rebuild operations receive source mesh, cut graph, pieces, and decorations through explicit geometry ports rather than a broad document payload.