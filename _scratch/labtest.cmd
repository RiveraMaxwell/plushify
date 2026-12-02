@echo off
cd /d d:\source_code\plushify\app
call npx vitest run --config vitest.config.ts src/features/lab > ..\_scratch\lab.log 2>&1
echo LAB_EXIT=%errorlevel% >> ..\_scratch\lab.log
