$env:PATH = "$env:USERPROFILE\.cargo\bin;$env:PATH"
$log = Join-Path $env:TEMP 'toolchain.log'
"START $(Get-Date -Format o)" | Set-Content $log
& rustup target add wasm32-unknown-unknown *>> $log
& rustup toolchain install nightly-2026-08-30 --component rust-src *>> $log
& rustup target add wasm32-unknown-unknown --toolchain nightly-2026-08-30 *>> $log
& cargo install wasm-pack *>> $log
"DONE rc=$LASTEXITCODE $(Get-Date -Format o)" | Add-Content $log
