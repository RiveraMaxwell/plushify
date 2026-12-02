@echo off
cd /d d:\source_code\plushify
call app\node_modules\.bin\vite-node nesting\lab\compare.ts --skip-svgnest > _scratch\harness.txt 2>&1
echo EXIT=%ERRORLEVEL% >> _scratch\harness.txt
