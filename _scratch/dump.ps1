Get-NetTCPConnection -State Listen |
  Where-Object { $_.LocalPort -in 8128, 9222, 9223, 9224 } |
  Select-Object LocalAddress, LocalPort, OwningProcess |
  Format-Table -AutoSize | Out-String | Write-Output

Write-Output '--- node processes ---'
Get-CimInstance Win32_Process -Filter "name='node.exe'" |
  ForEach-Object { Write-Output ("PID " + $_.ProcessId + " : " + $_.CommandLine) }

Write-Output '--- exit markers ---'
foreach ($f in @('gate.exit', 'detached.exit')) {
  $p = Join-Path 'd:\source_code\plushify\_scratch' $f
  if (Test-Path $p) { Write-Output ($f + ' = ' + (Get-Content $p -Raw)) } else { Write-Output ($f + ' = (missing)') }
}
