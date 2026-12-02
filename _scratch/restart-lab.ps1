param([int]$Port = 8131)
$dir = 'd:\source_code\plushify\sdd-workspace\nesting-lab'
# Kill every lab server so exactly one (this one) owns the port range.
$procs = Get-CimInstance Win32_Process -Filter "name='node.exe'"
foreach ($p in $procs) {
  if ($p.CommandLine -and $p.CommandLine -like '*serve.mjs*') {
    Stop-Process -Id $p.ProcessId -Force
    Write-Output ("killed old lab server pid " + $p.ProcessId)
  }
}
Remove-Item "$dir\_serve.log", "$dir\_serve.err" -ErrorAction SilentlyContinue
# Start fresh with PORT forced, so this run cannot collide with a leftover process.
$env:PORT = "$Port"
Start-Process -FilePath 'node' -ArgumentList 'serve.mjs' -WorkingDirectory $dir `
  -RedirectStandardOutput "$dir\_serve.log" -RedirectStandardError "$dir\_serve.err" -WindowStyle Hidden
Start-Sleep -Seconds 2
Write-Output "--- server log ---"
Get-Content "$dir\_serve.log"
Write-Output "--- .port ---"
Get-Content "$dir\.port"
