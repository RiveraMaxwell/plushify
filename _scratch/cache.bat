@echo off
cd /d d:\source_code\plushify
call app\node_modules\.bin\vite-node.cmd _scratch\cache-probe.ts %* > _scratch\cache.txt 2>&1
echo EXIT=%ERRORLEVEL% >> _scratch\cache.txt
