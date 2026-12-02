@echo off
cd /d d:\source_code\plushify
call node app\node_modules\vite-node\vite-node.mjs _scratch\auto-row-probe.ts > _scratch\auto-row-probe.txt 2>&1
echo EXITCODE=%ERRORLEVEL% >> _scratch\auto-row-probe.txt
