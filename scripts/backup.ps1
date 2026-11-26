# Windows version of scripts/backup.sh. Run from the repo root:
#   powershell -File scripts\backup.ps1
# Schedule it with Task Scheduler to run daily.
param([int]$Keep = 14, [string]$Db = 'ai_debate_arena')
$ErrorActionPreference = 'Stop'
New-Item -ItemType Directory -Force backups | Out-Null
$out = "backups\$(Get-Date -Format yyyyMMdd-HHmmss).archive.gz"
# cmd /c keeps the binary stream intact (PowerShell pipes would re-encode it)
cmd /c "docker compose exec -T mongo mongodump --quiet --db $Db --archive --gzip > `"$out`""
if ($LASTEXITCODE -ne 0 -or -not (Test-Path $out) -or (Get-Item $out).Length -eq 0) {
  Remove-Item $out -ErrorAction SilentlyContinue
  throw "Backup failed"
}
"Saved $out ($((Get-Item $out).Length) bytes)"
Get-ChildItem backups\*.archive.gz | Sort-Object LastWriteTime -Descending | Select-Object -Skip $Keep | ForEach-Object { Remove-Item $_.FullName; "Removed old $($_.Name)" }
