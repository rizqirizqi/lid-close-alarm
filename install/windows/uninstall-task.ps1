$ErrorActionPreference = "SilentlyContinue"

$taskName = "LidCloseAlarmDaemon"
$installDir = Join-Path $env:LOCALAPPDATA "LidCloseAlarm"

Unregister-ScheduledTask -TaskName $taskName -Confirm:$false -ErrorAction SilentlyContinue | Out-Null

if (Test-Path $installDir) {
  Remove-Item -Recurse -Force $installDir
}

Write-Output "Removed scheduled task LidCloseAlarmDaemon"
