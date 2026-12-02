@echo off
cd /d d:\source_code\plushify
set LAB_PROGRESS=1
call app\node_modules\.bin\vite-node.cmd nesting\lab\compare.ts --skip-svgnest --keep-report > plog.txt 2>&1
echo EXIT=%ERRORLEVEL% >> plog.txt
call app\node_modules\.bin\vite-node.cmd nesting\lab\view.ts >> watch.log 2>&1
echo VIEW_DONE >> watch.log
