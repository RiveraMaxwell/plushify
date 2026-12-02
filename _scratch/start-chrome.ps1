param(
  [int]$Port = 9224,
  [string]$Profile = 'D:\chrome-win64\lab-profile2',
  [string]$Url = 'http://localhost:8128'
)
Start-Process -FilePath 'D:\chrome-win64\chrome.exe' -ArgumentList @(
  "--remote-debugging-port=$Port",
  "--user-data-dir=$Profile",
  '--no-first-run',
  '--no-default-browser-check',
  '--disable-session-crashed-bubble',
  '--hide-crash-restore-bubble',
  $Url
)
Write-Output "launched chrome on port $Port (profile $Profile)"
