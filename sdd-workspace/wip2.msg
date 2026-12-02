Print seam-junction marks with ticks and neighbor labels

- seamMarks.ts: getConnectedPatterns (UV vertex -> connected pieces, templateId-resolved) + computeSeamMarks (port of old bundle Mt 4328-4433: junction detection, bisector tick, prv-intersect-cur label)
- printLayout: boundaryLoops returns {idx, point}[][] so marks can address junction vertices; PrintPiece.seamMarks threaded through buildPiece
- productionCompiler: map loop points before allowance offsetting
- PrintStudio: render print-seam-marks group (dot/tick/label) per piece
- clipperOffset: treat the loop-closing edge as a valid offset edge
- type fixes: allowedContours typed Vec2[][][]; seamMarkSvg returns Element[]; vestigial pieceName param dropped