# Assina o AFD ou o AEJ do ponto (Portaria 671/2021): assinatura CAdES-BES em arquivo .p7s destacado,
# com SHA-256, data da assinatura e o atributo signing-certificate-v2 (identifica o certificado usado).
# Usa o certificado ICP-Brasil do DESENVOLVEDOR (K'INFOR). Rode no computador da K'INFOR, nunca no do cliente.
# Uso:  assinar-ponto.bat ARQUIVO.txt            (escolhe o certificado instalado no Windows, A1 ou A3)
#       powershell -File assinar-ponto.ps1 -Arquivo ARQUIVO.txt -Pfx certificado.pfx
param(
  [Parameter(Mandatory = $true)][string]$Arquivo,
  [string]$Pfx = ''
)
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Security
try {
  if (-not (Test-Path -LiteralPath $Arquivo)) { throw "Arquivo nao encontrado: $Arquivo" }
  $caminho = (Resolve-Path -LiteralPath $Arquivo).Path
  $conteudo = [System.IO.File]::ReadAllBytes($caminho)

  if ($Pfx) {
    $senha = Read-Host -AsSecureString "Senha do certificado $Pfx"
    $cert = New-Object System.Security.Cryptography.X509Certificates.X509Certificate2((Resolve-Path -LiteralPath $Pfx).Path, $senha)
  } else {
    $lista = @(Get-ChildItem Cert:\CurrentUser\My | Where-Object { $_.HasPrivateKey -and $_.NotAfter -gt (Get-Date) } | Sort-Object NotAfter)
    if ($lista.Count -eq 0) { throw 'Nenhum certificado valido com chave privada no Windows. Instale o certificado A1 (ou conecte o A3) ou use -Pfx.' }
    Write-Host 'Certificados disponiveis:'
    for ($i = 0; $i -lt $lista.Count; $i++) { Write-Host ("  [{0}] {1}  (vence em {2:dd/MM/yyyy})" -f ($i + 1), $lista[$i].GetNameInfo('SimpleName', $false), $lista[$i].NotAfter) }
    $n = if ($lista.Count -eq 1) { 1 } else { [int](Read-Host 'Numero do certificado') }
    if ($n -lt 1 -or $n -gt $lista.Count) { throw 'Numero invalido.' }
    $cert = $lista[$n - 1]
  }
  if ($cert.NotAfter -lt (Get-Date)) { throw "O certificado venceu em $($cert.NotAfter.ToString('dd/MM/yyyy'))." }

  $info = New-Object System.Security.Cryptography.Pkcs.ContentInfo(, $conteudo)
  $cms = New-Object System.Security.Cryptography.Pkcs.SignedCms($info, $true)   # $true = destacada (o .p7s nao leva o arquivo)
  $assinante = New-Object System.Security.Cryptography.Pkcs.CmsSigner($cert)
  $assinante.DigestAlgorithm = New-Object System.Security.Cryptography.Oid('2.16.840.1.101.3.4.2.1')   # SHA-256
  $assinante.IncludeOption = [System.Security.Cryptography.X509Certificates.X509IncludeOption]::WholeChain
  [void]$assinante.SignedAttributes.Add((New-Object System.Security.Cryptography.Pkcs.Pkcs9SigningTime))
  # signing-certificate-v2 (RFC 5035): SEQUENCE { SEQUENCE { SEQUENCE { OCTET STRING sha256(certificado) } } }
  $sha = [System.Security.Cryptography.SHA256]::Create().ComputeHash($cert.RawData)
  $der = [byte[]](@(0x30, 0x26, 0x30, 0x24, 0x30, 0x22, 0x04, 0x20) + $sha)
  [void]$assinante.SignedAttributes.Add((New-Object System.Security.Cryptography.AsnEncodedData('1.2.840.113549.1.9.16.2.47', $der)))
  $cms.ComputeSignature($assinante, $false)   # $false: o Windows pode pedir o PIN do A3

  $saida = [System.IO.Path]::ChangeExtension($caminho, '.p7s')
  [System.IO.File]::WriteAllBytes($saida, $cms.Encode())

  # Confere a assinatura que acabou de gerar.
  $teste = New-Object System.Security.Cryptography.Pkcs.SignedCms($info, $true)
  $teste.Decode([System.IO.File]::ReadAllBytes($saida))
  $teste.CheckSignature($true)
  Write-Host ''
  Write-Host "Assinado com: $($cert.GetNameInfo('SimpleName', $false))"
  Write-Host "Arquivo da assinatura: $saida"
  Write-Host 'Entregue os DOIS arquivos juntos (o .txt e o .p7s), sem alterar o .txt.'
  exit 0
} catch {
  Write-Host ''
  Write-Host ("ERRO: " + $_.Exception.Message) -ForegroundColor Red
  exit 1
}
