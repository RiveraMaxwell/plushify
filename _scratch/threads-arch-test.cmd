@echo off
REM threads-arch-test.cmd — launch the studio-layout rayon test detached. Usage: threads-arch-test.cmd [threads] [seconds]
setlocal
set T=%1
if "%T%"=="" set T=3
set S=%2
if "%S%"=="" set S=30
echo launched T=%T% S=%S%
start "" /b cmd /c "cd /d d:\source_code\plushify && npx vite-node _scratch/threads-arch-test.ts %T% %S% > d:\source_code\plushify\_scratch\arch-test.txt 2>&1"
