# Install CliniVoice on this Windows PC. Run install-windows.cmd in the project folder.
$ErrorActionPreference = "Stop"
if (Get-Variable -Name PSNativeCommandUseErrorActionPreference -ErrorAction SilentlyContinue) {
  $PSNativeCommandUseErrorActionPreference = $false
}
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12

$RepoDir = $env:CLINIVOICE_DIR
if (-not $RepoDir) { $RepoDir = Split-Path -Parent $PSScriptRoot }
$AdminUrl = $env:CLINIVOICE_ADMIN_URL
$ApiUrl = $env:CLINIVOICE_API_URL
if ($null -eq $env:CLINIVOICE_SEED -or $env:CLINIVOICE_SEED -eq "") {
  $Seed = $true
} else {
  $Seed = $env:CLINIVOICE_SEED -eq "1"
}

if (-not $AdminUrl) { $AdminUrl = "http://localhost:3000" }

$Logs = Join-Path $RepoDir "logs"
$Tools = Join-Path $RepoDir "tools"
New-Item -ItemType Directory -Force -Path $Logs, $Tools | Out-Null

function Say($Message) {
  Write-Host ""
  Write-Host "==> $Message"
}

function Test-Port([int]$Port) {
  $client = New-Object System.Net.Sockets.TcpClient
  try {
    $client.Connect("127.0.0.1", $Port)
    return $true
  } catch {
    return $false
  } finally {
    $client.Dispose()
  }
}

function Download-File($Url, $Destination) {
  Say "Downloading $Url"
  Invoke-WebRequest -Uri $Url -OutFile $Destination -UseBasicParsing
}

function Get-NodeHome {
  $node = Get-Command node -ErrorAction SilentlyContinue
  if ($node) {
    $major = [int](& node -p "Number(process.versions.node.split('.')[0])")
    if ($major -ge 18) {
      return (Split-Path -Parent $node.Source)
    }
  }

  Say "Installing Node.js 22"
  $index = Invoke-RestMethod -Uri "https://nodejs.org/dist/index.json"
  $release = $index | Where-Object { $_.version -match "^v22\." } | Select-Object -First 1
  if (-not $release) { throw "Could not find a Node.js 22 release to download" }
  $zip = Join-Path $Tools "node.zip"
  $url = "https://nodejs.org/dist/$($release.version)/node-$($release.version)-win-x64.zip"
  Download-File $url $zip
  $extract = Join-Path $Tools "node-extract"
  if (Test-Path $extract) { Remove-Item -Recurse -Force $extract }
  Expand-Archive -Path $zip -DestinationPath $extract -Force
  $unpacked = Get-ChildItem $extract -Directory | Select-Object -First 1
  $nodeDir = Join-Path $Tools "node"
  if (Test-Path $nodeDir) { Remove-Item -Recurse -Force $nodeDir }
  Move-Item $unpacked.FullName $nodeDir
  return $nodeDir
}

function Ensure-Env {
  $envFile = Join-Path $RepoDir ".env"
  if (Test-Path $envFile) {
    Say ".env already exists, leaving it unchanged"
    return
  }
  $example = Join-Path $RepoDir ".env.example"
  if (-not (Test-Path $example)) { throw ".env.example is missing from the copied project" }
  $bytes = New-Object byte[] 48
  [System.Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($bytes)
  $secret = ($bytes | ForEach-Object { $_.ToString("x2") }) -join ""
  $text = Get-Content -Raw $example
  $text = $text -replace "(?m)^JWT_SECRET=.*$", "JWT_SECRET=$secret"
  $text = $text -replace "(?m)^WEB_ADMIN_URL=.*$", "WEB_ADMIN_URL=$AdminUrl"
  $text = $text -replace "(?m)^API_PROXY_TARGET=.*$", "API_PROXY_TARGET=http://127.0.0.1:4000"
  if ($ApiUrl) {
    $text = $text -replace "(?m)^# NEXT_PUBLIC_API_URL=.*$", "NEXT_PUBLIC_API_URL=$ApiUrl"
    $text = $text -replace "(?m)^EXPO_PUBLIC_API_URL=.*$", "EXPO_PUBLIC_API_URL=$ApiUrl"
  }
  Set-Content -Path $envFile -Value $text -Encoding ascii
  Say "Created .env"
}

function Ensure-MariaDb {
  if (Test-Port 3306) {
    Say "Something is already listening on port 3306. Using that MySQL."
    return
  }

  $root = Join-Path $Tools "mariadb"
  $daemon = Join-Path $root "bin\mariadbd.exe"
  if (-not (Test-Path $daemon)) {
    Say "Installing MariaDB 11.4"
    $version = "11.4.5"
    $zip = Join-Path $Tools "mariadb.zip"
    $url = "https://archive.mariadb.org/mariadb-$version/winx64-packages/mariadb-$version-winx64.zip"
    Download-File $url $zip
    $extract = Join-Path $Tools "mariadb-extract"
    if (Test-Path $extract) { Remove-Item -Recurse -Force $extract }
    Expand-Archive -Path $zip -DestinationPath $extract -Force
    $unpacked = Get-ChildItem $extract -Directory | Select-Object -First 1
    if (Test-Path $root) { Remove-Item -Recurse -Force $root }
    Move-Item $unpacked.FullName $root
    $daemon = Join-Path $root "bin\mariadbd.exe"
  }

  $data = Join-Path $root "data"
  $marker = Join-Path $data "mysql\global_priv.MAD"
  if (-not (Test-Path $marker)) {
    Say "Creating the MariaDB data directory"
    Get-Process mariadbd -ErrorAction SilentlyContinue | Stop-Process -Force
    Start-Sleep -Seconds 2
    if (Test-Path $data) { Remove-Item -Recurse -Force $data }
    New-Item -ItemType Directory -Force -Path $data | Out-Null
    $installer = Join-Path $root "bin\mariadb-install-db.exe"
    if (-not (Test-Path $installer)) { $installer = Join-Path $root "bin\mysql_install_db.exe" }
    if (-not (Test-Path $installer)) { throw "MariaDB install program was not found in $($root)\bin" }
    Push-Location (Join-Path $root "bin")
    try {
      & $installer --datadir="$data"
    } finally {
      Pop-Location
    }
    if (-not (Test-Path $marker)) { throw "MariaDB initialize failed" }
  }

  $bootstrap = (Join-Path $RepoDir "infra\mysql\bootstrap.sql") -replace '\\','/'
  $cmd = Join-Path $RepoDir "scripts\windows\start-mysql.cmd"
  New-Item -ItemType Directory -Force -Path (Split-Path $cmd) | Out-Null
  @(
    "@echo off",
    "`"$daemon`" --no-defaults --datadir=`"$data`" --port=3306 --bind-address=127.0.0.1 --character-set-server=utf8mb4 --collation-server=utf8mb4_unicode_ci --init-file=`"$bootstrap`""
  ) | Set-Content -Path $cmd -Encoding ascii

  Register-BackgroundTask "CliniVoiceMySQL" $cmd
  Say "Waiting for MariaDB"
  $ready = $false
  for ($i = 0; $i -lt 60; $i++) {
    if (Test-Port 3306) { $ready = $true; break }
    Start-Sleep -Seconds 2
  }
  if (-not $ready) { throw "MariaDB did not open port 3306. See $cmd" }
  Start-Sleep -Seconds 5
}

function Register-BackgroundTask($Name, $CommandPath) {
  # /End fails when the task has never been created. That is not an error.
  cmd /c "schtasks /End /TN `"$Name`" >nul 2>&1"
  cmd /c "schtasks /Delete /TN `"$Name`" /F >nul 2>&1"
  & schtasks /Create /TN $Name /TR "`"$CommandPath`"" /SC ONLOGON /F | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Could not register scheduled task $Name" }
  & schtasks /Run /TN $Name | Out-Null
  if ($LASTEXITCODE -ne 0) { throw "Could not start scheduled task $Name" }
}

Say "Installing into $RepoDir"
$nodeHome = Get-NodeHome
$env:Path = "$nodeHome;" + $env:Path
Say "Using Node $(node -v) from $nodeHome"

Ensure-Env
Set-Location $RepoDir

Say "Installing npm packages"
& "$nodeHome\npm.cmd" ci
if ($LASTEXITCODE -ne 0) { throw "npm ci failed" }

Say "Building the API and web admin"
& "$nodeHome\npm.cmd" run build:shared
if ($LASTEXITCODE -ne 0) { throw "build:shared failed" }
& "$nodeHome\npm.cmd" run build:api
if ($LASTEXITCODE -ne 0) { throw "build:api failed" }
if (Test-Path "apps\web-admin\.next") { Remove-Item -Recurse -Force "apps\web-admin\.next" }
& "$nodeHome\npm.cmd" run build:admin
if ($LASTEXITCODE -ne 0) { throw "build:admin failed" }

Ensure-MariaDb

Say "Running database migrations"
& "$nodeHome\npm.cmd" run db:migrate
if ($LASTEXITCODE -ne 0) { throw "database migration failed" }

if ($Seed) {
  Say "Loading demo users"
  & "$nodeHome\npm.cmd" run db:seed
  if ($LASTEXITCODE -ne 0) { throw "db:seed failed" }
  & "$nodeHome\npm.cmd" run db:seed:patients
  if ($LASTEXITCODE -ne 0) { throw "db:seed:patients failed" }
}

$nodeExe = Join-Path $nodeHome "node.exe"
$nextBin = Join-Path $RepoDir "node_modules\next\dist\bin\next"
if (-not (Test-Path $nextBin)) {
  $nextBin = Join-Path $RepoDir "apps\web-admin\node_modules\next\dist\bin\next"
}
if (-not (Test-Path $nextBin)) { throw "Next.js was not installed" }

$winDir = Join-Path $RepoDir "scripts\windows"
New-Item -ItemType Directory -Force -Path $winDir | Out-Null

$apiCmd = Join-Path $winDir "start-api.cmd"
@(
  "@echo off",
  "set PATH=$nodeHome;%PATH%",
  "cd /d `"$RepoDir`"",
  "`"$nodeExe`" apps\api\dist\index.js"
) | Set-Content -Path $apiCmd -Encoding ascii

$adminCmd = Join-Path $winDir "start-admin.cmd"
@(
  "@echo off",
  "set PATH=$nodeHome;%PATH%",
  "cd /d `"$RepoDir\apps\web-admin`"",
  "`"$nodeExe`" `"$nextBin`" start -H 0.0.0.0 -p 3000"
) | Set-Content -Path $adminCmd -Encoding ascii

Say "Starting the API and web admin"
Register-BackgroundTask "CliniVoiceAPI" $apiCmd
Register-BackgroundTask "CliniVoiceAdmin" $adminCmd

try {
  New-NetFirewallRule -DisplayName "CliniVoice API" -Direction Inbound -Protocol TCP -LocalPort 4000 -Action Allow -ErrorAction Stop | Out-Null
  New-NetFirewallRule -DisplayName "CliniVoice Web" -Direction Inbound -Protocol TCP -LocalPort 3000 -Action Allow -ErrorAction Stop | Out-Null
  Say "Opened Windows Firewall ports 3000 and 4000"
} catch {
  Say "Could not change the Windows Firewall. If the pages do not open from another computer, allow TCP 3000 and 4000."
}

Say "Windows install finished"
Write-Host "Open this in the browser on this PC: $AdminUrl"
Write-Host "API: http://127.0.0.1:4000"
Write-Host "These start again when this Windows user logs on."
if ($Seed) {
  Write-Host ""
  Write-Host "Demo login: admin@clinivoice.local"
  Write-Host "Password:   Password123!"
  Write-Host "PIN:        1234"
}
