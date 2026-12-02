@echo off
cd /d d:\source_code\plushify
call app\node_modules\.bin\vite-node.cmd %* > nest.log 2>&1
echo EXIT=%ERRORLEVEL% >> nest.log
