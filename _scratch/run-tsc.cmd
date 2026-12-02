@echo off
cd /d d:\source_code\plushify\app
call npx tsc -b > ..\_scratch\w-tsc3.txt 2>&1
echo EXITCODE=%ERRORLEVEL% >> ..\_scratch\w-tsc3.txt
