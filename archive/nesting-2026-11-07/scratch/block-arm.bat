@echo off
cd /d d:\source_code\plushify
app\node_modules\.bin\vite-node.cmd _scratch\block-arm.ts > _scratch\block-arm.txt 2>&1
echo EXIT=%0%>> _scratch\block-arm.txt
