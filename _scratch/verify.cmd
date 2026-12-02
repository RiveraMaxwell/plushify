@echo off
rem verify.cmd — tsc, oxlint, full vitest suite; one log, sequential, no contention.
cd /d d:\source_code\plushify\app
echo === tsc -b ===
call npx tsc -b
echo TSC_EXIT=%errorlevel%
echo === oxlint ===
call npx oxlint
echo OXLINT_EXIT=%errorlevel%
echo === vitest run ===
call npx vitest run --config vitest.config.ts
echo VITEST_EXIT=%errorlevel%
echo === VERIFY DONE ===
