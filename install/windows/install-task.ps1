param(
  [Parameter(Mandatory = $true)][string]$DaemonBinary
)

$installDir = Join-Path $env:LOCALAPPDATA "LidCloseAlarm"
New-Item -ItemType Directory -Force -Path $installDir | Out-Null
$target = Join-Path $installDir "lid-close-alarm-daemon.exe"
Copy-Item -Force $DaemonBinary $target

$sourceDir = Split-Path -Parent $DaemonBinary
$alarmSource = Join-Path $sourceDir "default-alarm.wav"
$alarmFallback = Join-Path (Split-Path -Parent $sourceDir) "assets\default-alarm.wav"
$alarmTarget = Join-Path $installDir "default-alarm.wav"
if (Test-Path $alarmSource) {
  Copy-Item -Force $alarmSource $alarmTarget
} elseif (Test-Path $alarmFallback) {
  Copy-Item -Force $alarmFallback $alarmTarget
}

$action = New-ScheduledTaskAction -Execute $target -Argument "--foreground"
$trigger = New-ScheduledTaskTrigger -AtLogOn
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName "LidCloseAlarmDaemon" -Action $action -Trigger $trigger -Settings $settings -Force | Out-Null

$pidFile = Join-Path $env:APPDATA "lid-close-alarm\daemon.pid"
if (Test-Path $pidFile) {
  $pidText = (Get-Content -Path $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1)
  if ($pidText -match '^\d+$') {
    $pid = [int]$pidText
    try {
      Stop-Process -Id $pid -Force -ErrorAction SilentlyContinue
    } catch {}
  }
}

Start-ScheduledTask -TaskName "LidCloseAlarmDaemon" -ErrorAction SilentlyContinue
Write-Output "Registered and started scheduled task LidCloseAlarmDaemon"
