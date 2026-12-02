@echo off
cd /d d:\source_code\plushify\app
call npx tsc --noEmit -p tsconfig.app.json > d:\source_code\plushify\_scratch\s7-tsc.txt 2>&1
echo TSC_EXIT=%ERRORLEVEL% >> d:\source_code\plushify\_scratch\s7-tsc.txt
