@echo off
cd /d d:\source_code\plushify\app
call npx vitest run --config vitest.config.ts src/features/lab/lab.test.tsx > d:\source_code\plushify\_scratch\s7-lab1.txt 2>&1
echo LAB1_EXIT=%ERRORLEVEL% >> d:\source_code\plushify\_scratch\s7-lab1.txt
