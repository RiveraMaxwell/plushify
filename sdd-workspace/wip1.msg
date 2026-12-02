Remove stretch-heatmap diagnostics and per-face stretch data

- delete stretchHeatmapLog.ts (pushLog/downloadLog console+JSON dump facility)
- calculateStretch: drop perFace array; score is a single-pass area-weighted RMS of per-face deviation; tests re-anchored on score/worstFace
- seams.ts: drop seam-rebuild console/structured logging
- CutTool: stop recomputing stretch diagnostics while the tool is active
- viewportTools.test: heatmap label asserts match the legend removal