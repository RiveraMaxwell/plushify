@echo off
cd /d d:\source_code\plushify\app
call npx vitest run --config vitest.config.ts src/features/lab > d:\source_code\plushify\_scratch\s8-lab.txt 2>&1
echo LAB_EXIT=%ERRORLEVEL% >> d:\source_code\plushify\_scratch\s8-lab.txt
