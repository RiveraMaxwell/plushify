# kill-probe.ps1 — kill ONLY sparrow probe / vite-node / rayon worker node processes.
# Spares the operator's API (9router on :20128) and anything not matching. Usage:
#   powershell -NoProfile -ExecutionPolicy Bypass -File _scratch\kill-probe.ps1 [-WhatIf]
$WhatIf = $args -contains '-WhatIf'
$me = $PID
$keep = @()
# Protect the process listening on :20128 (the operator's API).
$conn = Get-NetTCPConnection -LocalPort 20128 -State Listen -ErrorAction SilentlyContinue
if ($conn) { $keep += $conn.OwningProcess }
$procs = Get-CimInstance Win32_Process -Filter "Name='node.exe'"
foreach ($p in $procs) {
  if ($p.ProcessId -eq $me) { continue }
  $cl = "$($p.CommandLine)"
  # Hard guard: never touch the API, however it is spelled.
  if ($cl -match '9router|custom-server\.js|-p 20128') { Write-Output "KEEP  $($p.ProcessId)  (API)"; continue }
  if ($keep -contains $p.ProcessId) { Write-Output "KEEP  $($p.ProcessId)  (listens on :20128)"; continue }
  if ($cl -match 'sparrow-probe|rayon-node-shim|vite-node|threads-spike|sparrow-smoke') {
    if ($WhatIf) { Write-Output "WOULD KILL $($p.ProcessId)  $cl" }
    else { try { Stop-Process -Id $p.ProcessId -Force -ErrorAction Stop; Write-Output "KILL  $($p.ProcessId)  $cl" } catch { Write-Output "FAIL  $($p.ProcessId)  $_" } }
  } else {
    Write-Output "SKIP  $($p.ProcessId)  $cl"
  }
}

