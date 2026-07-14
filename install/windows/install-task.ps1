param(
  [Parameter(Mandatory = $true)][string]$DaemonBinary
)

$installDir = Join-Path $env:LOCALAPPDATA "LidCloseAlarm"
New-Item -ItemType Directory -Force -Path $installDir | Out-Null
$target = Join-Path $installDir "lid-close-alarm-daemon.exe"
Copy-Item -Force $DaemonBinary $target

$action = New-ScheduledTaskAction -Execute $target -Argument "--foreground"
$trigger = New-ScheduledTaskTrigger -AtLogOn
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName "LidCloseAlarmDaemon" -Action $action -Trigger $trigger -Settings $settings -Force | Out-Null

Write-Output "Registered scheduled task LidCloseAlarmDaemon"
