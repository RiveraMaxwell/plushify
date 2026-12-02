@echo off
cd /d d:\source_code\plushify\app
node node_modules\vitest\vitest.mjs run src/geometry/meshoptProbe.test.ts --environment=node --reporter=basic > d:\source_code\plushify\_scratch\probe.txt 2>&1
echo DONE >> d:\source_code\plushify\_scratch\probe.txt
