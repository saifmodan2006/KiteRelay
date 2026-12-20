param([string]$InterfaceAlias = 'Wi-Fi')
$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
$python = Join-Path $PWD '.venv/Scripts/python.exe'
$adapter = @(Get-NetIPAddress -InterfaceAlias $InterfaceAlias -AddressFamily IPv4 -AddressState Preferred | Where-Object { $_.IPAddress -notlike '169.254.*' })
if ($adapter.Count -ne 1) { throw 'Choose one active private Wi-Fi network.' }
if (!(Test-Path 'dist/index.html')) { throw 'Run npm run build first.' }
if ((Invoke-RestMethod 'http://127.0.0.1:8043/api/session' -TimeoutSec 5).role -ne 'guest') { throw 'Start the local API first.' }
$ip = $adapter[0].IPAddress
$prefix = $adapter[0].PrefixLength
Write-Host 'Use only on trusted Wi-Fi. Ctrl+C closes mobile access. The firewall is unchanged.'
& $python -m tools.mobile "$ip/$prefix"
