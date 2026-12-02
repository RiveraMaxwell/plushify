# S0 verification: native cargo test in the bridge crate (also generates Cargo.lock, which
# the --locked wasm builds need), then all four wasm-pack variants via the npm script.
$env:PATH = "$env:USERPROFILE\.cargo\bin;$env:PATH"
$log = Join-Path $env:TEMP 's0-verify.log'
$crate = 'd:\source_code\plushify\app\src\features\lab\sparrow\wasm'
"START $(Get-Date -Format o)" | Set-Content $log
Push-Location $crate
& cargo test *>> $log
"CARGO-TEST rc=$LASTEXITCODE $(Get-Date -Format o)" | Add-Content $log
(Get-Content Cargo.lock | Where-Object { $_ -match 'name = "(bcryptprimitives|getrandom|windows-sys|wasi)"' }) -join "`n" | Add-Content $log
Pop-Location
Push-Location 'd:\source_code\plushify\app'
& npm run wasm:sparrow *>> $log
"WASM-BUILD rc=$LASTEXITCODE $(Get-Date -Format o)" | Add-Content $log
Pop-Location
"DONE $(Get-Date -Format o)" | Add-Content $log
