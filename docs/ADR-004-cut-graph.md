# ADR-004: Cut graph

Cut selection is an explicit graph of source-mesh edge keys. Rebuild operations receive source mesh, cut graph, pieces, and decorations through explicit geometry ports rather than a broad document payload.

Knife cuts splice new vertices, faces, and edges into the source mesh itself, so the cut graph remains purely mesh-edge keys and the document schema is unchanged.
