@echo off
cd /d d:\source_code\plushify\app
call npx vitest run --config vitest.config.ts src/features/lab/sparrowClient.test.ts > d:\source_code\plushify\_scratch\s7-pool.txt 2>&1
echo POOL_EXIT=%ERRORLEVEL% >> d:\source_code\plushify\_scratch\s7-pool.txt
