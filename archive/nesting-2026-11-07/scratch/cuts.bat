@echo off
cd /d d:\source_code\plushify
call app\node_modules\.bin\vite-node _scratch\cuts-probe.ts %* > _scratch\cuts.txt 2>&1
echo EXIT=%ERRORLEVEL% >> _scratch\cuts.txt