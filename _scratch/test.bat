@echo off
cd /d d:\source_code\plushify\app
call npm test > d:\source_code\plushify\_scratch\test.log 2>&1
echo EXIT=%ERRORLEVEL% >> d:\source_code\plushify\_scratch\test.log
