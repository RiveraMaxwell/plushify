@echo off
cd /d %~dp0..
call app\node_modules\.bin\vite-node.cmd _scratch\cols.ts > cols.out.txt 2>&1
echo COLS_DONE >> cols.out.txt
