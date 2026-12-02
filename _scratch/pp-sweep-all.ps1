$ErrorActionPreference = 'Continue'
$root = 'd:\source_code\plushify'
$viteNode = Join-Path $root 'app\node_modules\vite-node\vite-node.mjs'
$script = Join-Path $root '_scratch\pp-direct.mts'
$summary = Join-Path $root '_scratch\pp-all.log'
Set-Content -Path $summary -Value "=== pp fixture sweep $(Get-Date -Format o) ==="
foreach ($name in @('agumon','dragonite','grovyle','latias','primarina','umbreon','miltank')) {
  Add-Content $summary "--- $name ---"
  # Each solve is ~35 s; run one at a time so they don't fight for CPU.
  & node $viteNode $script $name *>> $summary
  Add-Content $summary "[exit $LASTEXITCODE] $name done $(Get-Date -Format HH:mm:ss)"
}
Add-Content $summary "=== sweep complete $(Get-Date -Format o) ==="
