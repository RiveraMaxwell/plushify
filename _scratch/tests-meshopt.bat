@echo off
cd /d d:\source_code\plushify\app
call npx vitest run --reporter=basic > d:\source_code\plushify\_scratch\tests-meshopt.txt 2>&1
echo TEST-EXIT=%ERRORLEVEL% >> d:\source_code\plushify\_scratch\tests-meshopt.txt
