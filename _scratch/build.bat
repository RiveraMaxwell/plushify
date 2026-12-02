@echo off
cd /d d:\source_code\plushify\app
call npm run build > d:\source_code\plushify\_scratch\build.log 2>&1
echo EXIT=%ERRORLEVEL% >> d:\source_code\plushify\_scratch\build.log
