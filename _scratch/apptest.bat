@echo off
rem The app's whole suite, into _scratch/all-tests.txt (it outlives one tool call's timeout).
cd /d d:\source_code\plushify\app
set NO_COLOR=1
call npx vitest run --config vitest.config.ts > d:\source_code\plushify\_scratch\all-tests.txt 2>&1
echo ===TEST-EXIT %ERRORLEVEL%=>> d:\source_code\plushify\_scratch\all-tests.txt
