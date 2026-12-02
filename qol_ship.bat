@echo off
setlocal
cd /d d:\source_code\plushify\app
call npx vitest run --config vitest.config.ts src/features/preparation/sampleProject.test.ts src/geometry/obj.test.ts || goto :fail
call npx oxlint src scripts
cd /d d:\source_code\plushify
call git add app/src/App.css app/src/App.tsx app/src/features/workbench/WorkbenchLayout.tsx app/src/features/workbench/WorkbenchLayout.test.tsx app/src/features/workbench/KeyboardHelpOverlay.tsx docs/superpowers/plans/2026-09-08-qol-03-workbench-chrome.md
call git commit -F workbench_msg.txt || goto :fail
call git add app/public/samples/sample-plush.obj app/scripts/make-sample-obj.mjs app/src/features/preparation/sampleProject.ts app/src/features/preparation/sampleProject.test.ts docs/superpowers/plans/2026-09-08-qol-01-dashboard-library.md
call git commit -F qol_msg.txt || goto :fail
call git --no-pager log --oneline -3
call git status --short
call del /q app\hud-*.txt app\hud_*.bat app\tsc-hud.txt app\parse_check.cjs app\hud-sample-before.obj app\vitest-full.log workbench_msg.txt qol_msg.txt qol_run.bat >nul 2>&1
echo SHIP-OK
exit /b 0
:fail
echo SHIP-ABORTED - nothing was committed unless the line above shows a hash
exit /b 1
