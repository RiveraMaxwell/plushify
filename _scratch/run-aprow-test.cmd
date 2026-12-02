@echo off
cd /d d:\source_code\plushify\app
call npx vitest run src/features/print/prePrintLayout.test.ts src/features/print/printLayout.test.ts --config vitest.config.ts > ..\_scratch\aprow-test.txt 2>&1
echo EXITCODE=%ERRORLEVEL% >> ..\_scratch\aprow-test.txt
call npx tsc -b > ..\_scratch\aprow-tsc.txt 2>&1
echo EXITCODE=%ERRORLEVEL% >> ..\_scratch\aprow-tsc.txt
