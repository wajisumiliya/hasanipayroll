$ErrorActionPreference = 'Stop'
Set-Location $PSScriptRoot
try {
    $Node = Get-Command node.exe -ErrorAction Stop
    $OpenSSL = Get-Command openssl.exe -ErrorAction SilentlyContinue
    if (!$OpenSSL) {
        $candidate = Join-Path $env:ProgramFiles 'Git\usr\bin\openssl.exe'
        if (Test-Path $candidate -PathType Leaf) { $OpenSSL = Get-Item $candidate }
    }
    if (!$OpenSSL) { throw 'Install OpenSSL or Git for Windows; no certificate is bundled.' }
    $ssl = if ($OpenSSL.Source) { $OpenSSL.Source } else { $OpenSSL.FullName }
    $IP = Read-Host 'Enter HQ PC private IPv4 address (use 127.0.0.1 for PC-only testing)'
    if ($IP -notmatch '^(10\.|127\.|192\.168\.|172\.(1[6-9]|2[0-9]|3[01])\.)' -or !($IP -match '^\d{1,3}(\.\d{1,3}){3}$')) { throw 'Private IPv4 required.' }
    if ($IP -ne '127.0.0.1' -and !(Get-NetIPAddress -AddressFamily IPv4 -IPAddress $IP -ErrorAction SilentlyContinue)) { throw 'Address is not assigned to this PC.' }
    $root = Join-Path $env:LOCALAPPDATA 'HasaniV100Lab'
    $data = Join-Path $root 'data'
    $tls = Join-Path $root 'tls'
    New-Item -Type Directory -Force $data,$tls | Out-Null
    $key = Join-Path $tls 'key.pem'
    $cert = Join-Path $tls 'cert.pem'
    if ((Test-Path $key) -xor (Test-Path $cert)) { throw 'Incomplete TLS pair. Preserve existing files and review before continuing.' }
    if (!(Test-Path $key)) {
        & $ssl req -x509 -newkey rsa:2048 -nodes -days 365 -subj "/CN=$IP" -addext "subjectAltName=IP:$IP" -keyout $key -out $cert
        if ($LASTEXITCODE -ne 0) { throw 'TLS certificate generation failed.' }
    }
    $entry = Join-Path $PSScriptRoot 'backend\scripts\attendance-v100-lab.mjs'
    if (!(Test-Path $entry -PathType Leaf)) { throw 'HQ source files missing; extract the complete ZIP.' }
    Write-Host 'Open http://127.0.0.1:19100 in this PC browser after server start.' -ForegroundColor Green
    Write-Host 'Synthetic only. Do not expose this server through public forwarding or a production reverse proxy.'
    & $Node.Source $entry $data $IP $key $cert
    if ($LASTEXITCODE -ne 0) { throw 'HQ lab stopped with an error.' }
} catch { Write-Host $_.Exception.Message -ForegroundColor Red; exit 1 }
