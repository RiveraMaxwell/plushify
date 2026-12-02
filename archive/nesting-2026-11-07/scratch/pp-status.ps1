$ErrorActionPreference = 'SilentlyContinue'
$root = 'd:\source_code\plushify'
Write-Output '--- cached layouts ---'
Get-ChildItem (Join-Path $root '_scratch') -Filter 'pp-*.layout.json' | Sort-Object Name | ForEach-Object { "{0,-28} {1,10:N0} B  {2:HH:mm:ss}" -f $_.Name, $_.Length, $_.LastWriteTime }
Write-Output '--- progress ---'
Get-ChildItem (Join-Path $root '_scratch') -Filter 'pp-*.progress.json' | Sort-Object Name | ForEach-Object { "{0,-30} {1}" -f $_.Name, (Get-Content $_.FullName -Raw).Trim() }
Write-Output '--- sweep log summary ---'
$log = Join-Path $root '_scratch\pp-all.log'
if (Test-Path $log) {
  $text = Get-Content $log -Raw -Encoding Unicode
  ($text -split "`r?`n") | Where-Object { $_ -match '^--- |^\[exit|pieces . pages|^pages with content|^distinct pieces' } | Select-Object -Last 14
} else { Write-Output 'no pp-all.log' }
