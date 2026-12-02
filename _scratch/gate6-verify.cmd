@echo off
rem gate6-verify.cmd — tsc + full suite detached, for the gate-6 / clock-clause recalibration turns. Temp; delete after.
cd /d d:\source_code\plushify
if exist _scratch\tsc-gate6.txt del _scratch\tsc-gate6.txt
if exist _scratch\suite-gate6.txt del _scratch\suite-gate6.txt
start "" /b cmd /c "cd /d d:\source_code\plushify\app && npx tsc --noEmit -p tsconfig.app.json > d:\source_code\plushify\_scratch\tsc-gate6.txt 2>&1 && echo TSC_CLEAN>>d:\source_code\plushify\_scratch\tsc-gate6.txt"
start "" /b cmd /c "cd /d d:\source_code\plushify\app && npx vitest run > d:\source_code\plushify\_scratch\suite-gate6.txt 2>&1"
echo launched
