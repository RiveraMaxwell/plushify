@echo off
cd /d d:\source_code\plushify
call app\node_modules\.bin\vite-node.cmd _scratch\nfp-dedupe.ts > _scratch\dedupe.txt 2>&1
echo EXIT=%ERRORLEVEL% >> _scratch\dedupe.txt
