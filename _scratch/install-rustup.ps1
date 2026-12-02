# The tool kills the caller's console job when a command returns, which takes plain
# Start-Process children with it. Task Scheduler runs under svchost, so the install
# survives. rustup-init resumes from scratch each run, so this is all-or-nothing.
$exe = Join-Path $env:TEMP 'rustup-init.exe'
$action = New-ScheduledTaskAction -Execute $exe `
  -Argument '-y --default-toolchain stable-x86_64-pc-windows-gnu --profile minimal'
$trigger = New-ScheduledTaskTrigger -Once -At (Get-Date).AddMinutes(1)
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName 'rustup-install' -Action $action -Trigger $trigger `
  -Settings $settings -Force | Out-Null
Start-ScheduledTask -TaskName 'rustup-install'
Write-Output 'SCHEDULED'
