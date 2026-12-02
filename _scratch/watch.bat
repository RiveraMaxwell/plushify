@echo off
cd /d d:\source_code\plushify
:wait
findstr /c:"EXIT=" plog.txt >nul 2>&1
if errorlevel 1 (
  ping -n 10 127.0.0.1 >nul
  goto wait
)
call app\node_modules\.bin\vite-node.cmd nesting\lab\view.ts > watch.log 2>&1
echo VIEW_DONE >> watch.log
