@echo off
cd /d d:\source_code\plushify\app
call npx tsc --noEmit -p tsconfig.app.json > ..\_scratch\tsc.txt 2>&1
echo ===TSC-EXIT %ERRORLEVEL%%=>> ..\_scratch\tsc.txt
