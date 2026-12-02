@echo off
cd /d d:\source_code\plushify\app
call npm test > ..\_scratch\task4-npm-test.txt 2>&1
echo EXITCODE=%ERRORLEVEL% >> ..\_scratch\task4-npm-test.txt
call npx tsc -b > ..\_scratch\task4-tsc.txt 2>&1
echo EXITCODE=%ERRORLEVEL% >> ..\_scratch\task4-tsc.txt
