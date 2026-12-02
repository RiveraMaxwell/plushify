$p = 'd:\source_code\plushify\app\node_modules\three\src\renderers\webgl\WebGLProgram.js'
Select-String -Path $p -Pattern 'attribute vec' | ForEach-Object { "$($_.LineNumber): $($_.Line.Trim())" }
Write-Output '--- uv / normal lines above; now check prefix block ---'
$lines = Get-Content $p
$start = ($lines | Select-String -Pattern 'prefixVertex' | Select-Object -First 1).LineNumber
$lines[($start-1)..($start+40)] | ForEach-Object { $_.Trim() }
