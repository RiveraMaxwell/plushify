@echo off
cd /d d:\source_code\plushify\app
call npx tsc --noEmit -p tsconfig.app.json > ..\_scratch\tsc2.log 2>&1
echo TSC_EXIT=%errorlevel% >> ..\_scratch\tsc2.log
