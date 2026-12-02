$html = Get-Content 'nesting\lab\out\miltank-A3-print-stack.svg' -Raw
$header = [regex]::Match($html, '<svg[^>]*>').Value
"header: $header"
"title : $([regex]::Match($html, '<title>([^<]*)</title>').Groups[1].Value)"
"pages : $(([regex]::Matches($html, '<text[^>]*>[0-9]+</text>')).Count)"
