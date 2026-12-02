@echo off
cd /d d:\source_code\plushify
call app\node_modules\.bin\vite-node _scratch\block-svg.ts > _scratch\block-svg.txt 2>&1
echo EXIT=%ERRORLEVEL% >> _scratch\block-svg.txt
