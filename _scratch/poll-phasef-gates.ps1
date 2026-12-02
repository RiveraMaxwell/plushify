param([int]$Tail = 25, [string]$Repo = 'd:\source_code\plushify')
$pidFile = Join-Path $Repo '_scratch\phasef-gates.pid'
$log = Join-Path $Repo '_scratch\phasef-gates.txt'
$err = Join-Path $Repo '_scratch\phasef-gates.err.txt'
if (Test-Path $pidFile) {
  $procId = (Get-Content $pidFile | Select-Object -First 1).Trim()
  $alive = Get-Process -Id $procId -ErrorAction SilentlyContinue
  if ($alive) { Write-Output 'STATE=running' } else { Write-Output 'STATE=finished' }
}
if (Test-Path $log) {
  Write-Output ('--- log tail (bytes=' + (Get-Item $log).Length + ') ---')
  Get-Content $log -Tail $Tail
}
if ((Test-Path $err) -and (Get-Item $err).Length -gt 0) {
  Write-Output '--- stderr tail ---'
  Get-Content $err -Tail $Tail
}
