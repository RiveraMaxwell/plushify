@echo off
cd /d d:\source_code\plushify
call app\node_modules\.bin\vite-node.cmd _scratch\gravity-probe.ts %* > _scratch\gravity.txt 2>&1
echo EXIT=%ERRORLEVEL% >> _scratch\gravity.txt
