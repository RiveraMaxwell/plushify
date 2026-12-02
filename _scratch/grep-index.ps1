$html = Get-Content 'nesting\lab\out\index.html' -Raw
"length   : $($html.Length)"
"stack    : $(([regex]::Matches($html, 'stack')).Count)"
"shot     : $(([regex]::Matches($html, 'shot')).Count)"
"titles   :"
[regex]::Matches($html, '<text[^>]*>([^<]{0,60})</text>') | ForEach-Object { '  ' + $_.Groups[1].Value } | Select-Object -Unique
