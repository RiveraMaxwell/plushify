@echo off
cd /d d:\source_code\plushify\app
call npx tsc -b > d:\source_code\plushify\_scratch\tsc.log 2>&1
echo TSC_EXIT=%ERRORLEVEL% >> d:\source_code\plushify\_scratch\tsc.log
call npx vitest run --config vitest.config.ts > d:\source_code\plushify\_scratch\vitest.log 2>&1
echo VITEST_EXIT=%ERRORLEVEL% >> d:\source_code\plushify\_scratch\vitest.log
