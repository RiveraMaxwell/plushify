@echo off
cd /d d:\source_code\plushify
call app\node_modules\.bin\vite-node _scratch\tile-probe.ts %* > _scratch\tile.txt 2>&1
echo EXIT=%ERRORLEVEL% >> _scratch\tile.txt
