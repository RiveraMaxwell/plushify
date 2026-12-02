@echo off
cd /d d:\source_code\plushify
call app\node_modules\.bin\vite-node _scratch\batch-check.ts > _scratch\batch.txt 2>&1
echo EXIT=%ERRORLEVEL% >> _scratch\batch.txt
