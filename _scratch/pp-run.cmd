@echo off
cd /d D:\source_code\plushify
node app\node_modules\vite-node\vite-node.mjs _scratch\pp-direct.mts %1 > _scratch\pp-%1.log 2>&1
echo EXIT %ERRORLEVEL% >> _scratch\pp-%1.log
