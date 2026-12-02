@echo off 
cd /d d:\source_code\plushify\app 
call npm test > ..\_scratch\full-suite2.txt 2>&1 
echo EXITCODE=%ERRORLEVEL% >> ..\_scratch\full-suite2.txt
