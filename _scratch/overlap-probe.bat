@echo off
cd /d d:\source_code\plushify
call app\node_modules\.bin\vite-node _scratch\overlap-probe.ts > _scratch\overlap-probe.txt 2>&1
echo EXIT=%ERRORLEVEL% >> _scratch\overlap-probe.txt
