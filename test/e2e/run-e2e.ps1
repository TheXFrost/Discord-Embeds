# Real-Chrome copy tests: launches a throwaway Chrome profile, loads the
# extension through the DevTools protocol, sends real Ctrl+C / page clipboard
# writes and checks the Windows clipboard. Overwrites your clipboard.
# Usage: powershell -ExecutionPolicy Bypass -File test\e2e\run-e2e.ps1
$ErrorActionPreference = 'Stop'
$here = Split-Path -Parent $MyInvocation.MyCommand.Path
$ext = Resolve-Path (Join-Path $here '..\..')
$profileDir = Join-Path $env:TEMP 'del-e2e-profile'
$chrome = "$env:ProgramFiles\Google\Chrome\Application\chrome.exe"

if (Test-Path $profileDir) { Remove-Item -Recurse -Force $profileDir }
$server = Start-Process node -ArgumentList "`"$here\serve.js`"", "`"$ext`"" -PassThru -WindowStyle Hidden
cmd /c start `"`" "$chrome" "--user-data-dir=$profileDir" --remote-debugging-port=9333 --enable-unsafe-extension-debugging --no-first-run --no-default-browser-check about:blank
Start-Sleep 4
try {
  node "$here\load-ext.js" "$ext"
  $results = node "$here\cdp.js" "$here\scenario.json" | Out-String | ConvertFrom-Json
  foreach ($r in $results) {
    if (-not $r.case) { continue }
    $state = if ($r.ok) { 'PASS' } elseif ($r.error) { 'ERR ' } else { 'FAIL' }
    $detail = if ($r.ok) { '' } elseif ($r.error) { $r.error } else { "got: $($r.clipboard)" }
    '{0}  {1,-44} {2}' -f $state, $r.case, $detail
  }
  'Note: TikTok post pages redirect a logged-out profile to the login page, so the two "tiktok:" page cases fail there.'
} finally {
  Get-CimInstance Win32_Process -Filter "name='chrome.exe'" | Where-Object { $_.CommandLine -like "*del-e2e-profile*" } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }
  Stop-Process -Id $server.Id -Force -ErrorAction SilentlyContinue
}
