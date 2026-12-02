# Kill the running sparrow-probe shards (their measurements predate the axis fix).
$procs = Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -like '*sparrow-probe*' }
foreach ($p in $procs) { Write-Output ("kill " + $p.ProcessId); Stop-Process -Id $p.ProcessId -Force }
if (-not $procs) { Write-Output 'no sparrow-probe processes found' }
