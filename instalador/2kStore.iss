; Instalador da 2kStore — K'INFOR SISTEMA PDV. Autor: Gleison Forte.
; Gere o 2kStore-Setup.exe no Windows com o Inno Setup 6 (gratuito): dois cliques em gerar-instalador.bat.
; O Setup copia os arquivos para C:\KINFOR\2kStore e roda scripts\instalar.ps1, que instala e configura
; Node.js, Firebird 5 (instância própria "2kStore"), banco, 2K Service, backup, firewall e atalhos.

#define Versao "0.22.0"

[Setup]
AppId={{D5F7D30A-4085-4027-BA01-2AECF30E4400}
AppName=2kStore
AppVersion={#Versao}
AppVerName=2kStore {#Versao}
AppPublisher=K'INFOR SISTEMA PDV
AppPublisherURL=https://kinfor.com.br
AppCopyright=Gleison Forte - K'INFOR SISTEMA PDV
DefaultDirName=C:\KINFOR\2kStore
DisableProgramGroupPage=yes
UsePreviousAppDir=yes
PrivilegesRequired=admin
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
OutputDir=saida
OutputBaseFilename=2kStore-Setup-{#Versao}
SetupIconFile=..\assets\icones\2kstore.ico
UninstallDisplayIcon={app}\assets\icones\2kstore.ico
WizardStyle=modern
Compression=lzma2/max
SolidCompression=yes
CloseApplications=yes

[Languages]
Name: "pt"; MessagesFile: "compiler:Languages\BrazilianPortuguese.isl"

[Types]
Name: "servidor"; Description: "Servidor (banco Firebird, 2K Service, retaguarda e caixa)"
Name: "estacao"; Description: "Estação de caixa (liga no servidor da loja)"

[Components]
Name: "sistema"; Description: "2kStore (retaguarda, 2KPDV, serviço e pontes)"; Types: servidor estacao; Flags: fixed

[Files]
Source: "..\*"; DestDir: "{app}"; Excludes: "\.git\*,\testes\*,\cloud\*,\instalador\saida\*,\instalador\baixados\*,\manuais\videos\*,\servico-2k\dados\*,\servico-2k\node_modules\*,*.prn,*.log"; Flags: recursesubdirs createallsubdirs ignoreversion

[Run]
Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -File ""{app}\instalador\scripts\instalar.ps1"" -Modo {code:ModoEscolhido} -Pasta ""{app}"" -ServidorIP ""{code:IpServidor}"" -Token ""{code:TokenServidor}"""; StatusMsg: "Instalando e configurando (Node.js, Firebird, banco e serviço)... acompanhe a janela azul."; Flags: waituntilterminated
Filename: "{app}\INSTALACAO.txt"; Description: "Ver o resumo da instalação"; Flags: postinstall shellexec skipifsilent skipifdoesntexist

[UninstallRun]
Filename: "powershell.exe"; Parameters: "-NoProfile -ExecutionPolicy Bypass -File ""{app}\instalador\scripts\desinstalar.ps1"" -Pasta ""{app}"""; RunOnceId: "Desinstalar2kStore"; Flags: runhidden waituntilterminated

[Code]
var PaginaServidor: TInputQueryWizardPage;

procedure InitializeWizard;
begin
  PaginaServidor := CreateInputQueryPage(wpSelectComponents, 'Servidor da loja',
    'Informe o servidor onde a 2kStore já foi instalada',
    'No servidor, abra o arquivo C:\KINFOR\2kStore\INSTALACAO.txt: ele mostra o IP e onde está o token. Pode deixar em branco e configurar depois no 2KPDV.');
  PaginaServidor.Add('IP do servidor (ex.: 192.168.0.10):', False);
  PaginaServidor.Add('Token do 2K Service:', False);
end;

function ShouldSkipPage(PageID: Integer): Boolean;
begin
  Result := (PageID = PaginaServidor.ID) and (WizardSetupType(False) <> 'estacao');
end;

function ModoEscolhido(Param: String): String;
begin
  if WizardSetupType(False) = 'estacao' then Result := 'Estacao' else Result := 'Servidor';
end;

function IpServidor(Param: String): String;
begin
  Result := Trim(PaginaServidor.Values[0]);
end;

function TokenServidor(Param: String): String;
begin
  Result := Trim(PaginaServidor.Values[1]);
end;
