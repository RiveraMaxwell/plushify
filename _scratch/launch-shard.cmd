@echo off
rem launch-shard.cmd <fixtures> <shard> [extra probe flags...]
rem Starts one probe shard detached from this shell; logs to _scratch/sparrow-run-<shard>..txt.
rem Poll with: node _scratch/sparrow-status.cjs
cd /d d:\source_code\plushify
if "%2"=="" (echo usage: launch-shard.cmd fixtures shard [flags] & exit /b 1)
start "" /b cmd /c "npx vite-node _scratch/sparrow-probe.ts %1 %2 %3 %4 %5 %6 > _scratch/sparrow-run-%2.txt 2>&1"
echo started shard %2
