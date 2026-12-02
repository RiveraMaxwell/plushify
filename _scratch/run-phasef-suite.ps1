param(
  [string]$Repo = 'd:\source_code\plushify'
)
$ErrorActionPreference = 'Stop'
$log = Join-Path $Repo '_scratch\phasef-suite.txt'
$err = Join-Path $Repo '_scratch\phasef-suite.err.txt'
$proc = Start-Process -FilePath 'cmd.exe' -ArgumentList '/c', 'npm test' -WorkingDirectory (Join-Path $Repo 'app') -RedirectStandardOutput $log -RedirectStandardError $err -PassThru -WindowStyle Hidden
Set-Content -Path (Join-Path $Repo '_scratch\phasef-suite.pid') -Value $proc.Id
Write-Output "started pid=$($proc.Id)"
