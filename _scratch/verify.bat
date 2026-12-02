@echo off
cd /d d:\source_code\plushify\app
echo MARK-TSC-START > ..\_scratch\verify.txt
call npx tsc --noEmit -p tsconfig.app.json >> ..\_scratch\verify.txt 2>&1
echo MARK-TSC-END code=%ERRORLEVEL% ok>> ..\_scratch\verify.txt
echo MARK-BUILD-START ok>> ..\_scratch\verify.txt
call npm run build >> ..\_scratch\verify.txt 2>&1
echo MARK-BUILD-END code=%ERRORLEVEL% ok>> ..\_scratch\verify.txt
echo RUN-COMPLETE ok>> ..\_scratch\verify.txt