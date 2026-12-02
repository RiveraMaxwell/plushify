$app = 'd:\source_code\plushify\app'
$src = Join-Path $app 'src\features\print\sparrow'
$dst = Join-Path $app 'src\features\sparrow'
New-Item -ItemType Directory -Force -Path $dst | Out-Null

$files = @(
  'errorMessage.ts', 'errorMessage.test.ts',
  'instance.ts', 'instance.test.ts',
  'persist.ts', 'persist.test.ts',
  'worker.ts'
)
foreach ($f in $files) { Move-Item -LiteralPath (Join-Path $src $f) -Destination (Join-Path $dst $f) }
Move-Item -LiteralPath (Join-Path $app 'src\features\print\sparrowClient.ts')          -Destination (Join-Path $dst 'sparrowClient.ts')
Move-Item -LiteralPath (Join-Path $app 'src\features\print\sparrowClient.test.ts')     -Destination (Join-Path $dst 'sparrowClient.test.ts')

# 582 MB of stale Cargo build cache; the wasm build now lives in packages/sparrow-wasm.
if (Test-Path (Join-Path $src 'wasm')) { Remove-Item -LiteralPath (Join-Path $src 'wasm') -Recurse -Force }
# Remove now-empty parent dir if any leftover remain (should be none).
if ((Get-ChildItem $src -Force -ErrorAction SilentlyContinue | Measure-Object).Count -eq 0) { Remove-Item -LiteralPath $src -Force }

'--- moved ---'
Get-ChildItem $dst -Force | Select-Object Name, Length | Format-Table -AutoSize | Out-String -Width 120
'--- old dir exists? ---'
(Test-Path $src)
