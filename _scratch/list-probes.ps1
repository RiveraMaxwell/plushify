# List (do NOT kill) the running sparrow-probe shards.
$procs = Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -like '*sparrow-probe*' }
if (-not $procs) { Write-Output 'NO sparrow-probe processes running' }
foreach ($p in $procs) { Write-Output ("alive " + $p.ProcessId + " :: " + $p.CommandLine.Substring([Math]::Max(0, $p.CommandLine.Length - 60))) }
