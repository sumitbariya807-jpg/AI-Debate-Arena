# Windows helper: starts Docker Desktop when it crashes on launch because of
# stale AF_UNIX socket files left behind after a reboot. It renames (does not
# delete) the affected folders, starts Docker Desktop and waits until it's ready.
#   powershell -File scripts\start-docker-desktop.ps1
$ts = Get-Date -Format yyyyMMddHHmmss
foreach ($p in "$env:LOCALAPPDATA\Docker\run", "$env:LOCALAPPDATA\docker-secrets-engine") {
  if (Test-Path $p) {
    $stale = Get-ChildItem $p -Recurse -Force -File -ErrorAction SilentlyContinue | Where-Object { $_.Attributes -band [IO.FileAttributes]::ReparsePoint }
    if ($stale) {
      try { Rename-Item -LiteralPath $p -NewName ((Split-Path $p -Leaf) + ".old-$ts") -ErrorAction Stop; "Set aside $p ($($stale.Count) stale sockets)" }
      catch { "Could not rename $p : $($_.Exception.Message)" }
    }
  }
}
Start-Process "C:\Program Files\Docker\Docker\Docker Desktop.exe"
$v = $null; $deadline = (Get-Date).AddMinutes(3)
while ((Get-Date) -lt $deadline) { $v = docker info --format '{{.ServerVersion}}' 2>$null; if ($LASTEXITCODE -eq 0 -and $v) { break }; $v = $null; Start-Sleep 5 }
if ($v) { "Docker is ready: $v" } else { "Docker did not start within 3 minutes" }
