@echo off
rem threads-det.cmd — §13 (2): threads determinism arm. 7 fixtures x 2 scales x (3 seeds + 1 re-run).
rem Separate shard (THREADSDET) so the §15 THREADS dataset is not overwritten.
setlocal
cd /d d:\source_code\plushify
if exist _scratch\sparrow-data-THREADSDET.jsonl del _scratch\sparrow-data-THREADSDET.jsonl
if exist _scratch\threads-det.txt del _scratch\threads-det.txt
start "" /b cmd /c "cd /d d:\source_code\plushify && npx vite-node _scratch/sparrow-probe.ts agumon,dragonite,grovyle,latias,miltank,primarina,umbreon THREADSDET --threads 3 --sweep --determinism > d:\source_code\plushify\_scratch\threads-det.txt 2>&1"
echo launched THREADSDET determinism arm
