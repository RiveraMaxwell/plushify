# Starts one more lab server while 8128 is busy, then probes the port it reports.
# Proves the new EADDRINUSE walk actually works instead of crashing.
$dir = 'd:\source_code\plushify\sdd-workspace\nesting-lab'
$out = "$dir\_port2.log"
Start-Process -FilePath 'node' -ArgumentList 'serve.mjs' -WorkingDirectory $dir `
  -RedirectStandardOutput $out -RedirectStandardError "$dir\_port2.err" -WindowStyle Hidden
Start-Sleep -Seconds 2
Write-Output "--- second server's own log ---"
Get-Content $out
$port = (Get-Content "$dir\.port" -Raw).Trim()
Write-Output "--- .port file now says: $port ---"
try {
  $r = Invoke-WebRequest -Uri "http://localhost:$port/" -UseBasicParsing -TimeoutSec 5
  Write-Output ("HTTP " + $r.StatusCode + " on " + $port)
} catch { Write-Output ("FAIL " + $_.Exception.Message) }
Write-Output "--- 8128 (first server) still alive? ---"
try {
  $r = Invoke-WebRequest -Uri 'http://localhost:8128/' -UseBasicParsing -TimeoutSec 5
  Write-Output ("HTTP " + $r.StatusCode + " on 8128")
} catch { Write-Output ("FAIL 8128: " + $_.Exception.Message) }
Remove-Item $out, "$dir\_port2.err" -ErrorAction SilentlyContinue
