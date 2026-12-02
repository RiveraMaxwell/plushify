# proc-cpu.ps1 — CPU seconds + working set per node process, busiest first.
Get-Process node -ErrorAction SilentlyContinue |
  Sort-Object CPU -Descending |
  Select-Object -First 10 |
  Format-Table Id, CPU, WS, StartTime -AutoSize
