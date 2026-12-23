$ErrorActionPreference = 'Stop'
$root = Split-Path -Parent $PSScriptRoot
$manifest = Get-Content -LiteralPath (Join-Path $root 'manifest.json') -Encoding UTF8 -Raw | ConvertFrom-Json
$files = @('manifest.json', 'assets/icon.png', 'web/index.mjs', 'web/bindings.mjs', 'web/ui.mjs', 'web/keys.css', 'page/index.mjs', 'page/style.css')
$dir = Join-Path $root 'outputs'
New-Item -ItemType Directory -Path $dir -Force | Out-Null
$zip = Join-Path $dir "$($manifest.id)-$($manifest.version).zip"
Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$stream = [System.IO.File]::Create($zip)
try {
    $archive = New-Object System.IO.Compression.ZipArchive($stream, [IO.Compression.ZipArchiveMode]::Create)
    try {
        foreach ($file in $files) {
            [IO.Compression.ZipFileExtensions]::CreateEntryFromFile($archive, (Join-Path $root $file), $file) | Out-Null
        }
    } finally { $archive.Dispose() }
} finally { $stream.Dispose() }
Get-FileHash -LiteralPath $zip -Algorithm SHA256 | Format-List
