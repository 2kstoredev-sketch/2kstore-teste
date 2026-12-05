# Backup do banco da 2kStore com o gbak (tarefa diária criada pelo instalador). Guarda 15 dias em <pasta>\backup.
param([string]$Pasta = 'C:\KINFOR\2kStore', [int]$Dias = 15)
$ErrorActionPreference = 'Continue'
$cfg = Get-Content (Join-Path $Pasta 'servico-2k\dados\firebird.json') -Raw | ConvertFrom-Json
$sys = (Get-Content (Join-Path $Pasta 'dados\firebird-sysdba.txt') | Select-String '^SYSDBA=').Line.Split('=', 2)[1]
$dest = Join-Path $Pasta 'backup'; New-Item -ItemType Directory -Force -Path $dest | Out-Null
$arq = Join-Path $dest ("2kstore-" + (Get-Date -Format 'yyyyMMdd-HHmm') + '.fbk')
$log = Join-Path $dest 'backup.log'
& (Join-Path $cfg.pasta 'gbak.exe') -b -g -user SYSDBA -password $sys "localhost/$($cfg.porta):$($cfg.banco)" $arq 2>&1 | Out-File -Append $log
if (Test-Path $arq) { Add-Content $log "$(Get-Date -Format s) OK $arq ($([math]::Round((Get-Item $arq).Length / 1MB, 1)) MB)" } else { Add-Content $log "$(Get-Date -Format s) FALHOU"; exit 1 }
Get-ChildItem $dest -Filter '2kstore-*.fbk' | Where-Object { $_.LastWriteTime -lt (Get-Date).AddDays(-$Dias) } | Remove-Item -Force
