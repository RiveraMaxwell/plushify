param(
  [string]$Repo = "d:\source_code\plushify"
)
# Opens the archived zip and lists every entry with its uncompressed size, so the archive can
# be verified without extracting.
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::OpenRead("$Repo\archive\nesting-lab-2026-09-23.zip")
Write-Output ("entries: " + $zip.Entries.Count)
$total = 0
foreach ($e in ($zip.Entries | Sort-Object FullName)) {
  $total += $e.Length
  $kb = [math]::Round($e.Length / 1KB, 1)
  Write-Output ("  {0,8} KB  {1}" -f $kb, $e.FullName)
}
Write-Output ("total uncompressed: " + [math]::Round($total/1KB,1) + " KB")
$zip.Dispose()
