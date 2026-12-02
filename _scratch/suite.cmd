@echo off
cd /d d:\source_code\plushify\app
call npx vitest run --config vitest.config.ts > ..\_scratch\suite.log 2>&1
echo SUITE_EXIT=%errorlevel% >> ..\_scratch\suite.log
