@echo off
cd /d d:\source_code\plushify\app
call npx vitest run --config vitest.config.ts src/features/preparation/sampleProject.test.ts > ..\_scratch\sample.log 2>&1
echo SAMPLE_EXIT=%errorlevel% >> ..\_scratch\sample.log
