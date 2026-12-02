$root = 'd:\source_code\plushify\app'
$src = Join-Path $root 'src\features\print\sparrow'
Get-ChildItem $src -Force | Select-Object Mode, Length, Name | Format-Table -AutoSize | Out-String -Width 200
"--- wasm/ ---"
Get-ChildItem (Join-Path $src 'wasm') -Force | Select-Object Mode, Length, Name | Format-Table -AutoSize | Out-String -Width 200
"--- size excluding target ---"
$files = Get-ChildItem $src -Recurse -File | Where-Object { $_.FullName -notmatch '\\wasm\\target\\' }
"files=$($files.Count) bytes=$(($files | Measure-Object Length -Sum).Sum)"
$all = Get-ChildItem $src -Recurse -File
"all files=$($all.Count) bytes=$(($all | Measure-Object Length -Sum).Sum)"
