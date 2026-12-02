param([string]$Url = 'http://localhost:8128/')
try {
  $r = Invoke-WebRequest -Uri $Url -UseBasicParsing -TimeoutSec 5
  Write-Output ("HTTP " + $r.StatusCode + "  " + $Url)
} catch {
  Write-Output ("FAIL " + $Url + " -> " + $_.Exception.Message)
}
