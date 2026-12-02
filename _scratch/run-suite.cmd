@echo off
rem run-suite.cmd — full vitest suite detached, logging to _scratch/suite-after.txt.
cd /d d:\source_code\plushify
if exist _scratch\suite-after.txt del _scratch\suite-after.txt
start "" /b cmd /c "cd /d d:\source_code\plushify\app && npx vitest run > d:\source_code\plushify\_scratch\suite-after.txt 2>&1"
echo suite-launched
