@echo off
cd /d d:\source_code\plushify\app
call npx vitest run --config vitest.config.ts --reporter=dot > ..\_scratch\tests.txt 2>&1
echo ===VITEST-EXIT %ERRORLEVEL%%=>> ..\_scratch\tests.txt
