@echo off
cd /d d:\source_code\plushify
call app\node_modules\.bin\vite-node.cmd _scratch\batch-timing.ts > _scratch\timing.txt 2>&1
echo EXIT=%ERRORLEVEL% >> _scratch\timing.txt
