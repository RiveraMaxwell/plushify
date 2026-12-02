param([string]$Repo = 'd:\source_code\plushify')
$log = Join-Path $Repo '_scratch\phasef-gates.txt'
foreach ($marker in @('TSC_EXIT', 'SUITE_EXIT', 'BUILD_EXIT')) {
  $hit = Select-String -Path $log -Pattern $marker -SimpleMatch | Select-Object -Last 1
  if ($hit) { Write-Output ($hit.Line.Trim()) } else { Write-Output "$marker=MISSING" }
}
