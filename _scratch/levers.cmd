@echo off
rem levers.cmd — the two remaining S3 levers, measured on the same engine, budget and seed ladder.
rem   ROT  : --rotate            (allowed_orientations [0,90,180,270]), both scales
rem   PAGE : --columns 1         (per-page block), pages scale only — the yard arm has no columns
rem Shards are kept: audit-check.mjs and sweep-compare.cjs both read them.
setlocal
cd /d d:\source_code\plushify
if exist _scratch\sparrow-data-ROT.jsonl del _scratch\sparrow-data-ROT.jsonl
if exist _scratch\sparrow-data-PAGE.jsonl del _scratch\sparrow-data-PAGE.jsonl
if exist _scratch\levers.txt del _scratch\levers.txt
call npx vite-node _scratch/sparrow-probe.ts agumon,dragonite,grovyle,latias,miltank,primarina,umbreon ROT --rotate --sweep > _scratch\levers.txt 2>&1
call npx vite-node _scratch/sparrow-probe.ts agumon,dragonite,grovyle,latias,miltank,primarina,umbreon PAGE --columns 1 --scale pages --sweep >> _scratch\levers.txt 2>&1
echo LEVERS_DONE >> _scratch\levers.txt
