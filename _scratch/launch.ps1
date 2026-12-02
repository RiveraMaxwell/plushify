param([string]$bat = 'run-full.bat')
# Detached lab run: Start-Process makes a new process, not a child of the caller's console job,
# so a tool timeout in the caller cannot kill it.
$root = 'd:\source_code\plushify'
if (Test-Path "$root\plog.txt") { Remove-Item "$root\plog.txt" }
if (Test-Path "$root\watch.log") { Remove-Item "$root\watch.log" }
Start-Process -FilePath "$root\_scratch\$bat" -WorkingDirectory $root -WindowStyle Hidden
"launched: $bat"
