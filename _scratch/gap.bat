@echo off
cd /d d:\source_code\plushify
call app\node_modules\.bin\vite-node _scratch\gap-probe.ts %* > _scratch\gap.txt 2>&1
echo EXIT=%ERRORLEVEL% >> _scratch\gap.txt
