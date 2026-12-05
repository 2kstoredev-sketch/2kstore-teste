# Chamado ao desinstalar a 2kStore: tira tarefas, firewall e o serviço do Firebird da 2kStore.
# NÃO apaga dados: o banco (dados\2KSTORE.FDB), os backups e o servico-2k\dados ficam na pasta para reinstalar ou levar a outro PC.
param([string]$Pasta = 'C:\KINFOR\2kStore')
$ErrorActionPreference = 'SilentlyContinue'
foreach ($t in @('2K Service', '2kStore - Backup do banco', '2kStore - Ponte ACBr', '2kStore - Ponte TEF')) { Stop-ScheduledTask -TaskName $t; Unregister-ScheduledTask -TaskName $t -Confirm:$false }
Get-CimInstance Win32_Process -Filter "Name='node.exe'" | Where-Object { $_.CommandLine -match 'servico\.js|ponte\.js|ponte-tef\.js' } | ForEach-Object { Stop-Process -Id $_.ProcessId -Force }
foreach ($r in @('2kStore - 2K Service', '2kStore - Firebird')) { Get-NetFirewallRule -DisplayName $r | Remove-NetFirewallRule }
$inst = 'C:\KINFOR\Firebird5\instsvc.exe'
if (Test-Path $inst) { & $inst stop -n 2kStore | Out-Null; & $inst remove -n 2kStore | Out-Null }
foreach ($a in @('2kStore Retaguarda', '2KPDV', 'KDS Cozinha')) { Remove-Item (Join-Path ([Environment]::GetFolderPath('CommonDesktopDirectory')) "$a.lnk") -Force }
