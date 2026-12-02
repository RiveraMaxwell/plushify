Fix type errors in seam-mark port and stretch tests

- productionCompiler: allowedContours typed Vec2[][][] — allowance-offset contours are plain points, not {idx, point} loops
- seamMarks: drop vestigial pieceName param from computeSeamMarks (labels come from pieceNames only); seamMarkSvg returns Element[] (createElementNS with a runtime string namespace); unused forEach idx removed
- printLayout: call site updated for the new signature
- seams.test: unused faceId callback params removed

npx tsc -b clean; vitest print+geometry 52/52; oxlint 0/0; vite build ok