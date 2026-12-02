@echo off
cd /d d:\source_code\plushify\app
npx vitest run --config vitest.config.ts src/features/lab src/features/print > d:\source_code\plushify\_scratch\pA-lab.txt 2>&1
echo DONE_%ERRORLEVEL% >> d:\source_code\plushify\_scratch\pA-lab.txt