@echo off
cd /d d:\source_code\plushify\app
call npx vitest run --config vitest.config.ts src/features/preparation/sampleProject.test.ts > d:\source_code\plushify\_scratch\sample-test.txt 2>&1
echo EXIT=%ERRORLEVEL% >> d:\source_code\plushify\_scratch\sample-test.txt
