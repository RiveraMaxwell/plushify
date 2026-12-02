@echo off
cd /d d:\source_code\plushify
call app\node_modules\.bin\vite-node.cmd _scratch\tuned-levers.ts > _scratch\tuned-levers.txt 2>&1
echo EXIT=%ERRORLEVEL% >> _scratch\tuned-levers.txt
