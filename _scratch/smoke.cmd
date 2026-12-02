@echo off
rem smoke.cmd — validate the two new probe levers on one fixture before any sweep.
rem   1. BASE: no lever. The baked path must reproduce the S2 standard numbers (agumon yard 3, pages ~40).
rem   2. ROT:  --rotate. The engine guarantees a feasible layout, so a wrong rotation map shows up as
rem      audit overlaps. 0/0/0 is the pass condition; anything else is a math bug, not a result.
rem Runs in the foreground of the detached process — no inner `start`, which double-detaches and
rem stalls the caller. Shards are deleted up front and again at the end, so they never reach
rem sweep-compare.cjs.
setlocal
cd /d d:\source_code\plushify
if exist _scratch\sparrow-data-SMOKE-BASE.jsonl del _scratch\sparrow-data-SMOKE-BASE.jsonl
if exist _scratch\sparrow-data-SMOKE-ROT.jsonl del _scratch\sparrow-data-SMOKE-ROT.jsonl
if exist _scratch\smoke.txt del _scratch\smoke.txt
call npx vite-node _scratch/sparrow-probe.ts agumon SMOKE-BASE --sweep > _scratch\smoke.txt 2>&1
call npx vite-node _scratch/sparrow-probe.ts agumon SMOKE-ROT --rotate --sweep >> _scratch\smoke.txt 2>&1
echo SMOKE_DONE >> _scratch\smoke.txt
del _scratch\sparrow-data-SMOKE-BASE.jsonl _scratch\sparrow-data-SMOKE-ROT.jsonl

