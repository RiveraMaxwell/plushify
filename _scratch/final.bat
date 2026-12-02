@echo off
cd /d d:\source_code\plushify\app
echo === TSC === > ..\_scratch\final2.txt
call npx tsc --noEmit -p tsconfig.app.json >> ..\_scratch\final2.txt 2>&1
echo TSC-EXIT=%ERRORLEVEL% (0 means clean) >> ..\_scratch\final2.txt
echo === BUILD === >> ..\_scratch\final2.txt
call npm run build >> ..\_scratch\final2.txt 2>&1
echo BUILD-EXIT=%ERRORLEVEL% >> ..\_scratch\final2.txt
echo ALL-DONE >> ..\_scratch\final2.txt
call npx tsc --noEmit -p tsconfig.app.json >> ..\_scratch\final.txt 2>&1
echo TSC-EXIT %ERRORLEVEL%>> ..\_scratch\final.txt
echo === VITEST === >> ..\_scratch\final.txt
call npx vitest run --config vitest.config.ts --reporter=dot >> ..\_scratch\final.txt 2>&1
echo VITEST-EXIT %ERRORLEVEL%>> ..\_scratch\final.txt
echo === BUILD === >> ..\_scratch\final.txt
call npm run build >> ..\_scratch\final.txt 2>&1
echo BUILD-EXIT %ERRORLEVEL%>> ..\_scratch\final.txt
echo ALL-DONE >> ..\_scratch\final.txt
