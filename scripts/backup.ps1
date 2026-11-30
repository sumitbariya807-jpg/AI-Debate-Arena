# Windows version of scripts/backup.sh. Run from the repo root:
#   powershell -File scripts\backup.ps1
# Optional: -Upload "rclone copy {} gdrive:ada-backups" copies each backup off
# this machine ({} = the file). Schedule it daily with Task Scheduler.
param([int]$Keep = 14, [string]$Db = 'ai_debate_arena', [string]$Upload = $env:BACKUP_UPLOAD_CMD)
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force backups | Out-Null
$out = "backups\$(Get-Date -Format yyyyMMdd-HHmmss).archive.gz"
$auth = ''
if ($env:MONGO_ROOT_PASSWORD) {
  $user = if ($env:MONGO_ROOT_USER) { $env:MONGO_ROOT_USER } else { 'ada' }
  $auth = "--username $user --password $($env:MONGO_ROOT_PASSWORD) --authenticationDatabase admin"
}
# cmd /c keeps the binary stream intact (PowerShell pipes would re-encode it)
cmd /c "docker compose exec -T mongo mongodump --quiet $auth --db $Db --archive --gzip > `"$out`""
if ($LASTEXITCODE -ne 0 -or -not (Test-Path $out) -or (Get-Item $out).Length -eq 0) {
  Remove-Item $out -ErrorAction SilentlyContinue
  throw "Backup failed"
}
"Saved $out ($((Get-Item $out).Length) bytes)"
if ($Upload) {
  $cmd = $Upload.Replace('{}', $out)
  cmd /c $cmd
  if ($LASTEXITCODE -ne 0) { throw "Off-site upload failed: $cmd" }
  "Uploaded off-site: $cmd"
} else {
  "Note: no upload command set, so this backup is only on this machine."
}
Get-ChildItem backups\*.archive.gz | Sort-Object LastWriteTime -Descending | Select-Object -Skip $Keep | ForEach-Object { Remove-Item $_.FullName; "Removed old $($_.Name)" }
