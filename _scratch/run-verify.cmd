@echo off
rem run-verify.cmd — launches verify.cmd detached, logging to _scratch/verify.log.
cd /d d:\source_code\plushify
if exist _scratch\verify.log del _scratch\verify.log
start "" /b cmd /c "_scratch\verify.cmd > _scratch\verify.log 2>&1"
echo verify-launched
