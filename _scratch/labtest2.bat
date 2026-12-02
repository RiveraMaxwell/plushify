@echo off
cd /d d:\source_code\plushify\app
call npx vitest run --config vitest.config.ts src/features/lab src/features/workbench/toolRegistry.test.ts > d:\source_code\plushify\_scratch\labtest2.txt 2>&1
echo EXIT=%ERRORLEVEL% >> d:\source_code\plushify\_scratch\labtest2.txt