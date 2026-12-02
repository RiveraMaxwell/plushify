param([int]$Port = 8131)
$dir = 'd:\source_code\plushify\sdd-workspace\nesting-lab'
$env:PORT = "$Port"
$p = Start-Process -FilePath 'node' -ArgumentList 'serve.mjs' -WorkingDirectory $dir `
  -RedirectStandardOutput "$dir\_fallback.log" -RedirectStandardError "$dir\_fallback.err" `
  -PassThru -WindowStyle Hidden
Start-Sleep -Seconds 2
if ($p.HasExited) {
  Write-Output "PROCESS EXITED — this is the bug:"
  Get-Content "$dir\_fallback.err"
} else {
  Write-Output ("still running as pid " + $p.Id + " (log below)")
  Get-Content "$dir\_fallback.log"
  Stop-Process -Id $p.Id -Force
}
Remove-Item "$dir\_fallback.log" -ErrorAction SilentlyContinue
Remove-Item "$dir\_fallback.err" -ErrorAction SilentlyContinue
