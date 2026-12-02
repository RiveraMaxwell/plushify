$ErrorActionPreference = 'Continue'
$root = 'd:\source_code\plushify'
Set-Location $root
$p = Start-Process -FilePath 'cmd.exe' -ArgumentList @('/c', "$root\_scratch\run-tsc.cmd") -WindowStyle Hidden -PassThru
Write-Output "launched pid=$($p.Id)"
