@echo off
cd /d d:\source_code\plushify\app
call npx vitest run --config vitest.config.ts %1 > d:\source_code\scratchpad\%2.log 2>&1
echo EXIT %ERRORLEVEL% >> d:\source_code\scratchpad\%2.log
