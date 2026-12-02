@echo off
cd /d d:\source_code\plushify\app
echo ---LINT > d:\source_code\plushify\_scratch\checks-meshopt.txt
call npx oxlint >> d:\source_code\plushify\_scratch\checks-meshopt.txt 2>&1
echo LINT-EXIT=%ERRORLEVEL% >> d:\source_code\plushify\_scratch\checks-meshopt.txt
echo ---TSC >> d:\source_code\plushify\_scratch\checks-meshopt.txt
call npx tsc -b >> d:\source_code\plushify\_scratch\checks-meshopt.txt 2>&1
echo TSC-EXIT=%ERRORLEVEL% >> d:\source_code\plushify\_scratch\checks-meshopt.txt
