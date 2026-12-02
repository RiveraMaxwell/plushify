@echo off
rem threads-run.cmd — §13 (7) full sweep: 7 fixtures x 2 scales x 3 seeds @ 30 s, threads arm.
rem Detached; writes _scratch/sparrow-data-THREADS.jsonl and _scratch/threads-run.txt.
setlocal
cd /d d:\source_code\plushify
if exist _scratch\sparrow-data-THREADS.jsonl del _scratch\sparrow-data-THREADS.jsonl
if exist _scratch\threads-run.txt del _scratch\threads-run.txt
start "" /b cmd /c "cd /d d:\source_code\plushify && npx vite-node _scratch/sparrow-probe.ts agumon,dragonite,grovyle,latias,miltank,primarina,umbreon THREADS --threads 3 --sweep > d:\source_code\plushify\_scratch\threads-run.txt 2>&1"
echo launched THREADS sweep
