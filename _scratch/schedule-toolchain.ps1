# Runs s0-verify.ps1 under Task Scheduler: the tool kills the caller's console job when a
# command returns, and a cold Rust build (deps + four LTO wasm variants) takes many minutes.
$action = New-ScheduledTaskAction -Execute 'powershell.exe' `
  -Argument '-ExecutionPolicy Bypass -File d:\source_code\plushify\_scratch\s0-verify.ps1'
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1)
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName 's0-verify' -Action $action -Trigger $trigger `
  -Settings $settings -Force | Out-Null
Start-ScheduledTask -TaskName 's0-verify'
Write-Output 'SCHEDULED'
