param(
  [Parameter(Mandatory = $true)][string]$DaemonBinary
)

$ErrorActionPreference = "Stop"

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

# AtLogOn without -User registers for any user and requires elevation.
$currentUser = [System.Security.Principal.WindowsIdentity]::GetCurrent().Name
$action = New-ScheduledTaskAction -Execute $target -Argument "--foreground"
$trigger = New-ScheduledTaskTrigger -AtLogOn -User $currentUser
$principal = New-ScheduledTaskPrincipal -UserId $currentUser -LogonType Interactive -RunLevel Limited
$settings = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries
Register-ScheduledTask -TaskName "LidCloseAlarmDaemon" -Action $action -Trigger $trigger -Settings $settings -Principal $principal -Force | Out-Null

$pidFile = Join-Path $env:APPDATA "lid-close-alarm\daemon.pid"
if (Test-Path $pidFile) {
  $pidText = (Get-Content -Path $pidFile -ErrorAction SilentlyContinue | Select-Object -First 1)
  if ($pidText -match '^\d+$') {
    $daemonPid = [int]$pidText
    try {
      Stop-Process -Id $daemonPid -Force -ErrorAction SilentlyContinue
    } catch {}
  }
}

Start-ScheduledTask -TaskName "LidCloseAlarmDaemon" -ErrorAction SilentlyContinue
Write-Output "Registered and started scheduled task LidCloseAlarmDaemon"
