param([string]$Path = (Join-Path $env:TEMP 'toolchain.log'), [int]$Tail = 200, [string]$Pattern = 'error')
$lines = Get-Content -LiteralPath $Path -Tail $Tail
if ($Pattern -and $Pattern -ne 'none') { $lines | Where-Object { $_ -match $Pattern } } else { $lines }
