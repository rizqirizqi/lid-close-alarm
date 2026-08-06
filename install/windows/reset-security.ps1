param(
  [Parameter(Mandatory = $true)][string]$ConfigPath
)

$expectedDirName = "lid-close-alarm"
$expectedFileName = "config.toml"

if (-not (Test-Path -LiteralPath $ConfigPath -PathType Leaf)) {
  throw "Config file not found: $ConfigPath"
}

$configItem = Get-Item -LiteralPath $ConfigPath

if ($configItem.Name -ne $expectedFileName -or $configItem.Directory.Name -ne $expectedDirName) {
  throw "Refusing to modify unexpected config path: $ConfigPath"
}

$contents = Get-Content -LiteralPath $ConfigPath -Raw
$updated = $contents

if ($updated -match '(?m)^\s*password_hash\s*=') {
  $updated = [regex]::Replace($updated, '(?m)^\s*password_hash\s*=.*$', 'password_hash = ""')
} else {
  $updated = $updated.TrimEnd() + [Environment]::NewLine + 'password_hash = ""' + [Environment]::NewLine
}

if ($updated -match '(?m)^\s*enabled\s*=') {
  $updated = [regex]::Replace($updated, '(?m)^\s*enabled\s*=.*$', 'enabled = false')
} else {
  $updated = $updated.TrimEnd() + [Environment]::NewLine + 'enabled = false' + [Environment]::NewLine
}

Set-Content -LiteralPath $ConfigPath -Value $updated -Encoding UTF8

Write-Output "Password reset complete. Protection has been turned off."
