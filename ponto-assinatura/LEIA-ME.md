# Assinatura do AFD e do AEJ (ponto)

A Portaria 671/2021 exige que o AFD e o AEJ sejam assinados com certificado digital ICP-Brasil, no padrão **CAdES**, em um arquivo **.p7s destacado** (separado do .txt). Quem assina é o **desenvolvedor** do programa: a K'INFOR.

## Como assinar
1. Na 2kStore do cliente: Pessoas › Ponto › Arquivos fiscais do ponto › **Gerar AFD** ou **Gerar AEJ**.
2. O arquivo .txt vem para a K'INFOR (suporte remoto, e-mail ou WhatsApp).
3. No computador da K'INFOR, com o certificado A1 instalado (ou o A3 conectado), **arraste o .txt para cima do `assinar-ponto.bat`**. Escolha o certificado; o `.p7s` é criado ao lado do `.txt`.
4. Entregue os dois arquivos juntos ao cliente, sem mudar uma vírgula do `.txt`: qualquer mudança invalida a assinatura.

Com o certificado em arquivo: `powershell -File assinar-ponto.ps1 -Arquivo AFD...txt -Pfx certificado.pfx` (a senha é pedida na tela).

## Por que não assinar no cliente
O certificado do desenvolvedor não pode ficar no computador do cliente: quem tiver acesso a ele assina em nome da K'INFOR. O caminho definitivo é a assinatura pelo servidor da K'INFOR (VPS); até lá, a assinatura é feita no computador da K'INFOR.

## O que a assinatura leva
SHA-256, data e hora da assinatura e o atributo *signing-certificate-v2* (CAdES-BES), com a cadeia do certificado. O script confere a assinatura logo depois de gerar.

## Limite honesto
O script usa o .NET do próprio Windows (PowerShell 5.1) e **não foi executado num Windows real** (o ambiente de desenvolvimento não tem Windows). Na primeira vez, assine um arquivo de teste e confira o .p7s num validador de assinatura ICP-Brasil (por exemplo, o Verificador de Conformidade do ITI) antes de entregar a um cliente.
