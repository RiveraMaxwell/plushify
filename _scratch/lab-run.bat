@echo off
cd /d d:\source_code\plushify
call app\node_modules\.bin\vite-node _scratch\lab-run.ts %* > _scratch\lab-run.txt 2>&1
echo EXIT=%ERRORLEVEL% >> _scratch\lab-run.txt
