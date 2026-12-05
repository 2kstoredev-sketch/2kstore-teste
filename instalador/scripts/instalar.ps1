# Instalador da 2kStore (K'INFOR SISTEMA PDV) - chamado pelo 2kStore-Setup.exe, mas pode ser rodado sozinho como Administrador:
#   powershell -ExecutionPolicy Bypass -File instalar.ps1 -Modo Servidor
#   powershell -ExecutionPolicy Bypass -File instalar.ps1 -Modo Estacao -ServidorIP 192.168.0.10 -Token XXXXX
# Servidor: Node.js + Firebird 5 (instância própria "2kStore", sem mexer no Firebird do sistema antigo) + banco criado +
#           2K Service ligando com o Windows + backup diário + firewall + atalhos.
# Estação:  Node.js (pontes do ACBr e do TEF) + atalhos já apontando para o servidor.
# Para instalar sem internet, coloque em instalador\terceiros: o .msi do Node.js (x64), o .zip do Firebird 5 (windows-x64)
# e, se quiser, a pasta node_modules\node-firebird.
param(
  [ValidateSet('Servidor', 'Estacao')][string]$Modo = 'Servidor',
  [string]$Pasta = 'C:\KINFOR\2kStore',
  [string]$ServidorIP = '',
  [string]$Token = ''
)
$ErrorActionPreference = 'Stop'
$ProgressPreference = 'SilentlyContinue'
[Net.ServicePointManager]::SecurityProtocol = [Net.SecurityProtocolType]::Tls12
$Terceiros = Join-Path $Pasta 'instalador\terceiros'
$Baixados = Join-Path $Pasta 'instalador\baixados'
$FbPasta = 'C:\KINFOR\Firebird5'
$FbInstancia = '2kStore'
$FbServico = "FirebirdServer$FbInstancia"
$Dados = Join-Path $Pasta 'dados'
$SvcPasta = Join-Path $Pasta 'servico-2k'
$SvcDados = Join-Path $SvcPasta 'dados'
New-Item -ItemType Directory -Force -Path $Dados, $SvcDados, $Baixados | Out-Null
$Log = Join-Path $Pasta 'instalador\instalacao.log'
try { Start-Transcript -Path $Log -Append | Out-Null } catch {}

# Programas de linha de comando (isql, instsvc, npm...) escrevem avisos no erro padrão; isso não pode derrubar o instalador.
function Rodar([scriptblock]$bloco) { $antes = $ErrorActionPreference; $ErrorActionPreference = 'Continue'; try { & $bloco } finally { $ErrorActionPreference = $antes } }
function Passo($t) { Write-Host ''; Write-Host "==> $t" -ForegroundColor Cyan }
function Ok($t) { Write-Host "    OK  $t" -ForegroundColor Green }
function Atencao($t) { Write-Host "    !!  $t" -ForegroundColor Yellow }
function Falhou($t) { Write-Host ''; Write-Host "ERRO: $t" -ForegroundColor Red; Write-Host "Veja o registro em $Log"; try { Stop-Transcript | Out-Null } catch {}; Read-Host 'Tecle Enter para fechar'; exit 1 }
function SenhaAleatoria([int]$n = 20) { $c = 'ABCDEFGHJKLMNPQRSTUVWXYZabcdefghijkmnpqrstuvwxyz23456789'; $b = New-Object byte[] $n; [Security.Cryptography.RandomNumberGenerator]::Create().GetBytes($b); -join ($b | ForEach-Object { $c[$_ % $c.Length] }) }
function SoAdmins($arq) { & icacls $arq /inheritance:r /grant:r '*S-1-5-32-544:(F)' '*S-1-5-18:(F)' | Out-Null }
function Baixar($url, $destino) { Write-Host "    baixando $url"; Invoke-WebRequest -Uri $url -OutFile $destino -UseBasicParsing; $destino }
function AtualizarPath { $env:Path = [Environment]::GetEnvironmentVariable('Path', 'Machine') + ';' + [Environment]::GetEnvironmentVariable('Path', 'User') }
function PortaOcupada([int]$p) { [bool](Get-NetTCPConnection -LocalPort $p -State Listen -ErrorAction SilentlyContinue) }
function Atalho($nome, $alvo, $argumentos = '', $icone = '') {
  $sh = New-Object -ComObject WScript.Shell
  $l = $sh.CreateShortcut((Join-Path ([Environment]::GetFolderPath('CommonDesktopDirectory')) "$nome.lnk"))
  $l.TargetPath = $alvo; $l.Arguments = $argumentos; if ($icone) { $l.IconLocation = $icone }; $l.WorkingDirectory = $Pasta; $l.Save()
}
function AtalhoNavegador($nome, $url, $icone) {
  $edge = @("${env:ProgramFiles(x86)}\Microsoft\Edge\Application\msedge.exe", "$env:ProgramFiles\Microsoft\Edge\Application\msedge.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
  $chrome = @("$env:ProgramFiles\Google\Chrome\Application\chrome.exe", "${env:ProgramFiles(x86)}\Google\Chrome\Application\chrome.exe") | Where-Object { Test-Path $_ } | Select-Object -First 1
  $nav = if ($chrome) { $chrome } elseif ($edge) { $edge } else { $null }
  if ($nav) { Atalho $nome $nav "--app=`"$url`"" $icone } else { Atalho $nome $url '' $icone }
}
function TarefaNode($nome, $pastaTrab, $script, $envs, [switch]$AoEntrar) {
  $node = (Get-Command node -ErrorAction Stop).Source
  $cmd = Join-Path $pastaTrab ("tarefa-" + ($script -replace '\.js$', '') + '.cmd')
  $linhas = @('@echo off', "cd /d `"$pastaTrab`"") + ($envs | ForEach-Object { "set $_" }) + @("`"$node`" $script >> `"$pastaTrab\tarefa.log`" 2>&1")
  Set-Content -Path $cmd -Value $linhas -Encoding ASCII
  $acao = New-ScheduledTaskAction -Execute 'cmd.exe' -Argument "/c `"$cmd`""
  $cfg = New-ScheduledTaskSettingsSet -AllowStartIfOnBatteries -DontStopIfGoingOnBatteries -StartWhenAvailable -RestartCount 999 -RestartInterval (New-TimeSpan -Minutes 1) -ExecutionTimeLimit ([TimeSpan]::Zero)
  if ($AoEntrar) { $usuarios = (New-Object Security.Principal.SecurityIdentifier 'S-1-5-32-545').Translate([Security.Principal.NTAccount]).Value; $gat = New-ScheduledTaskTrigger -AtLogOn; $quem = New-ScheduledTaskPrincipal -GroupId $usuarios -RunLevel Limited }
  else { $gat = New-ScheduledTaskTrigger -AtStartup; $quem = New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest }
  Register-ScheduledTask -TaskName $nome -Action $acao -Trigger $gat -Settings $cfg -Principal $quem -Force | Out-Null
  try { Start-ScheduledTask -TaskName $nome } catch { Atencao "a tarefa $nome liga no próximo início/entrada no Windows" }
}

# ---------------- verificações ----------------
Passo "Instalação da 2kStore ($Modo) em $Pasta"
$admin = ([Security.Principal.WindowsPrincipal][Security.Principal.WindowsIdentity]::GetCurrent()).IsInRole([Security.Principal.WindowsBuiltInRole]::Administrator)
if (-not $admin) { Falhou 'Execute como Administrador.' }
if (-not [Environment]::Is64BitOperatingSystem) { Falhou 'A 2kStore precisa do Windows 10 de 64 bits.' }
if ([Environment]::OSVersion.Version.Major -lt 10) { Falhou 'A 2kStore precisa do Windows 10 ou mais novo.' }
Ok "Windows $([Environment]::OSVersion.Version) 64 bits, Administrador"

# ---------------- Node.js ----------------
Passo 'Node.js (roda o 2K Service e as pontes do ACBr/TEF)'
AtualizarPath
$nodeOk = $false
try { $v = (& node -v) -replace '^v', ''; if ([int]($v.Split('.')[0]) -ge 18) { $nodeOk = $true; Ok "Node.js $v já instalado" } } catch {}
if (-not $nodeOk) {
  $msi = Get-ChildItem -Path $Terceiros -Filter 'node-v*-x64.msi' -ErrorAction SilentlyContinue | Sort-Object Name -Descending | Select-Object -First 1
  if ($msi) { $msi = $msi.FullName; Ok "usando o instalador local $msi" }
  else {
    try {
      $idx = Invoke-RestMethod -Uri 'https://nodejs.org/dist/index.json' -UseBasicParsing
      $lts = $idx | Where-Object { $_.lts -and $_.files -contains 'win-x64-msi' } | Select-Object -First 1
      $msi = Baixar "https://nodejs.org/dist/$($lts.version)/node-$($lts.version)-x64.msi" (Join-Path $Baixados "node-$($lts.version)-x64.msi")
    } catch { Falhou "Não consegui baixar o Node.js ($($_.Exception.Message)). Sem internet? Coloque o node-vXX-x64.msi em $Terceiros e rode de novo." }
  }
  $p = Start-Process msiexec.exe -ArgumentList "/i `"$msi`" /qn /norestart" -Wait -PassThru
  if ($p.ExitCode -ne 0 -and $p.ExitCode -ne 3010) { Falhou "O instalador do Node.js terminou com código $($p.ExitCode)." }
  AtualizarPath; Ok "Node.js $(& node -v) instalado"
}

if ($Modo -eq 'Servidor') {
  # ---------------- Firebird 5 ----------------
  Passo 'Firebird 5 (instância própria da 2kStore)'
  $antigos = Get-Service -ErrorAction SilentlyContinue | Where-Object { $_.Name -like 'Firebird*' -and $_.Name -ne $FbServico }
  if ($antigos) { Atencao ("Já existe Firebird neste computador (" + (($antigos | ForEach-Object { $_.Name }) -join ', ') + "): ele NÃO será alterado. A 2kStore usa a instância própria em $FbPasta.") }
  $cred = Join-Path $SvcDados 'firebird.json'
  $credSys = Join-Path $Dados 'firebird-sysdba.txt'
  $jaInstalado = (Test-Path (Join-Path $FbPasta 'firebird.exe')) -and (Get-Service -Name $FbServico -ErrorAction SilentlyContinue)
  if ($jaInstalado -and (Test-Path $cred)) {
    $c = Get-Content $cred -Raw | ConvertFrom-Json; $porta = [int]$c.porta; Ok "Firebird da 2kStore já instalado (porta $porta), mantido"
  } else {
    $zip = Get-ChildItem -Path $Terceiros -Filter 'Firebird-5*.zip' -ErrorAction SilentlyContinue | Where-Object { $_.Name -match 'x64' -and $_.Name -notmatch 'pdb' } | Sort-Object Name -Descending | Select-Object -First 1
    if ($zip) { $zip = $zip.FullName; Ok "usando o pacote local $zip" }
    else {
      try {
        $rels = Invoke-RestMethod -Uri 'https://api.github.com/repos/FirebirdSQL/firebird/releases?per_page=30' -UseBasicParsing -Headers @{ 'User-Agent' = '2kStore-instalador' }
        $asset = $rels | Where-Object { -not $_.prerelease -and $_.tag_name -match '^v5\.' } | ForEach-Object { $_.assets } | Where-Object { $_.name -match '^Firebird-5\.[\d\.]+-\d+-(windows-)?x64\.zip$' } | Select-Object -First 1
        if (-not $asset) { throw 'pacote zip x64 do Firebird 5 não encontrado nas versões publicadas' }
        $zip = Baixar $asset.browser_download_url (Join-Path $Baixados $asset.name)
      } catch { Falhou "Não consegui baixar o Firebird 5 ($($_.Exception.Message)). Coloque o Firebird-5.x-windows-x64.zip em $Terceiros e rode de novo." }
    }
    if (Get-Service -Name $FbServico -ErrorAction SilentlyContinue) { Rodar { & (Join-Path $FbPasta 'instsvc.exe') stop -n $FbInstancia 2>&1 | Out-Null } }
    New-Item -ItemType Directory -Force -Path $FbPasta | Out-Null
    Expand-Archive -Path $zip -DestinationPath $FbPasta -Force
    $sub = Get-ChildItem $FbPasta -Directory | Where-Object { Test-Path (Join-Path $_.FullName 'firebird.exe') } | Select-Object -First 1
    if ($sub -and -not (Test-Path (Join-Path $FbPasta 'firebird.exe'))) { Get-ChildItem $sub.FullName | Move-Item -Destination $FbPasta -Force; Remove-Item $sub.FullName -Recurse -Force }
    if (-not (Test-Path (Join-Path $FbPasta 'firebird.exe'))) { Falhou "O pacote do Firebird não tem firebird.exe ($zip)." }
    $porta = 3050; if (PortaOcupada 3050) { $porta = 3051; while (PortaOcupada $porta) { $porta++ } ; Atencao "A porta 3050 está em uso (sistema antigo?). A 2kStore usa a porta $porta." }
    # firebird.conf: porta, SuperServer, autenticação Srp, criptografia de rede ligada, cache para máquina de 4 GB
    $conf = Join-Path $FbPasta 'firebird.conf'
    $txt = Get-Content $conf -Raw
    $chaves = [ordered]@{ RemoteServicePort = "$porta"; ServerMode = 'Super'; AuthServer = 'Srp256, Srp'; UserManager = 'Srp'; WireCrypt = 'Enabled'; DefaultDbCachePages = '2048' }
    foreach ($k in $chaves.Keys) { $txt = ([regex]"(?m)^\s*#?\s*$k\s*=.*$").Replace($txt, "$k = $($chaves[$k])", 1); if ($txt -notmatch "(?m)^$k = ") { $txt += "`r`n$k = $($chaves[$k])" } }
    Set-Content -Path $conf -Value $txt -Encoding ASCII
    $dbconf = Join-Path $FbPasta 'databases.conf'
    $fdb = Join-Path $Dados '2KSTORE.FDB'
    if (-not (Select-String -Path $dbconf -Pattern '^\s*2kstore\s*=' -Quiet)) { Add-Content -Path $dbconf -Value "`r`n2kstore = $fdb" -Encoding ASCII }
    # SYSDBA: inicializa a base de segurança em modo embarcado (antes de ligar o serviço)
    $senhaSys = if (Test-Path $credSys) { (Get-Content $credSys | Select-String '^SYSDBA=').Line.Split('=', 2)[1] } else { SenhaAleatoria }
    $isql = Join-Path $FbPasta 'isql.exe'
    Rodar { "create or alter user SYSDBA password '$senhaSys' using plugin Srp; commit; quit;" | & $isql -user SYSDBA -q security.db 2>&1 | Out-Host }
    Set-Content -Path $credSys -Value @("Firebird da 2kStore (instância $FbInstancia, porta $porta)", "SYSDBA=$senhaSys", "Banco: localhost/$porta`:2kstore ($fdb)", 'Guarde este arquivo. Só administradores conseguem abri-lo.') -Encoding UTF8
    SoAdmins $credSys
    # serviço do Windows com nome próprio (não conflita com o Firebird do sistema antigo)
    $inst = Join-Path $FbPasta 'instsvc.exe'
    Rodar { & $inst remove -n $FbInstancia 2>&1 | Out-Null }
    Rodar { & $inst install -auto -n $FbInstancia 2>&1 | Out-Host }
    Rodar { & $inst start -n $FbInstancia 2>&1 | Out-Host }
    Start-Sleep -Seconds 3
    if ((Get-Service -Name $FbServico).Status -ne 'Running') { Falhou "O serviço $FbServico não ligou. Veja $FbPasta\firebird.log" }
    Ok "Firebird 5 ligado como serviço $FbServico na porta $porta"
    # banco + usuário da aplicação
    $senhaApp = SenhaAleatoria
    if (Test-Path $fdb) { Atencao "Banco $fdb já existe: mantido (só a senha do usuário da aplicação é renovada)."; Rodar { "create or alter user K2STORE password '$senhaApp' using plugin Srp; commit; quit;" | & $isql -user SYSDBA -password $senhaSys -q "localhost/$porta`:2kstore" 2>&1 | Out-Host } }
    else {
      $sql = (Get-Content (Join-Path $PSScriptRoot 'schema.sql') -Raw).Replace('{BANCO}', "localhost/$porta`:2kstore").Replace('{SENHA_SYSDBA}', $senhaSys).Replace('{USUARIO_APP}', 'K2STORE').Replace('{SENHA_APP}', $senhaApp)
      $tmp = Join-Path $env:TEMP '2kstore-schema.sql'; Set-Content -Path $tmp -Value $sql -Encoding UTF8
      Rodar { & $isql -user SYSDBA -password $senhaSys -q -i $tmp 2>&1 | Out-Host }
      Remove-Item $tmp -Force
      if (-not (Test-Path $fdb)) { Falhou 'O banco 2KSTORE.FDB não foi criado (veja as mensagens do isql acima).' }
    }
    $cfgFb = [ordered]@{ ativo = $true; host = '127.0.0.1'; porta = $porta; banco = '2kstore'; usuario = 'K2STORE'; senha = $senhaApp; instancia = $FbInstancia; pasta = $FbPasta }
    Set-Content -Path $cred -Value ($cfgFb | ConvertTo-Json) -Encoding UTF8
    SoAdmins $cred
    Ok "Banco $fdb pronto (usuário K2STORE; SYSDBA guardado em $credSys)"
  }

  # ---------------- driver do Firebird para o 2K Service ----------------
  Passo 'Driver do Firebird para o 2K Service'
  $mod = Join-Path $SvcPasta 'node_modules\node-firebird'
  $local = Join-Path $Terceiros 'node_modules\node-firebird'
  if (Test-Path $mod) { Ok 'node-firebird já instalado' }
  elseif (Test-Path $local) { Copy-Item -Recurse -Force (Join-Path $Terceiros 'node_modules') $SvcPasta; Ok 'node-firebird copiado do pacote local' }
  else {
    Push-Location $SvcPasta
    try { Rodar { & npm install node-firebird --no-audit --no-fund --omit=dev 2>&1 | Out-Host }; if (Test-Path $mod) { Ok 'node-firebird instalado' } else { throw 'npm não instalou' } }
    catch { Atencao "Não instalei o node-firebird ($($_.Exception.Message)). O 2K Service funciona normalmente com o diário em arquivo; o espelho no Firebird liga quando você rodar 'npm install node-firebird' na pasta servico-2k com internet." }
    finally { Pop-Location }
  }

  # ---------------- 2K Service ----------------
  Passo '2K Service (liga sozinho com o Windows)'
  Rodar { & schtasks /Delete /TN '2K Service' /F 2>&1 | Out-Null }
  TarefaNode '2K Service' $SvcPasta 'servico.js' @('SERVICO_ESCUTA=0.0.0.0')
  $tokenArq = Join-Path $SvcDados 'token.txt'; $tok = ''
  for ($i = 0; $i -lt 30 -and -not $tok; $i++) { Start-Sleep -Seconds 1; try { $r = Invoke-RestMethod -Uri 'http://127.0.0.1:3636/' -UseBasicParsing -TimeoutSec 2; if ($r.ok -and (Test-Path $tokenArq)) { $tok = (Get-Content $tokenArq -Raw).Trim() } } catch {} }
  if (-not $tok) { Atencao "O 2K Service não respondeu em 30 s. Veja $SvcPasta\tarefa.log" } else { Ok '2K Service no ar em http://127.0.0.1:3636' }
  try { $st = Invoke-RestMethod -Uri 'http://127.0.0.1:3636/status' -Headers @{ 'x-token' = $tok } -UseBasicParsing -TimeoutSec 5; if ($st.firebird.conectado) { Ok 'espelho no Firebird conectado' } elseif ($st.firebird.erro) { Atencao "espelho no Firebird: $($st.firebird.erro)" } } catch {}

  # ---------------- firewall (só rede local) ----------------
  Passo 'Firewall (só a rede local)'
  foreach ($r in @(@{ n = '2kStore - 2K Service'; p = 3636 }, @{ n = '2kStore - Firebird'; p = $porta })) {
    Get-NetFirewallRule -DisplayName $r.n -ErrorAction SilentlyContinue | Remove-NetFirewallRule
    New-NetFirewallRule -DisplayName $r.n -Direction Inbound -Action Allow -Protocol TCP -LocalPort $r.p -Profile Private, Domain -RemoteAddress LocalSubnet | Out-Null
  }
  Ok "portas 3636 e $porta liberadas para a rede local"
  $perfil = Get-NetConnectionProfile -ErrorAction SilentlyContinue | Where-Object { $_.NetworkCategory -eq 'Public' }
  if ($perfil) { Atencao 'A rede deste computador está como "Pública": os caixas não vão enxergar o servidor. Mude para "Privada" nas configurações de rede do Windows.' }

  # ---------------- backup diário do Firebird ----------------
  Passo 'Backup diário do banco (23:30, guarda 15 dias)'
  $bkPasta = Join-Path $Pasta 'backup'; New-Item -ItemType Directory -Force -Path $bkPasta | Out-Null
  $bkScript = Join-Path $Pasta 'instalador\scripts\backup-firebird.ps1'
  $acao = New-ScheduledTaskAction -Execute 'powershell.exe' -Argument "-NoProfile -ExecutionPolicy Bypass -File `"$bkScript`" -Pasta `"$Pasta`""
  Register-ScheduledTask -TaskName '2kStore - Backup do banco' -Action $acao -Trigger (New-ScheduledTaskTrigger -Daily -At '23:30') -Principal (New-ScheduledTaskPrincipal -UserId 'SYSTEM' -LogonType ServiceAccount -RunLevel Highest) -Settings (New-ScheduledTaskSettingsSet -StartWhenAvailable) -Force | Out-Null
  Ok "backup em $bkPasta"

  # ---------------- atalhos ----------------
  Passo 'Atalhos na área de trabalho'
  $base = 'file:///' + ($Pasta -replace '\\', '/')
  AtalhoNavegador '2kStore Retaguarda' "$base/index.html" (Join-Path $Pasta 'assets\icones\2kstore.ico')
  AtalhoNavegador '2KPDV' "$base/index.html#pdv" (Join-Path $Pasta 'assets\icones\2kpdv.ico')
  if ($tok) { AtalhoNavegador 'KDS Cozinha' "http://127.0.0.1:3636/kds?token=$tok" (Join-Path $Pasta 'assets\icones\kfood.ico') }
  Ok 'Retaguarda, 2KPDV e KDS'

  # ---------------- resumo ----------------
  $ips = (Get-NetIPAddress -AddressFamily IPv4 -ErrorAction SilentlyContinue | Where-Object { $_.IPAddress -notlike '127.*' -and $_.IPAddress -notlike '169.254.*' } | ForEach-Object { $_.IPAddress }) -join ', '
  $resumo = @(
    "2kStore instalada como SERVIDOR em $(Get-Date -Format 'dd/MM/yyyy HH:mm')",
    "Pasta: $Pasta",
    "IP(s) deste computador: $ips",
    "2K Service: http://IP:3636  (token: $tokenArq)",
    "KDS: http://IP:3636/kds    Garçom: http://IP:3636/m    Painel de chamadas: http://IP:3636/painel",
    "Firebird 5: serviço $FbServico, porta $porta, banco 2kstore ($Dados\2KSTORE.FDB)",
    "Senha SYSDBA: $credSys (só administradores)",
    "Backup diário: $bkPasta",
    '',
    'Para instalar um CAIXA: rode o 2kStore-Setup.exe no caixa, escolha "Estação de caixa" e informe o IP acima e o token.',
    'Na primeira máquina, abra a Retaguarda > Configurações > Serviço 2K > "Esta é a primeira máquina: enviar meus dados ao servidor".'
  )
  Set-Content -Path (Join-Path $Pasta 'INSTALACAO.txt') -Value $resumo -Encoding UTF8
}
else {
  # ---------------- estação de caixa ----------------
  Passo 'Pontes do ACBr (nota fiscal e balança) e do TEF neste caixa'
  TarefaNode '2kStore - Ponte ACBr' (Join-Path $Pasta 'ponte-acbr') 'ponte.js' @() -AoEntrar
  TarefaNode '2kStore - Ponte TEF' (Join-Path $Pasta 'ponte-tef') 'ponte-tef.js' @() -AoEntrar
  Ok 'ligam quando o usuário entra no Windows (portas 3535 e 3737, só neste computador)'
  Passo 'Atalhos na área de trabalho'
  $q = ''
  if ($ServidorIP) {
    $u = "http://$($ServidorIP.Trim()):3636"
    try { $r = Invoke-RestMethod -Uri "$u/" -UseBasicParsing -TimeoutSec 4; Ok "servidor $u respondeu (2K Service $($r.versao))" } catch { Atencao "Não alcancei $u agora (servidor desligado ou firewall). Os atalhos ficam prontos assim mesmo." }
    $q = '?svc=' + [uri]::EscapeDataString($u) + '&svctoken=' + [uri]::EscapeDataString($Token.Trim()) + '&svcrotulo=' + [uri]::EscapeDataString($env:COMPUTERNAME)
  }
  $base = 'file:///' + ($Pasta -replace '\\', '/')
  AtalhoNavegador '2kStore Retaguarda' "$base/index.html$q" (Join-Path $Pasta 'assets\icones\2kstore.ico')
  AtalhoNavegador '2KPDV' "$base/index.html$q#pdv" (Join-Path $Pasta 'assets\icones\2kpdv.ico')
  Ok 'Retaguarda e 2KPDV'
  Set-Content -Path (Join-Path $Pasta 'INSTALACAO.txt') -Value @("2kStore instalada como ESTAÇÃO em $(Get-Date -Format 'dd/MM/yyyy HH:mm')", "Servidor: $ServidorIP", 'Abra o 2KPDV, vá em Configurações > Serviço 2K e use "Baixar os dados do servidor" uma vez.') -Encoding UTF8
}

Passo 'Pronto!'
Write-Host "Resumo em $(Join-Path $Pasta 'INSTALACAO.txt')" -ForegroundColor Green
try { Stop-Transcript | Out-Null } catch {}
Start-Sleep -Seconds 4
