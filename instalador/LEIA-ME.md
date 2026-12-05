# Instalador da 2kStore

Um único **2kStore-Setup.exe** para o servidor e para os caixas. Ele copia o sistema para `C:\KINFOR\2kStore` e configura tudo sozinho.

## 1. Gerar o Setup.exe (no seu computador, uma vez por versão)
1. Instale o **Inno Setup 6** (gratuito): https://jrsoftware.org/isdl.php
2. (Recomendado) Com internet, rode `powershell -ExecutionPolicy Bypass -File instalador\scripts\baixar-terceiros.ps1`. Ele baixa para `instalador\terceiros` o Node.js LTS, o Firebird 5 e o driver `node-firebird`. Assim o Setup instala **sem internet** no cliente.
3. Dois cliques em `instalador\gerar-instalador.bat`. O arquivo sai em `instalador\saida\2kStore-Setup-<versão>.exe`.

## 2. No servidor da loja
Rode o Setup como Administrador e escolha **Servidor**. Uma janela azul mostra cada passo:

| Passo | O que acontece |
|---|---|
| Verificação | Windows 10/11 de 64 bits e usuário Administrador |
| Node.js | Instala o LTS se não houver (roda o 2K Service e as pontes) |
| Firebird 5 | Instância **própria** em `C:\KINFOR\Firebird5`, serviço `FirebirdServer2kStore`. **Não mexe no Firebird do sistema antigo**: se a porta 3050 estiver ocupada, usa 3051 (ou a próxima livre) |
| Configuração | SuperServer, autenticação Srp, criptografia de rede ligada, cache para máquina de 4 GB |
| Banco | `C:\KINFOR\2kStore\dados\2KSTORE.FDB` (alias `2kstore`), UTF-8, página de 16 KB, usuário da aplicação `K2STORE` |
| Senhas | Geradas na hora. SYSDBA em `dados\firebird-sysdba.txt` e a da aplicação em `servico-2k\dados\firebird.json`, ambos **só para administradores** |
| 2K Service | Liga com o Windows (tarefa agendada como SYSTEM, reinicia sozinho se cair). Grava cada mudança no Firebird (espelho) |
| Firewall | Portas 3636 e a do Firebird abertas **só para a rede local** (perfis Privado/Domínio) |
| Backup | Todo dia às 23:30, com o `gbak`, em `C:\KINFOR\2kStore\backup`. Guarda 15 dias |
| Atalhos | 2kStore Retaguarda, 2KPDV e KDS Cozinha na área de trabalho |
| Resumo | `C:\KINFOR\2kStore\INSTALACAO.txt`: IP, portas, onde está o token, como ligar os caixas |

Depois, na Retaguarda: **Configurações › Serviço 2K › "Esta é a primeira máquina: enviar meus dados ao servidor"** (só uma vez).

## 3. Em cada caixa
Rode o mesmo Setup e escolha **Estação de caixa**. Informe o **IP do servidor** e o **token** (estão no `INSTALACAO.txt` do servidor).
- Os atalhos já abrem ligados ao servidor. No 2KPDV: Configurações › Serviço 2K › **Baixar os dados do servidor** (uma vez).
- A ponte do ACBr (nota fiscal e balança) e a ponte TEF ligam sozinhas quando o usuário entra no Windows.

## Reinstalar / atualizar
Rode o Setup novo por cima. Banco, senhas, token e dados são **mantidos**; só os programas são trocados.

## Desinstalar
Painel de Controle › 2kStore. Remove tarefas, firewall e o serviço do Firebird da 2kStore. **Não apaga** o banco, os backups e a pasta `servico-2k\dados`.

## Se algo der errado
- Registro completo da instalação: `C:\KINFOR\2kStore\instalador\instalacao.log`
- 2K Service: `servico-2k\tarefa.log` e `servico-2k\dados\servico.log`
- Firebird: `C:\KINFOR\Firebird5\firebird.log`
- Firebird sem driver (sem internet na instalação): o 2K Service funciona normalmente com o diário em arquivo. Depois, com internet, rode `npm install node-firebird` na pasta `servico-2k` e reinicie a tarefa "2K Service".

## Limites desta versão
- O Setup e os scripts foram escritos e revisados, mas **ainda não foram executados num Windows real**. Faça a primeira instalação num computador de teste antes de ir ao cliente.
- No Firebird ficam o **diário** de todas as mudanças e o **retrato atual** de cada registro (JSON). As tabelas próprias (PRODUTOS, VENDAS...) e a importação do banco do sistema antigo são as próximas etapas.
- A base em arquivo (diário) continua sendo a fonte da verdade. O Firebird é uma cópia sempre atualizada, que se completa sozinha se ficar fora do ar.
