// Scratch: list running node processes + their command lines (quote-free, via WMI).
import { execFileSync } from 'node:child_process';
const out = execFileSync('powershell', ['-NoProfile', '-Command', 'Get-CimInstance Win32_Process | Where-Object { $_.Name -eq "node.exe" } | ForEach-Object { "$($_.ProcessId)  $($_.CommandLine)" }'], { encoding: 'utf8' });
console.log(out.trim() || '(no node processes)');
