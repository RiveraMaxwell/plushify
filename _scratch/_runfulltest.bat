@echo off
cd /d d:\source_code\plushify\app
npx vitest run --config vitest.config.ts > d:\source_code\plushify\_scratch\_labfulltest.txt 2>&1
echo EXITCODE=%ERRORLEVEL% >> d:\source_code\plushify\_scratch\_labfulltest.txt
