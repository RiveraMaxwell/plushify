@echo off
cd /d d:\source_code\plushify\app
echo ---SHOWCONFIG > d:\source_code\plushify\_scratch\t8.txt
call npx tsc -p tsconfig.app.json --showConfig >> d:\source_code\plushify\_scratch\t8.txt 2>&1
echo EXIT-CONFIG=%ERRORLEVEL% >> d:\source_code\plushify\_scratch\t8.txt
echo ---CHECK >> d:\source_code\plushify\_scratch\t8.txt
call npx tsc -p tsconfig.app.json --pretty false >> d:\source_code\plushify\_scratch\t8.txt 2>&1
echo EXIT-CHECK=%ERRORLEVEL% >> d:\source_code\plushify\_scratch\t8.txt
