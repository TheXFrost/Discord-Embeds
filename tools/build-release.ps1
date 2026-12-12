# Builds dist\discord-embed-links-v<version>.zip for a GitHub release.
# Contains only what the extension needs plus INSTALLA.txt, inside a
# top-level "discord-embed-links" folder, with forward-slash paths.
$ErrorActionPreference = 'Stop'
$root = Resolve-Path (Join-Path (Split-Path -Parent $MyInvocation.MyCommand.Path) '..')
$manifest = Get-Content (Join-Path $root 'manifest.json') -Raw | ConvertFrom-Json
$version = $manifest.version
$include = @('manifest.json', 'background.js', 'INSTALL.txt', 'INSTALLA.txt', 'src', 'popup', 'options', 'offscreen', 'ui', 'icons')

$dist = Join-Path $root 'dist'
New-Item -ItemType Directory -Force $dist | Out-Null
$zipPath = Join-Path $dist "discord-embed-links-v$version.zip"
if (Test-Path $zipPath) { Remove-Item $zipPath }

Add-Type -AssemblyName System.IO.Compression, System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::Open($zipPath, 'Create')
try {
  foreach ($item in $include) {
    $full = Join-Path $root $item
    if (-not (Test-Path $full)) { throw "Missing: $item" }
    $files = if ((Get-Item $full).PSIsContainer) { Get-ChildItem $full -Recurse -File } else { Get-Item $full }
    foreach ($f in $files) {
      $rel = $f.FullName.Substring($root.Path.Length + 1) -replace '\\', '/'
      [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile($zip, $f.FullName, "discord-embed-links/$rel", 'Optimal') | Out-Null
    }
  }
} finally {
  $zip.Dispose()
}
$kb = [math]::Round((Get-Item $zipPath).Length / 1KB, 1)
"Built $zipPath ($kb KB)"
