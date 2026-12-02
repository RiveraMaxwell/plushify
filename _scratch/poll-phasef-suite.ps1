param([int]$Tail = 30, [string]$Repo = 'd:\source_code\plushify')
$pidFile = Join-Path $Repo '_scratch\phasef-suite.pid'
$log = Join-Path $Repo '_scratch\phasef-suite.txt'
if (Test-Path $pidFile) {
  $procId = (Get-Content $pidFile | Select-Object -First 1).Trim()
  $alive = Get-Process -Id $procId -ErrorAction SilentlyContinue
  if ($alive) { Write-Output 'running' } else { Write-Output 'finished' }
} else { Write-Output 'no pid file' }
if (Test-Path $log) {
  Write-Output ('--- log tail (bytes=' + (Get-Item $log).Length + ') ---')
  Get-Content $log -Tail $Tail
} else { Write-Output 'no log yet' }
