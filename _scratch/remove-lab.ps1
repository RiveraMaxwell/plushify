param([string]$Repo = "d:\source_code\plushify")
$lab = Join-Path $Repo "sdd-workspace\nesting-lab"

# Anything still holding the lab's cwd keeps the folder locked. Kill node processes whose working
# directory or command line points at the lab, then wait for the handle to drain.
if (Test-Path $lab) {
  $procs = Get-CimInstance Win32_Process -Filter "name='node.exe'"
  foreach ($p in $procs) {
    $cl = $p.CommandLine
    if ($cl -and ($cl -like '*serve.mjs*' -or $cl -like '*nesting-lab*')) {
      Stop-Process -Id $p.ProcessId -Force
      Write-Output ("stopped pid " + $p.ProcessId + " (" + $cl.Substring(0, [Math]::Min(60, $cl.Length)) + "...)")
    }
  }
  Start-Sleep -Seconds 2
  # cmd.exe is the usual culprit: a `cd` into the lab in any terminal keeps a handle on it.
  $shells = Get-CimInstance Win32_Process -Filter "name='cmd.exe'"
  foreach ($s in $shells) { Write-Output ("cmd pid " + $s.ProcessId) }
}

for ($attempt = 1; $attempt -le 5; $attempt++) {
  if (-not (Test-Path $lab)) { break }
  try {
    Remove-Item $lab -Recurse -Force -ErrorAction Stop
    Write-Output ("removed on attempt " + $attempt)
  } catch {
    Write-Output ("attempt " + $attempt + " failed: " + $_.Exception.Message.Split([char]10)[0])
    Start-Sleep -Seconds 2
  }
}
if (Test-Path $lab) {
  Write-Output "STILL PRESENT - a terminal has the lab as its working directory."
  Write-Output "Run this in any such terminal:  cd /d C:\"
  exit 1
}
Write-Output "removed $lab"

