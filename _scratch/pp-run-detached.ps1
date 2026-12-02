$ErrorActionPreference = 'Stop'
$root = 'd:\source_code\plushify'
$name = if ($args.Count -ge 1) { $args[0] } else { 'miltank' }
$viteNode = Join-Path $root 'app\node_modules\vite-node\vite-node.mjs'
$script = Join-Path $root "_scratch\pp-direct.mts"
$log = Join-Path $root "_scratch\pp-$name.run.log"
$p = Start-Process -FilePath 'node' -ArgumentList @($viteNode, $script, $name) `
  -WorkingDirectory $root -WindowStyle Hidden -PassThru `
  -RedirectStandardOutput $log -RedirectStandardError "$log.err"
Write-Output "launched $name pid=$($p.Id) log=$log"
