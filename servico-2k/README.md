# 2K Service

Serviço local da 2kStore. Substitui o "KStore Service" (Java). Node.js 16+, **sem dependências** (nada para instalar além do Node).

Faz três trabalhos:

1. **Rede de caixas** – 20 ou mais 2KPDV usando a mesma base, sem parar de vender se a rede cair.
2. **Pedidos online** – iFood, 99Food (padrão Open Delivery) e Mais Delivery chegam todos no mesmo formato.
3. **Suporte remoto** – RustDesk com servidor da K'INFOR, senha fixa e ID mostrados no botão *Suporte remoto*.

## Como ligar

| Situação | Arquivo |
|---|---|
| Servidor da rede de caixas | `iniciar-servidor.bat` (aceita os outros caixas; rode `liberar-firewall.bat` uma vez) |
| Caixa isolado, só pedidos online/suporte | `iniciar-servico.bat` |
| Ligar sozinho com o Windows | `instalar-inicializacao.bat` (como Administrador) |
| Cópia de segurança | `backup-dados.bat` (agende todo dia) |

Na primeira vez o serviço cria `dados/token.txt`. **Todo acesso exige esse token** (inclusive para ver a senha do RustDesk). Em cada caixa: *Configurações → Serviço 2K*, informe `http://IP-DO-SERVIDOR:3636` e o token.

## Rede de caixas (20+ estações)

Cada caixa grava primeiro no próprio aparelho e manda as mudanças ao servidor em segundo plano.

* **Sem rede?** Continua vendendo. As mudanças ficam numa fila e seguem quando a rede volta. O indicador no canto mostra "sem conexão · N a enviar".
* **Sem duplicar:** cada mudança tem um código único; reenviar (resposta perdida, queda no meio) não duplica.
* **Sem perder:** o servidor só responde "ok" depois de gravar no diário com `fsync`. Se faltar energia, ao ligar o estado é refeito do diário.
* **Numeração:** o servidor reserva faixas de números por caixa (200 por vez, renovadas antes de acabar). Dois caixas nunca repetem número, mesmo sem rede. Se as faixas acabarem com a rede fora, o caixa usa uma faixa própria (números grandes, só dele) e o indicador avisa.
* **Estoque:** o saldo não é sobrescrito; é **somado a partir dos movimentos**. Dois caixas vendendo o mesmo item baixam os dois.
* **Mesmo registro editado em dois lugares:** vale o mais recente (`atualizadoEm`).
* **Caixa novo:** *Baixar os dados do servidor*. **Primeira máquina:** *Enviar meus dados ao servidor* (uma vez só).
* O servidor aguenta até 400 conexões simultâneas; os caixas variam o intervalo de consulta para não baterem juntos.

Teste de carga incluso: `node mock/teste-estacoes.js http://127.0.0.1:3636 TOKEN 25 150` (25 caixas, 150 vendas cada, com quedas de rede e respostas perdidas de propósito). Resultado de referência: 3.750 vendas, 3.750 números únicos, estoque exato, nenhuma perda mesmo reiniciando o serviço.

### O que NÃO está pronto (leia)

* **A fonte da verdade ainda é o diário em arquivo.** Desde a 1.2.0 cada mudança é espelhada no Firebird (`lib/firebird.js`, tabelas `DIARIO` e `REGISTROS`), que o instalador cria e configura. O protocolo com os caixas não muda quando o Firebird virar a base principal.
* Não replicam: imagens de produto (ficam no navegador de cada máquina) e operações em massa que usam `substituir`.
* Numeração fiscal (NFC-e) continua por série/caixa; use uma série por caixa.
* A rede é HTTP simples. Use em rede interna isolada ou VPN; o token protege o acesso, mas não criptografa.
* Servidor único: se ele parar, os caixas vendem e enfileiram, mas pedidos online e atualizações entre caixas esperam.

## Pedidos online

`conectores/ifood.js` (API do iFood), `conectores/opendelivery.js` (99Food, Keeta e quem adotar o padrão Abrasel), `conectores/maisdelivery.js` (genérico), `conectores/2kclick.js` (cardápio digital da K'INFOR, nos dois sentidos).

### 2Kclick
* Pedidos por cursor (`/api/v1/eventos?desde=`): o cursor fica em `dados/2kclick.json` e só avança depois de o pedido estar gravado. Serviço desligado não perde pedido.
* Confirma cada pedido no 2Kclick com o id daqui (idempotente). Status vão e voltam; o caminho no 2Kclick é seguido passo a passo (novo → preparo → saiu/pronto → entregue).
* Preço e disponibilidade dos produtos da base central vão para o item com o mesmo código (`PATCH /api/v1/cardapio/itens` em lote, só o que mudou).
* Rotas: `GET /conectores/2kclick/vinculos`, `POST /conectores/2kclick/vincular {itens:[{itemId, codigo}]}`, `POST /conectores/2kclick/sincronizar`.
* Testado de ponta a ponta contra o 2Kclick real (`testes/t_2kclick.js`).

* O serviço busca eventos, confirma o recebimento, abre o pedido, traduz para o formato único (`lib/pedidos.js`) e avisa os caixas na hora. Aceitar, preparar, pronto, saiu para entrega e cancelar voltam para a plataforma.
* Senhas e segredos das plataformas ficam **só** em `dados/servico.json`; a tela mostra `••••`.
* **Não testado contra as plataformas reais**, só contra simuladores (`mock/mock-plataformas.js`). Precisa: iFood → conta no portal do desenvolvedor e app homologado; 99Food → cadastro de integrador e o endereço da API deles (campo *Endereço da API*); Mais Delivery → documentação ou como o KStore Service conversa com eles hoje.
* Com a integração ligada, desligue o aceite automático no portal da plataforma.

## Suporte remoto (RustDesk)

O botão *Suporte remoto* (rodapé, 2KPDV F12 → código 91) aplica o servidor da K'INFOR (texto de configuração colado em *Serviço 2K*), garante a senha fixa e mostra ID e senha com **Copiar** e **Enviar pelo WhatsApp**. Se o serviço estiver fora, a tela permite digitar o ID/senha vistos no RustDesk.

* Defina o servidor próprio com `hbbs/hbbr` na VPS e cole o texto de configuração (RustDesk → Configurações → Rede).
* Use **uma senha diferente por cliente**. Definir a senha pelo programa exige o serviço rodando como Administrador.

## Barramento entre módulos (mesa, comanda, delivery, KDS)

`POST /publicar {topico, dados, de}` e `GET /mensagens?apos=N&topico=…`, além do fluxo em tempo real `GET /eventos`. Os próximos módulos (mesa/comanda, delivery, KDS, totem) conversam por aqui.

## Produção por setor e KDS

Todo item de mesa/comanda/delivery que entra na base central é separado pelos setores do produto: imprime na impressora do setor (rede `IP:9100`, compartilhada do Windows ou COM) e aparece no KDS em `http://IP-DO-SERVIDOR:3636/kds` (a primeira vez pede o token; `?setor=ID` fixa o setor da tela). Tickets ficam em `dados/producao.json` (36 horas). API: `GET /producao/tickets?setor=`, `GET /producao/setores`, `POST /producao/acao {id, acao:preparar|pronto|entregar|voltar|reimprimir|ciente}`, `POST /producao/testar {setor}`. Pedidos das plataformas entram na produção quando aceitos (vínculo pelo código externo ou nome do produto) e o KDS devolve "preparar" e "pronto" à plataforma. Celular do garçom: `GET /m/api/prontos` e `POST /m/api/servido {id}`.

## API (resumo)

`GET /` (sem token) · `GET /status` · `GET /pedidos` · `POST /pedidos/<id>/acao` · `GET|POST /config` · `POST /conectores/<canal>/testar` · `POST /webhook/<canal>` · `POST /sync/enviar` · `GET /sync/baixar` · `POST|GET /sync/snapshot` · `POST /sequencia` · `POST /estacoes/ping` · `GET /estacoes` · `GET /suporte` · `POST /suporte/preparar|abrir` · `GET /eventos`.
