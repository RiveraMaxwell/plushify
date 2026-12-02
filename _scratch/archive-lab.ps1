# Archives the whole nesting-lab effort into archive\<name>.zip, then reports what it holds.
# A .zip is the no-external-tool option; point $Rar at a WinRAR.exe below to switch.
param(
  [string]$Name = "nesting-lab-2026-09-23",
  [string]$Repo = "d:\source_code\plushify"
)
$ErrorActionPreference = "Stop"

$lab = Join-Path $Repo "sdd-workspace\nesting-lab"
$plan = Join-Path $Repo "app\docs\nesting-svgnest-integration-plan.md"
$scratch = Join-Path $Repo "_scratch"
$dest = Join-Path $Repo "archive\$Name.zip"

if (-not (Test-Path $lab)) { throw "lab folder not found: $lab" }
if (Test-Path $dest) { Remove-Item $dest -Force }

# Staging keeps the zip layout flat and predictable, and lets us drop transient files that
# belong to no archive (a stale .port, server logs) while keeping run.log, which is the only
# record of the gate that actually passed.
$stage = Join-Path $env:TEMP "$Name-stage"
if (Test-Path $stage) { Remove-Item $stage -Recurse -Force }
New-Item -ItemType Directory -Path $stage | Out-Null

Copy-Item $lab (Join-Path $stage "nesting-lab") -Recurse
foreach ($junk in @(".port", "_p2.log", "_port2.err", "_port2.log", "_serve.err", "_serve.log", "port2.err")) {
  $f = Join-Path $stage "nesting-lab\$junk"
  if (Test-Path $f) { Remove-Item $f -Force }
}
# The plan doc travels with the lab: it is the record of what was tried and why it stopped.
New-Item -ItemType Directory -Path (Join-Path $stage "app-docs") | Out-Null
if (Test-Path $plan) { Copy-Item $plan (Join-Path $stage "app-docs\nesting-svgnest-integration-plan.md") }

# Only the scratch helpers that were written for the lab, not the whole scratch folder.
$labScratch = @(
  "restart-lab.ps1", "kill-gate.ps1", "test-fallback.mjs", "wait-gate.cjs", "check-launch.cjs",
  "check-gate-wiring.cjs", "check-ext-refs.cjs", "geometry-cost.mjs", "why-slow.mjs",
  "scratch-log.cjs", "cpu-count.cjs", "state.cjs", "dump.cjs", "grep.cjs", "http-check.ps1"
)
New-Item -ItemType Directory -Path (Join-Path $stage "scratch-helpers") | Out-Null
foreach ($f in $labScratch) {
  $src = Join-Path $scratch $f
  if (Test-Path $src) { Copy-Item $src (Join-Path $stage "scratch-helpers\$f") }
}

Compress-Archive -Path "$stage\*" -DestinationPath $dest -CompressionLevel Optimal
Remove-Item $stage -Recurse -Force

$size = [math]::Round((Get-Item $dest).Length / 1KB, 1)
Write-Output "archive: $dest ($size KB)"
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::OpenRead($dest)
Write-Output ("entries: " + $zip.Entries.Count)
Write-Output "--- key files present ---"
foreach ($want in @("nesting-lab/REPORT.md", "nesting-lab/run.log", "nesting-lab/README.md", "nesting-lab/main.mjs", "nesting-lab/fixtures/agumon.json")) {
  $hit = $zip.Entries | Where-Object { $_.FullName -replace "\\", "/" -eq $want }
  Write-Output ("  " + $(if ($hit) { "OK   " } else { "MISS " }) + $want)
}
$zip.Dispose()
