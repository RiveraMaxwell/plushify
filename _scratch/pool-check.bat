@echo off
rem L3/L4 at fixture scale in Node, into _scratch/pool-check.txt (mirrors tuned-levers.bat).
cd /d d:\source_code\plushify
call app\node_modules\.bin\vite-node.cmd _scratch\pool-check.ts > _scratch\pool-check.txt 2>&1
echo EXIT=%ERRORLEVEL% >> _scratch\pool-check.txt
