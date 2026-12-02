param([string]$Repo = 'd:\source_code\plushify')
# Full gates exceed the 30 s tool cap; run detached and poll the log.
$ErrorActionPreference = 'Stop'
$log = Join-Path $Repo '_scratch\phasef-gates.txt'
if (Test-Path $log) { Remove-Item $log }
$cmd = 'cd /d ' + (Join-Path $Repo 'app') + ' && (npx tsc -b 2>&1 & echo TSC_EXIT=%errorlevel% & npm test 2>&1 & echo SUITE_EXIT=%errorlevel% & npm run build 2>&1 & echo BUILD_EXIT=%errorlevel%)'
$proc = Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', $cmd -RedirectStandardOutput $log -RedirectStandardError (Join-Path $Repo '_scratch\phasef-gates.err.txt') -PassThru -WindowStyle Hidden
Set-Content -Path (Join-Path $Repo '_scratch\phasef-gates.pid') -Value $proc.Id
Write-Output "started pid=$($proc.Id)"
