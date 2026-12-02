@echo off
cd /d d:\source_code\plushify
call app\node_modules\.bin\vite-node.cmd _scratch\ladder-cost.ts > _scratch\ladder.txt 2>&1
echo EXIT=%ERRORLEVEL% >> _scratch\ladder.txt
