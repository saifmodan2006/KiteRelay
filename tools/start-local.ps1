$ErrorActionPreference = 'Stop'
Set-Location (Split-Path -Parent $PSScriptRoot)
$python = Join-Path $PWD '.venv/Scripts/python.exe'
if (!(Test-Path $python)) { throw 'Follow docs/zero-cost-setup.md to create the local environment.' }
if ($env:AWS_LAMBDA_FUNCTION_NAME -or ($env:DYNAMO_URL -and $env:DYNAMO_URL -ne 'http://127.0.0.1:8042')) {
    throw 'The demo launcher requires DynamoDB Local on 127.0.0.1 port 8042.'
}
$existing = docker ps -a --filter 'name=^/kiterelay-db$' --format '{{.Names}}'
if ($LASTEXITCODE) { throw 'Start Docker first.' }
if ($existing -eq 'kiterelay-db') {
    docker start kiterelay-db
} else {
    docker compose up -d dynamodb
}
if ($LASTEXITCODE) { throw 'Could not start DynamoDB Local.' }
if (Test-Path '.mapcache/ahmedabad.osrm.partition') {
    docker compose --profile routing up -d osrm
    if ($LASTEXITCODE) { throw 'Check the local graph and port 5000.' }
    $env:OSRM_URL = 'http://127.0.0.1:5000'
} else {
    $env:OSRM_URL = ''
    Write-Warning 'Using estimates. See docs/routing.md to build the graph.'
}
if (!(Test-Path "$env:LOCALAPPDATA/KiteRelay/accounts.json")) {
    & $python -m api.accounts
    if ($LASTEXITCODE) { throw 'Check the local accounts directory.' }
}
& $python -m api.store
if ($LASTEXITCODE) { throw 'Could not initialize the local board.' }
& $python -m uvicorn api.main:app --host 127.0.0.1 --port 8043
