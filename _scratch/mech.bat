@echo off
cd /d d:\source_code\plushify\app
echo MARKER-START > d:\source_code\plushify\_scratch\mech.txt
call npx vitest run src/geometry/objExport.test.ts --reporter=basic >> d:\source_code\plushify\_scratch\mech.txt 2>&1
echo VITEST-EXIT=%ERRORLEVEL% >> d:\source_code\plushify\_scratch\mech.txt
node -e "console.log('node-output-ok')" >> d:\source_code\plushify\_scratch\mech.txt 2>&1
echo MARKER-END >> d:\source_code\plushify\_scratch\mech.txt
