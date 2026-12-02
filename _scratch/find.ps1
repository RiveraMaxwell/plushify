$ErrorActionPreference = 'Stop'
$root = 'd:\source_code\plushify\app'
$pat = 'sparrowRotate|SPARROW_ROTATE_ARM|sparrow-rot|SPARROW_ROTATE_ORIENTATIONS|SPARROW_ORIENTATIONS'
Get-ChildItem -Path (Join-Path $root 'src'), (Join-Path $root 'docs') -Recurse -Include *.ts,*.tsx,*.md -File |
  ForEach-Object {
    $rel = $_.FullName.Substring($root.Length + 1)
    Select-String -Path $_.FullName -Pattern $pat | ForEach-Object {
      "$rel`:$($_.LineNumber): $($_.Line.Trim())"
    }
  }
