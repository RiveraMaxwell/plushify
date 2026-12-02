@echo off
cd /d d:\source_code\plushify\app
npx tsc -b > d:\source_code\plushify\_scratch\pA-tsc.txt 2>&1
echo DONE_%ERRORLEVEL% >> d:\source_code\plushify\_scratch\pA-tsc.txt