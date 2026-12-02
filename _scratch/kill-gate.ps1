# Restarts the nesting-lab server (kills any zombie holding the port first) and self-checks.
param([int]$Port = 8128)
$procs = Get-CimInstance Win32_Process -Filter "name='node.exe'"
foreach ($p in $procs) {
  if ($p.CommandLine -and $p.CommandLine -like '*serve.mjs*') {
    Stop-Process -Id $p.ProcessId -Force
    Write-Output ("killed old lab server pid " + $p.ProcessId)
  }
}
$dir = 'd:\source_code\plushify\sdd-workspace\nesting-lab'
Start-Process -FilePath 'node' -ArgumentList 'serve.mjs' -WorkingDirectory $dir `
  -RedirectStandardOutput "$dir\_serve.log" -RedirectStandardError "$dir\_serve.err" -WindowStyle Hidden
Start-Sleep -Seconds 2
try {
  $r = Invoke-WebRequest -Uri "http://localhost:$Port/" -UseBasicParsing -TimeoutSec 5
  Write-Output ("index HTTP " + $r.StatusCode)
} catch { Write-Output ("FAIL " + $_.Exception.Message) }


