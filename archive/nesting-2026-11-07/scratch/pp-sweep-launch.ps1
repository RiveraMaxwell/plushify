$root = 'd:\source_code\plushify'
Remove-Item (Join-Path $root '_scratch\pp-sweep.all.out') -ErrorAction SilentlyContinue
$p = Start-Process -FilePath 'powershell' `
  -ArgumentList @('-NoProfile','-ExecutionPolicy','Bypass','-File',(Join-Path $root '_scratch\pp-sweep-all.ps1')) `
  -WorkingDirectory $root -WindowStyle Hidden -PassThru `
  -RedirectStandardOutput (Join-Path $root '_scratch\pp-sweep.all.out') `
  -RedirectStandardError (Join-Path $root '_scratch\pp-sweep.all.err')
Write-Output "sweep launched pid=$($p.Id)"
