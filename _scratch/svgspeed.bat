@echo off
cd /d d:\source_code\plushify
call app\node_modules\.bin\vite-node.cmd _scratch\svg-speed.ts > _scratch\svgspeed.txt 2>&1
echo EXIT=%ERRORLEVEL% >> _scratch\svgspeed.txt
