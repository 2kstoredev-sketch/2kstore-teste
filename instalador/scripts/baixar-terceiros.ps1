# Rode num computador COM internet antes de ir ao cliente: baixa para instalador\terceiros o Node.js (LTS x64),
# o Firebird 5 (zip x64) e o driver node-firebird. Depois gere o Setup.exe: ele instala sem precisar de internet.
$ErrorActionPreference = 'Stop'; $ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$ter = Join-Path (Split-Path $PSScriptRoot -Parent) 'terceiros'; New-Item -ItemType Directory -Force -Path $ter | Out-Null
$idx = Invoke-RestMethod 'https://nodejs.org/dist/index.json' -UseBasicParsing
$lts = $idx | Where-Object { $_.lts -and $_.files -contains 'win-x64-msi' } | Select-Object -First 1
$n = "node-$($lts.version)-x64.msi"; Write-Host "Node.js $($lts.version)"; Invoke-WebRequest "https://nodejs.org/dist/$($lts.version)/$n" -OutFile (Join-Path $ter $n) -UseBasicParsing
$rels = Invoke-RestMethod 'https://api.github.com/repos/FirebirdSQL/firebird/releases?per_page=30' -UseBasicParsing -Headers @{ 'User-Agent' = '2kStore-instalador' }
$a = $rels | Where-Object { -not $_.prerelease -and $_.tag_name -match '^v5\.' } | ForEach-Object { $_.assets } | Where-Object { $_.name -match '^Firebird-5\.[\d\.]+-\d+-(windows-)?x64\.zip$' } | Select-Object -First 1
Write-Host "Firebird $($a.name)"; Invoke-WebRequest $a.browser_download_url -OutFile (Join-Path $ter $a.name) -UseBasicParsing
Push-Location $ter; try { & npm install node-firebird --no-audit --no-fund --omit=dev } finally { Pop-Location }
Write-Host "Pronto: $ter" -ForegroundColor Green
