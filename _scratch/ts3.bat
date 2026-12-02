@echo off
cd /d d:\source_code\plushify\app
call npx tsc --noEmit -p tsconfig.app.json --pretty false 1> d:\source_code\plushify\_scratch\t7.txt 2>&1
echo MARK%ERRORLEVEL% >> d:\source_code\plushify\_scratch\t7.txt
