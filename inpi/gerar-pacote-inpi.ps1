# Gera o pacote do código-fonte da 2kStore para o registro no INPI e o resumo (hash) que vai no formulário e-Software.
# O INPI não recebe o código: recebe só o resumo. Guarde o .zip gerado, sem alterar, em mais de um lugar (pendrive, nuvem):
# se um dia precisar provar a autoria, é esse arquivo que confere com o resumo do certificado.
$ErrorActionPreference = 'Stop'
$raiz = Split-Path -Parent $PSScriptRoot
$nucleo = Get-Content -Raw -Encoding UTF8 (Join-Path $raiz 'js\nucleo.js')
$versao = if ($nucleo -match "const versao = '([^']+)'") { $Matches[1] } else { 'sem-versao' }
$saida = Join-Path $PSScriptRoot "2kStore-$versao-codigo-fonte.zip"
if (Test-Path $saida) { throw "Já existe $saida. Apague ou mova antes de gerar de novo (o resumo muda a cada geração)." }

# Só o que é programa: fica de fora o histórico do Git, instaladores de terceiros, vídeos e os pacotes já gerados.
$fora = @('\.git\', '\instalador\terceiros\', '\manuais\videos\', '\inpi\2kStore-')
$arquivos = Get-ChildItem -Path $raiz -Recurse -File | Where-Object { $c = $_.FullName; -not ($fora | Where-Object { $c.Contains($_) }) }
$temp = Join-Path $env:TEMP ("2kstore-inpi-" + [guid]::NewGuid())
foreach ($a in $arquivos) {
  $rel = $a.FullName.Substring($raiz.Length).TrimStart('\')
  $dest = Join-Path $temp $rel
  New-Item -ItemType Directory -Force -Path (Split-Path -Parent $dest) | Out-Null
  Copy-Item -LiteralPath $a.FullName -Destination $dest
}
Compress-Archive -Path (Join-Path $temp '*') -DestinationPath $saida -CompressionLevel Optimal
Remove-Item -Recurse -Force $temp

$sha512 = (Get-FileHash -Algorithm SHA512 -LiteralPath $saida).Hash
$sha256 = (Get-FileHash -Algorithm SHA256 -LiteralPath $saida).Hash
$resumo = @"
2kStore $versao - pacote do código-fonte para o registro de programa de computador no INPI
Arquivo: $(Split-Path -Leaf $saida)
Tamanho: $((Get-Item $saida).Length) bytes
Gerado em: $(Get-Date -Format 'dd/MM/yyyy HH:mm')
Arquivos no pacote: $($arquivos.Count)

SHA-512: $sha512
SHA-256: $sha256

No e-Software, informe o algoritmo e o resumo correspondente (use o mesmo algoritmo que o formulário oferecer).
Guarde o .zip sem alterar nenhum byte: qualquer mudança gera outro resumo.
"@
$arqResumo = [IO.Path]::ChangeExtension($saida, '.hash.txt')
Set-Content -LiteralPath $arqResumo -Value $resumo -Encoding UTF8
Write-Host $resumo
Write-Host "Resumo salvo em $arqResumo"
