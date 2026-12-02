Get-CimInstance Win32_Process -Filter "Name='node.exe'" |
  ForEach-Object { "{0}  {1}" -f $_.ProcessId, $_.CommandLine.Substring(0, [Math]::Min(120, $_.CommandLine.Length)) }
