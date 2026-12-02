@echo off
cd /d %~dp0..
call app\node_modules\.bin\vite-node.cmd nesting\lab\stack-probe.ts > probe.out.txt 2>&1
echo PROBE_DONE >> probe.out.txt
call app\node_modules\.bin\vite-node.cmd nesting\lab\compare.ts --print-only --keep-report > plog.txt 2>&1
echo EXIT=%ERRORLEVEL% >> plog.txt
call app\node_modules\.bin\vite-node.cmd nesting\lab\view.ts >> watch.log 2>&1
echo VIEW_DONE >> watch.log
