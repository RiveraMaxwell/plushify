param([string]$File = "d:\source_code\plushify\app\docs\nesting-lab-plan.md")
if (Test-Path $File) { Remove-Item $File -Force; Write-Output "cleared $File" } else { Write-Output "absent" }
