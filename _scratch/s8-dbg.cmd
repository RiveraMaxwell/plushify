@echo off
cd /d d:\source_code\plushify\app
call npx vitest run --config vitest.config.ts src/features/lab/zzdebug.test.ts > d:\source_code\plushify\_scratch\s8-dbg.txt 2>&1
echo DBG_EXIT=%ERRORLEVEL% >> d:\source_code\plushify\_scratch\s8-dbg.txt
