@echo off
rem sweep-run.cmd — the §14 preset sweep, fast arm, detached. Temp; delete after.
cd /d d:\source_code\plushify
if exist _scratch\sparrow-data-FAST.jsonl del _scratch\sparrow-data-FAST.jsonl
if exist _scratch\sweep-run.txt del _scratch\sweep-run.txt
start "" /b cmd /c "cd /d d:\source_code\plushify && npx vite-node _scratch/sparrow-probe.ts agumon,dragonite,grovyle,latias,miltank,primarina,umbreon FAST --preset fast --sweep > d:\source_code\plushify\_scratch\sweep-run.txt 2>&1"
echo launched
