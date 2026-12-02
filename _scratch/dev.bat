@echo off
cd /d d:\source_code\plushify\app
call npm run dev -- --port 5199 --strictPort > d:\source_code\plushify\_scratch\dev.log 2>&1
