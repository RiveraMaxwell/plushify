@echo off
cd /d d:\source_code\plushify\app
call npx vitest run src/features/print src/cloud --config vitest.config.ts > ..\_scratch\perrow-wide2.txt 2>&1
echo EXITCODE=%ERRORLEVEL% >> ..\_scratch\perrow-wide2.txt
