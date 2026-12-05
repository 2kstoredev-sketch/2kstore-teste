# 2kStore Retaguarda — versão 0.5.0

Novidades da 0.5.0
- **Configurações** virou menu: Servidor, Ponto de venda (PDV, Mesa, P.O.S, Taras, Observações, Atalhos, Ocorrências), Periféricos (Impressoras, Etiquetas, Balança), Permissões por cargo, Exportar balança (Toledo MGV5/MGV6), Cartazes, Promoção programada, Processos, Mensagens, Veículos e Loja. Aparência e sistema continua em Configurações › Aparência e sistema.
- **Vendas**: menu completo com pesquisa de venda, resumo de caixa, sangrias, formas de pagamento (8 já cadastradas), exportação de XML, P.O.S, Entrega (zonas e taxas) e 9 relatórios.
- **Financeiro**: contas a pagar e a receber (consulta), tipos de conta a pagar, conta corrente, plano de pagamento e espécies.
- **Estoque** e **Notas fiscais**: menus com operações de NFe e séries funcionando; entrada, ajuste, transferência e emissão avisam que dependem dos próximos módulos.
- **Pessoas**: funcionários (abas Geral, Pessoal e Outros), fornecedores, filiais, escalas, cargos, aniversariantes (já usa os funcionários cadastrados) e avaliações.
- Relatórios geram PDF (impressão) e Excel (CSV) quando houver dados. As permissões ficam guardadas, mas ainda não bloqueiam telas.


Novidades da 0.4.0
- O "k" do nome 2kStore agora é o K em mosaico colorido da logomarca, em todas as telas.
- Dois usuários já vêm definidos: **0** (master, administrador fixo, entra com a senha do dia, mesma regra do KPix: DDMM + parte secreta; pode ter também senha própria) e **1** (gerente, sem senha até o usuário 0 definir em Configurações > Usuários). O "primeiro acesso" foi retirado.
- Abertura e login com mais movimento (K se montando, robô chegando, losangos coloridos subindo, barra com brilho). Dá para desligar na própria tela de login ou em Configurações > Aparência (opção "Animação de abertura"). Também fica desligada se o Windows pedir menos movimento ou se as animações gerais estiverem desligadas.


Autor: Gleison Forte · K’INFOR SISTEMA PDV.

## Como abrir
Dê dois cliques em `index.html` (Chrome ou Edge). Não precisa instalar nada nem estar na internet.
No primeiro acesso o sistema pede para criar o administrador (não existe senha padrão).

## Estrutura
- `index.html`: casca da página.
- `css/tema.css`: layouts (mosaico colorido, mosaico azul lilás, mosaico delivery, grafite, escuro roxo, claro), animações e mascote.
- `css/telas.css`: acesso, listas, janela do produto, etiquetas.
- `js/nucleo.js`: utilitários, registro de erros, armazenamento, validações (GTIN, chave de NF-e).
- `js/modulos.js` (menus, configurações, permissões, consultas e cadastros dos módulos novos), `js/icones.js`, `js/cadastros.js` (cadastros auxiliares), `js/produtos.js` (menu, lista, listagem), `js/produto-janela.js` (janela do produto), `js/impressao.js` (etiquetas, cartaz, relatório), `js/acesso.js` (abertura, login, usuários), `js/app.js` (Início, rotas, Configurações).
- `assets/mascote.png`.

## Telas
Abertura com carregamento, login (código, usuário, senha), Início, Produtos (15 opções), lista de produtos, janela do produto com 9 abas (Geral, Informações/Fiscal, Fornecedores, Galeria, Observações, Custos, Componentes, Delivery e cardápio, Histórico), cadastros auxiliares, listagem de produtos (imprimir e CSV), etiquetas com código de barras EAN, cartaz de oferta, ajuste de estoque, usuários e registro de erros em Configurações.

## Regras de cálculo
- Markup = (venda − custo) ÷ custo. Margem = (venda − custo) ÷ venda. A janela mostra os dois.
- Valores em centavos, sem erro de arredondamento.
- CSV usa `;` e BOM para abrir direto no Excel.

## Limites desta versão
- Os dados ficam no navegador deste computador (localStorage e IndexedDB para fotos). Limpar os dados do navegador apaga tudo; faça exportações.
- A senha é conferida no próprio navegador (PBKDF2). Quando houver serviço local e nuvem, a conferência e o bloqueio por tentativas passam para o servidor.
- Consulta de NCM usa a BrasilAPI e só funciona com internet; sem ela o NCM é digitado.
- Leitura de código de barras por leitor/câmera e impressão real em etiquetadora ainda não foram testadas.

## Novidades da 0.3.0
- Relatórios padronizados (`js/relatorios.js`): logomarca K’INFOR com o mascote, telefone, site, versão do sistema, usuário e data em todos. Saída em impressão, PDF, Excel (.xlsx), CSV, e-mail, Gmail, WhatsApp e Telegram. PDF e Excel são gerados no próprio sistema, sem biblioteca.
- Catálogo em Relatórios: listagem, estoque abaixo do mínimo, pendências de cadastro, margem de lucro, movimentação e diagnóstico.
- Integrações (`js/integracoes.js`): destinos padrão, fila de envios, endereço do serviço futuro e assistente de IA preparado. Tokens e chaves nunca ficam nesta tela.
- Diagnóstico: erros com código, tela, usuário e últimas ações (copiar, copiar para a IA, enviar ao suporte); lista de onde os usuários mais erram; botão “Relatar problema” no rodapé.
- Produção (KFood): 16 telas funcionando (veja a seção 0.6.0).
- Rodapé com versão em todas as telas e no login.

## Limites dos envios
Sem o serviço, o sistema abre o WhatsApp/Telegram/e-mail com a mensagem pronta e baixa o arquivo para você anexar (navegador não anexa sozinho).


## Relatórios de gestão (0.5.1)

`js/relatorios-gestao.js` acrescenta ao catálogo 43 relatórios, agrupados na tela Relatórios, com filtro de período:
Painel do dia (painel e "recebido hoje"), Vendas (resumo diário × semana anterior, vendedor, ticket médio, forma de pagamento, produto, grupo, horário, margem e CMV, curvas ABC, cliente, cancelamentos/descontos/devoluções, promoções, funil), Caixa e recebimentos, Financeiro (fluxo, DRE, contas a pagar/receber, inadimplência), Estoque e compras (posição, giro, parados, sugestão, kardex, inventário, compras por fornecedor, perdas), Fiscal, Delivery, Restaurante e balança, Pessoas e auditoria.

Posição de estoque, abaixo do mínimo, sugestão (pelo mínimo), margem por prato, pesáveis, aniversariantes e turnover já funcionam com os cadastros. Os demais leem as tabelas abaixo e mostram "sem movimento" até o PDV e os lançamentos gravarem nelas (valores em centavos, chave `2kstore.<tabela>`). O contrato completo está no cabeçalho do arquivo: `vendas`, `caixas`, `contasPagar`, `contasReceber`, `movEstoque`, `inventarios`, `compras`, `documentosFiscais`, `ponto`, `leads`, `auditoria`.

## Módulos do KPix e do KFood (0.6.0)

Licença e liberação de chave do KPix **não** fazem parte da 2kStore: ficam só no painel de chaves.

- **Financeiro** (`js/financeiro.js`): contas a receber e a pagar com baixa parcial/total e estorno; lançamentos mensais (mês curto ajusta o dia); mensagem de pendentes para compartilhar; central de pendências; conciliação de cartões (liquidações).
- **Conciliação bancária**: importa extrato **OFX** ou **CSV** (UTF-8 ou Windows-1252, números no formato brasileiro). Não duplica ao reimportar. Sugere o título pelo valor, nome e data; concilia manualmente, concilia automático só o que é seguro, lança e concilia, ignora e desfaz. Não lê xlsx, pdf nem CNAB: exporte OFX ou CSV no banco.
- **Agenda** (`js/agenda.js`): atendimentos com conflito de horário, cancelar/reativar, quadro por período, mensagem de confirmação e classificações.
- **Estoque e NF-e** (`js/estoque.js`): movimentação com custo médio, ajuste, entrada por XML de NF-e (vincula itens, cria produtos, lança parcelas, não repete a nota).
- **Ponto** (`js/ponto.js`): batidas, falta, espelho mensal e prévia de pagamento (estimativa; confira com o contador).
- **Produção** (`js/producao.js`): estoque da cozinha, entrada de insumos, preparo e porcionamento com rendimento, fichas técnicas, produção por receita, saída de prontos, etiquetas com validade, alertas, venda por peso (açaí), operadores, equipe e ponto, backup e restauração com conferência de integridade.

Limites: o backup não inclui as fotos da galeria; transferência de estoque ainda é "em breve"; permissões por usuário ainda não são aplicadas.

## Emissão fiscal, regimes e reforma tributária (0.7.0)

- **NF-e (55) e NFC-e (65)** em Notas fiscais › Emissão (`js/fiscal.js`): emitir, consultar, cancelar, baixar XML e ver o retorno bruto. A função `emitirNota` e `emitirNfceDeVenda(venda)` já estão prontas para o PDV.
- **ACBr**: a 2kStore monta o arquivo INI e envia pela **ponte local** (`ponte-acbr/`, Node.js sem dependências) ao **ACBrMonitor**, que assina com o certificado e fala com a SEFAZ. Veja `ponte-acbr/README.md`. `mock-acbr.js` simula o ACBrMonitor para testar a tela sem certificado.
- **Regimes** (Configurações › Loja): MEI, Simples Nacional, Simples com excesso de sublimite, Lucro Presumido e Lucro Real. O regime decide CRT, CSOSN ou CST de ICMS e o PIS/COFINS sugerido; a tela avisa quando o produto usa o código errado para o regime.
- **Reforma tributária** (Configurações › Loja › Reforma tributária): IBS, CBS e Imposto Seletivo no grupo IBSCBS da nota. Alíquotas-teste de 2026 (CBS 0,9% e IBS 0,1%) já vêm prontas; de 2027 em diante informe as oficiais. O destaque é automático por regime e data (ou sempre/nunca).
- **Tributação padrão no produto** (`js/fiscal-padrao.js`): o produto novo já nasce com a tributação do regime e, ao digitar o NCM, a sugestão por NCM preenche ICMS, PIS, COFINS, reforma e CFOP. O que o usuário escolher à mão não é sobrescrito.
- **Ajustes em massa** (Produtos › Ajustes em massa): por categoria, setor ou pesquisa, com lista de conferência. Aplica tributação (padrão do regime pelo NCM ou manual) e reajusta preços (%, valor, markup, preço fixo; arredondar para ,90 ou ,99). Cada produto alterado ganha uma anotação no histórico.
- **APIs públicas gratuitas** (`js/apis.js`): CNPJ e CEP (BrasilAPI, com CNPJá e ViaCEP de reserva), código IBGE (IBGE Localidades), NCM, bancos e feriados, com cache e tempo limite.

Limites: só foi testado com o ACBrMonitor simulado. Os nomes dos campos do INI do ACBr para IBS/CBS ficam em `RTC` no início de `montarIni` e precisam ser conferidos em homologação com a sua versão do ACBrMonitor. As regras por NCM (substituição tributária, monofásico, cesta básica) são sugestões que variam por estado: confirme com o contador. CSOSN 101 e 201 ainda não são preenchidos. Contingência, inutilização pela tela, CC-e e DANFE ainda não têm tela.

## 0.8.0 · 2KPDV

Abre em `index.html#pdv` (ou `pdv.html`, ou o card **PDV** do Início). Tela cheia, teclado primeiro.

- **Atalhos:** F1 consultar preço · F2 pesquisar · F3 cancelar item · F4 CPF/CNPJ · F6 finalizar · F7 finalizar com NFC-e · F8 cancelar venda · F9 salvar · F10 entrega (próxima etapa) · F11 puxar venda salva · F12/Esc mais opções · D desconto no item · O observação no item · Ctrl+O observação na venda · R reimprimir. `3*código` define a quantidade.
- **Caixa:** abrir com fundo, sangria, suprimento, fechar com conferência da gaveta (grava em `caixas`/`caixaMov`).
- **Venda:** grava em `vendas` no mesmo modelo dos relatórios, baixa estoque (componentes se composto), pagamento misto com troco, venda a prazo vira conta a receber, NFC-e pela ponte ACBr (se falhar, fica pendente em F12 › Notas pendentes).
- **Aparência (opcional, por computador):** 10 temas de cor, 3 modelos de tela (Clássico, Compacto, Toque), letras grandes, logo do cliente (Configurações › Loja), robô mascote animado. **Animações e mascote podem ser desligados** para computador fraco. F12 › Aparência do PDV ou Configurações › Ponto de venda › Aparência do PDV.

Limites: impressão pelo diálogo do navegador (sem ESC/POS), sem TEF/balança serial, entrega/mesa ainda não, acréscimo no item ainda não, permissões do operador ainda não aplicadas.

## 0.8.1 · 2KPDV: funções do caixa e ícones

- **Lista de funcionalidades (F12 ou Esc)** com os códigos do KStore. Digite o código no campo da venda e tecle Enter (ex.: 11 consulta preço, 14 sangria, 15 reforço, 19 fechamento, 21 cancelar cupom, 24 resumo, 69 alterar venda, 72 emitir cupom, 73 troca/devolução). Funções de mesa, comanda, delivery e gaveta aparecem na lista como "previstas".
- **Caixa:** sangria e reforço por forma de pagamento; resumo de caixa em abas (Imprimir, Excel, PDF, Enviar); declaração de valores por forma no fechamento, com diferença.
- **Cupons:** cancelar (cancela também a NFC-e na SEFAZ se autorizada), alterar venda (a original é substituída ao finalizar), reimprimir, emitir NFC-e (por período, ou todos cartão/PIX), vendas salvas com PDF/Imprimir/Enviar.
- **Troca/devolução:** vale troca ou devolução em dinheiro, estoque volta, listagem de trocas.
- **Entrega:** cadastro do cliente e endereço (CEP preenche sozinho se houver internet), taxa soma no total. NFC-e de venda com taxa de entrega ainda não é emitida pelo PDV.
- **Configurações:** impressora (largura da bobina, margens, linhas entre cupons, ativar/confirmar), balança (porta serial pelo navegador, botão Ler da balança no peso), fiscal (série e último número da NFC-e, ponte ACBr), caixa.
- **Ícones** 2KStore, 2KPDV, KFood e KWeb em `assets/icones/` (PNG e .ico), no estilo robô + K em mosaico.

Limites: leitura da balança e impressão direta (ESC/POS, corte, buffer) não foram testadas com equipamento; acréscimo, pagamento e recebimento de contas pelo caixa ainda não existem; vale troca ainda não é aceito como forma de pagamento.

## 0.9.0 · 2K Service, rede de caixas, pedidos online e suporte remoto

* **2K Service** (`servico-2k/`, Node sem dependências) substitui o KStore Service em Java. Veja `servico-2k/README.md`.
* **Rede de caixas (20+ estações):** cada caixa grava local e sincroniza com o servidor; continua vendendo sem rede; sem duplicar, sem perder (diário com fsync), números por faixa, estoque somado por movimentos. Indicador de conexão no canto da tela.
* **Pedidos online:** iFood, 99Food (Open Delivery) e Mais Delivery em um painel único (*Vendas → Pedidos online*, 2KPDV F12 código 90), com aviso sonoro, aceitar/preparar/pronto/saiu/cancelar e impressão de comanda.
* **Suporte remoto (RustDesk):** botão no rodapé e no 2KPDV (código 91) mostra ID e senha fixa, copia e envia pelo WhatsApp.
* **Configurações → Serviço 2K e integrações:** conexão, rede de caixas, canais e RustDesk. Segredos só no serviço.
* Ajuste: cadastro padrão da reforma tributária com id fixo (evita duplicar entre caixas).
* Limites: base central ainda em arquivo (Firebird depois), plataformas testadas só com simuladores.


## 0.10.0 · Mesa, comanda, delivery e KStore Mobile

- **Mesa e comanda no 2KPDV** (botões PDV / MESA / COMANDA / DELIVERY no canto): grade com cartões coloridos por tempo, número da mesa, lançamento de itens, nome, atendente, observação, cancelar item, pré-fechamento ($), reimprimir conta, **pagamento parcial** e fechar a conta no caixa (os parciais já entram abatidos na venda).
- **Itens em registros próprios** (`contaItens`): vários caixas e celulares lançam na mesma conta sem sobrescrever uns aos outros, e a sincronização entre estações junta tudo.
- **KStore Mobile (garçom)**: página servida pelo 2K Service em `http://IP:3636/m` (QR code na tela MOBILE). Login por código + senha do funcionário (campo "Senha do KStore Mobile" no cadastro), mesas e comandas, código/busca/categorias, quantidade, observação por item, pedir a conta. O preço vem sempre do servidor.
- **Delivery**: painel EM PROCESSO / EM TRÂNSITO / RETIRADA, cores por tempo (45/30/15 min e retirada), olho com itens e pagamento, edição, avanço, agendados com data, cliente novo/busca, pedido com abas PRODUTOS / ENTREGA / OBSERVAÇÕES / PAGAMENTO, finalizar no caixa (vira venda com canal delivery). Pedidos do iFood, 99Food e Mais Delivery aparecem no mesmo painel.

Fica para as próximas versões: impressão por setor/cozinha e KDS, fracionado, transferência/junção de contas com justificativa, taxa de serviço, taxa por zona, entregador no celular, baixa dos pedidos de marketplace no caixa.


## 0.11.0 · Pendências do histórico do KStore

**Mesa, comanda e mobile**
- Transferir item para outra mesa/comanda e **juntar contas**, com justificativa obrigatória e impressão configuráveis por mesa e por comanda (botão CONFIG). Tudo fica em `contaTransf`.
- Trava de quantidade manual: só produto fracionado aceita digitar a quantidade (no celular a quantidade é sempre por + e −).
- Busca de mesa/comanda por **nome**, no caixa e no celular; ordenação numérica correta no celular.
- Categoria com a opção "Disponível no KStore Mobile": produto de categoria desligada não aparece nem pode ser lançado pelo celular.

**Delivery**
- Telefone e nome em negrito no cartão, **zonas de entrega** com taxa (acham a zona pelo bairro), responsável pela entrega (entregador ou motorista) e **pagamento parcial**.

**Caixa**
- Pagamento parcial no PDV (função 97), pesquisa de vendas com período, horário e só entregas (98), código de barras opcional no cupom, pergunta de impressão para conta e pedido.
- **Painel de chamadas**: senhas por dia (voltam ao 1 todo dia) no caixa (função 99) e TV em `http://IP:3636/painel`, com voz.
- Relatório de **pré-vendas** (mesa, comanda e delivery), resumido e completo.

**Fiscal (via ponte do ACBr)**
- Aviso de vencimento do certificado com 5 dias de antecedência (retaguarda e PDV) e leitura da validade direto do ACBr.
- Conferência do XML da NFC-e autorizada (chave, CNPJ e total).
- **Distribuição de NF-e** com manifestação (ciência, confirmação, desconhecimento, não realizada).
- **MDF-e**: veículos e reboques, emissão, encerramento e cancelamento.
- Os comandos de distribuição e MDF-e seguem o manual do ACBrMonitor, mas foram testados só no simulador: valide em homologação antes de produção.

Ficam para depois: opcionais no mobile (o cadastro de produto ainda não tem grupos de opcionais), avaliação pós-venda pela web (precisa do servidor na internet), NF-e própria de entrada, entrada de NF-e (correção de preços atacado/preço 2 só faz sentido quando essa tela existir), KDS e impressão por setor.

## 0.12.0 · Painel de chamadas e TEF

**Painel de chamadas (clínicas, pediatria, balcão, qualquer atendimento)** — TV em `http://IP-DO-SERVIDOR:3636/painel`, no modelo da K'INFOR: cabeçalho com marca/WhatsApp/Instagram, área de propaganda à esquerda (fotos e vídeos MP4/WebM, em sequência, para a propaganda da K'Infor e dos fornecedores da clínica), senha atual com nome e destino (sala/guichê) à direita e as últimas chamadas embaixo.
- Toque sonoro e voz na chamada, configuráveis: fala o **número**, a **letra** da série (P 12 → "P, 12"), o **nome** e o **destino**, cada um liga/desliga; repete 1 a 5 vezes.
- **Séries** com prefixo de letra (Geral, Preferencial, Exames…) e **atendimento prioritário**: a série marcada como prioritária passa na frente na fila, aparece com destaque dourado na TV e é falada como "senha prioritária".
- Console na retaguarda (Vendas › Painel de chamadas) e no caixa (função 99): emitir e imprimir ticket, chamar próxima, chamar de novo, atendido, ausente, configurar textos/rótulos (PACIENTE, CLIENTE…), destinos e propagandas.
- **Controle por celular ou navegador**: `http://IP-DO-SERVIDOR:3636/c`. Entra com código e senha do funcionário; a permissão vem do cadastro do funcionário (aba Outros): *Sem acesso*, *Só chamar*, *Chamar e emitir senhas* ou *Acesso total*, com destino fixo opcional (ex.: a doutora sempre chama para a Sala 01). Cinco senhas erradas bloqueiam o IP por um minuto.

**TEF (cartão integrado)** — SiTef (Fiserv) e C-TEF/CTFClient (Auttar), pelo protocolo de arquivos do Gerenciador Padrão (`IntPos.001` / `IntPos.STS`). Pasta `ponte-tef`: roda em cada caixa, junto do gerenciador (`iniciar-ponte-tef.bat`). Operações: ativo (ATV), pagamento (CRT), confirmação (CNF), desfazer (NCN), cancelamento (CNC) e administrativo (ADM). No PDV, a forma de pagamento marcada como *Pagamento integrado* cobra no PIN pad ao ser lançada; a venda só confirma o cartão depois de gravada; remover a linha ou abandonar a venda desfaz a cobrança. NSU, autorização, rede e bandeira ficam no pagamento da venda. Funções 87 (cancelar cartão), 88 (pendências) e 89 (administrativo); configuração em Configurações › TEF.
- Transações aprovadas e ainda não confirmadas ficam guardadas em `tef-pendentes.json` e são avisadas na abertura do caixa.
- **Limite honesto:** testado só contra o mock do gerenciador (`mock-tef.js`), escrito a partir da documentação do protocolo. A Fiserv/Auttar exige homologação do software (certificação) e pode pedir campos extras; eles entram em `camposExtras` do `ponte-tef.json` sem mexer no código. TEF dentro de mesa/delivery (pagamento parcial) ainda não cobra no cartão: por ora só o fechamento no caixa.

**Pente fino** — salão passa a calcular os totais de todas as contas numa única leitura dos itens (mesas lotadas ficam rápidas); aviso quando o armazenamento do navegador passa de ~70%; painel antigo substituído.

## 0.52.0
- **Transferência e junção com motivo** (mesa e comanda): motivo obrigatório ou não, separado para transferir item e para juntar contas. O motivo, de onde o item veio, quem fez e quem autorizou ficam **embaixo do produto** na conta de destino (por exemplo, a mesa de cancelamento), acumulando se ele for transferido mais de uma vez.
- **Comprovantes opcionais** (Configurar mesa e comanda): transferência, junção e cancelamento de item, no padrão 80 mm com a loja e a assinatura K'INFOR. O comprovante do cancelamento traz o histórico de transferências do item, para o dono cancelar sem precisar perguntar o motivo.
- Transferência, junção e cancelamento seguem na auditoria, que dispara os avisos ao dono (WhatsApp, Telegram, e-mail) quando a categoria Mesa está ligada nos avisos.
- **Retaguarda › Vendas › Transferências e cancelamentos de mesa**: por período, com motivo, operador, quem autorizou e o histórico do item; PDF e planilha.

## 0.51.1
- **O que sai no cupom do cliente** (Configurações do PDV › Cupom): descontos, acréscimos e taxas, tara e observação dos itens, cada um liga/desliga. Desligado o desconto, o item sai com o valor já descontado. Na tela do PDV tudo continua aparecendo na lista dos itens.

## 0.51.0
- **Botões da tela configuráveis** (Configurações do PDV › Botões da tela): cada botão se marca ou desmarca; a grade se ajusta e, sem nenhum marcado, a tela fica limpa. Padrão: os 12 de antes (F1, F2, F3, F4, F6, F8, F9, F10, F11, F12, D e R). Opcionais: F7 Finalizar NFC-e, Q Quantidade, V Vendas, T Tara, C Fidelidade, S Sangria e B Bloquear. As teclas F valem mesmo sem o botão; as letras D, R, O e A valem sempre; as letras novas (Q, V, T, C, S, B) só valem com o botão marcado (desmarcado, a letra vira texto de busca).
- **Tela de bloqueio** (F12 › 63 ou botão B): relógio, nome e logo da loja, mensagens que passam (configuráveis, uma por linha) e as ofertas com preço promocional. Mostra "CAIXA BLOQUEADO — o operador saiu" e como desbloquear: ENTER (ou tocar na tela) e a senha do operador que abriu o caixa; o gerente também pode liberar (opcional). Bloqueio automático depois de X minutos sem mexer (0 = nunca). Enquanto bloqueado, nenhuma tecla do PDV funciona. Bloqueios, desbloqueios e senha errada ficam na auditoria.
- **Sangria**: motivo obrigatório (com sugestões editáveis), mostrar ou não o dinheiro do caixa (escondido, nem o erro revela o saldo), botão "deixar só o fundo", liberação, auditoria (que gera o aviso ao dono por WhatsApp, Telegram ou e-mail quando a categoria Caixa está ligada nos avisos) e comprovante com o valor por extenso e as assinaturas (vias configuráveis).
- **Retorno de troco** (F12 › 64): o troco que sobrou volta ao caixa ligado à sangria, sem passar do valor retirado, com comprovante.
- **Limite de sangria**: "pedir sangria quando o dinheiro do caixa chegar a R$ X". Ao atingir, avisa na tela uma vez por faixa e manda o aviso ao dono; opcionalmente também bloqueia vendas novas até a sangria ser feita.
- **Fundo de caixa**: obrigatório ou não na abertura; soma ou não no saldo do caixa. A abertura explica a regra; o caixa guarda a regra do dia; o fechamento mostra "Fundo de caixa (abertura) · não soma no saldo" e a gaveta esperada sem o fundo quando ele não soma.
- **Relatório de sangrias** (Vendas › Sangrias): por período, caixa, operador e tipo (sangria, retorno de troco, reforço), totais, sangria líquida, totais por motivo com gráfico, PDF, planilha e reimpressão do comprovante.

## 0.50.0
- **Tara na pesagem** (Configurações do PDV › Quantidade e peso › Usar tara): taras cadastradas em Configurações › Ponto de venda › Taras (nome, peso em gramas, ativa). A marcada como *automática* já vem escolhida em toda pesagem. Na janela do peso dá para trocar; depois, a tecla **T** (ou F12 › 62) troca a tara do item. A tara sai do peso e do valor e aparece na tela do PDV e no cupom: "Tara Tigela 500 ml: −0,045 kg (−R$ 2,25) · bruto 0,545 kg".
- **Fidelidade** (Vendas › Fidelidade e cashback): *pontos* (pontos por R$, valor do ponto, mínimo para trocar), *cashback* (% da compra vira crédito) ou *cartão fidelidade* (a cada N compras acima de um valor, ganha um prêmio em R$). Validade configurável; fiado pode não gerar ganho. No caixa, com o cliente informado (F4), a tecla **C** (ou F12 › 61) mostra o saldo e abate da venda (com liberação). O ganho só conta o que foi pago de verdade (fora fidelidade e vale-troca). O cupom mostra o ganho e o saldo. Extrato por cliente em PDF.
- **Troca / devolução** (F12 › 73), refeita: vale-troca ou devolução; venda de origem (traz o cliente e o preço pago); motivo obrigatório; produto volta ao estoque (marcável); liberação do gerente; auditoria. A devolução sai do caixa na forma escolhida (dinheiro, Pix, cartão…), com conferência do dinheiro na gaveta, e o comprovante sai em 2 vias para o cliente assinar. O vale-troca tem comprovante e agora é **usado como pagamento** (F12 › 60), com saldo quando o vale é maior que a compra; o que foi levado sai do estoque.
- **Trocas e devoluções na retaguarda** (Vendas › Trocas e devoluções): histórico por período com itens, motivo, venda, operador e quem autorizou; vales-troca com saldo e onde foram usados; PDF, planilha e reimpressão do comprovante.
- **Venda a prazo (fiado)**: comprovante para o cliente assinar, com os itens, as parcelas e vencimentos, o saldo anterior em aberto, o total devido e o texto de reconhecimento de dívida com o valor por extenso. Configurações do PDV › Fiado: sempre / perguntar / não imprimir e número de vias (padrão 2).
- Comprovantes 80 mm com o cabeçalho da loja (fantasia, razão social, CNPJ, endereço, telefone) e a assinatura K'INFOR no rodapé.
- Botões T (Tara) e C (Fidelidade) aparecem no caixa quando a função está ligada.
- O selo "Serviço 2K" sai do canto de baixo no PDV (cobria os botões PDV e Delivery) e fica no canto de cima, à direita.

## 0.49.0
- **Função pelo número com barra**: no campo do código, `98/` (ou `/98`) chama direto a função 98 da lista do F12, como no caixa antigo. Número sem barra continua procurando o produto primeiro.
- **Atalhos de letra no teclado** (com o campo do código vazio): D desconto do item, R reimpressão, O observação do item, Q quantidade, V Pesquisa de vendas (reimprimir, enviar, NFC-e/NF-e).
- **Mais botões no caixa**: F7 Finalizar NFC-e ao lado do F6 (some no caixa só não fiscal; no caixa só fiscal fica no lugar do F6), Q Quantidade e V Vendas.
- **Quantidade e peso** (Configurações do PDV › Quantidade e peso): liga/desliga o `3*código`; quantidade digitada em produto de KG/M/L em *permitir*, *só com liberação do gerente* ou *não permitir*; peso digitado em produto de balança com as mesmas três regras. No produto, "Só aceita peso da balança" trava o campo: o peso só entra lido da balança (lê sozinho ao abrir). "Pesagem automática" lê a balança ao abrir a janela. Peso digitado fica na auditoria.

## 0.48.0
- **Modo fiscal do caixa** (Configurações do PDV › Impressão e envio › *Emissão fiscal neste caixa*): *o operador escolhe* (F6 só conferência, F7 NFC-e, como hoje), *toda venda emite NFC-e* (a tecla F6 de venda não fiscal some da tela e até o F6 emite a nota) ou *só venda não fiscal* (F7 e F12 › 56 desligados; nada vai à SEFAZ). Na Pesquisa de vendas do caixa só fiscal, as reimpressões de conferência de vendas sem nota ficam ocultas.
- **Transformar venda em NFC-e ou NF-e** (F12 › 57): escolhe a venda, mostra o cupom na tela para conferir e emite a NFC-e ou a NF-e da mesma venda (o estoque não baixa de novo). Também na Pesquisa de vendas (F12 › 98), com os botões NFC-e, NF-e, DANFE e Enviar.
- **NF-e modelo 55 no caixa** (F12 › 56): pede o destinatário antes do pagamento, com o cadastro completo (CPF/CNPJ, inscrição estadual ou "isento", CEP, endereço, número, bairro, cidade, UF, código IBGE), busca pelo CNPJ (Receita) e pelo CEP, e grava o cliente no cadastro.
- **Impressão por documento**: cupom não fiscal 80 mm, NFC-e e NF-e, cada um em *pela caixinha do pagamento*, *sempre*, *perguntar* ou *não imprimir*. Em "não imprimir" a reimpressão continua na Pesquisa de vendas.
- **Comprovante ao cliente** por WhatsApp, e-mail ou Telegram: pergunta ao finalizar (opcional) e envio manual (F12 › 58 e Pesquisa de vendas). Vai o PDF (DANFE do ACBr quando há nota, ou comprovante não fiscal) e, na venda fiscal, sempre o XML. Texto com a empresa, a razão social, o CNPJ, o documento, a chave, os itens, o total e o pagamento. O contato fica no cadastro do cliente e o envio fica registrado na venda.
- **Ponte do ACBr**: nova ação `pdf` (NFe.ImprimirDANFEPDF) devolve o DANFE/DANFC-e em PDF.
- **2K Service**: documento com destino próprio também no Telegram (`chats`); o canal vale sem o destino padrão dos avisos; no WhatsApp do cliente o texto vai na legenda do PDF.
- **Contabilidade**: mensagem instrutiva ao escritório (razão social, fantasia, CNPJ, IE, cidade, mês com o período, resumo, o que vai em cada pasta, contato da loja) e o mesmo texto como LEIA-ME.txt dentro do pacote; assunto com o CNPJ.
- Limites: o Telegram só entrega a quem já iniciou conversa com o robô da loja (informe o ID do chat); no WhatsApp oficial, documento fora da janela de 24 h da última mensagem do cliente pode ser recusado pela Meta.

## 0.47.0
- **Envio para a contabilidade** (Notas fiscais › Envio para a contabilidade, no lugar da antiga "Exportação de XML"): pacote .zip do mês com os XML separados em pastas (NFC-e autorizadas, em contingência e canceladas com o evento de cancelamento, NF-e de saída, NF-e de entrada, MDF-e), com o nome da loja, CNPJ e mês, e os relatórios em PDF e planilha com a marca K'INFOR: NFC-e, NF-e, entradas, MDF-e e NFS-e do mês, vendas com e sem documento fiscal, total geral e total por forma de pagamento (com gráfico).
- Envio automático todo mês no dia escolhido (o mês anterior, uma vez só, mesmo com vários computadores), por e-mail e/ou WhatsApp do contador, pelo 2K Service; também dá para baixar o pacote ou enviar na hora. Documento sem XML guardado aparece num LEIA-ME dentro do pacote.
- Passam a ser guardados o XML do evento de cancelamento (NF-e/NFC-e), o XML do MDF-e e o XML das NF-e de entrada.
- 2K Service: documento com destinatários próprios (e-mail e WhatsApp do contador) e anexos de até 19 MB.
- **CPF/CNPJ e nome na NFC-e**: a opção "Perguntar CPF/CNPJ e nome do cliente ao emitir a NFC-e" (Configurações do PDV › Cupom) agora funciona e vem desligada; desligada, o CPF só entra se o operador usar o F4. Com CPF/CNPJ, o nome do cliente também sai na NFC-e.
- Fechamento de caixa: total de vendas/atendimentos cancelados e total de itens cancelados (quantidade e valor) no cupom de 80 mm, na A4, no PDF/planilha e na mensagem.
- Novo teste `testes/t_contabilidade.py`.

## 0.46.0
- **Atendimentos pendentes no fechamento de caixa**: mesas e comandas em aberto, deliveries pendentes, pedidos de aplicativo e vendas salvas, com quantidade e total a receber.
- Opção em Configurações › Modelos de documentos › Fechamento: **"Não deixar fechar o caixa com atendimentos pendentes"**. Marcada, o caixa não fecha e mostra o que falta receber; desmarcada, avisa, pergunta e deixa fechar (os atendimentos continuam abertos).
- Seção opcional "Atendimentos pendentes no fechamento" (o retrato da hora do fechamento) em todos os modelos de impressão, no PDF e na planilha enviados e na mensagem do WhatsApp/Telegram/e-mail.
- **Cancelamentos por módulo** (balcão, mesa, comanda, delivery): vendas, mesas/comandas com todos os itens cancelados e deliveries cancelados, com quantidade, valor, motivo e quem cancelou; e a lista dos itens cancelados (opcional, separada). Também no PDF, na planilha e na mensagem.
- Mesa ou comanda com todos os itens cancelados não conta como pendente.
- Novo teste `testes/t_fechamento_pendentes.py`.

## 0.45.0
- **Histórico de vendas do sistema antigo** (KStore .FDB e RP Food/Le Chef): na tela de migração, "Enviar histórico de vendas ao servidor" manda o banco ao 2K Service, que lê as vendas (com itens, cliente, vendedor, forma de pagamento e canceladas) e guarda no servidor da loja, fora da sincronização dos caixas.
- Nova tela Vendas › Histórico do sistema antigo: vendas, faturamento, ticket médio, vendas por mês, formas de pagamento, produtos e clientes que mais compraram, lista filtrada (período, cliente, produto, nº, situação) e o detalhe de cada venda.
- Testado num banco de 119.433 vendas e 386.761 itens (17 s, total igual ao do banco) e no backup do RP (20.588 vendas). Reenviar o mesmo banco substitui, sem duplicar; o serviço continua respondendo aos caixas durante a importação.
- Leitores do .FDB e do backup do PostgreSQL separados em `js/leitor-fdb.js` e `js/leitor-pgdump.js` (navegador e 2K Service), com leitura linha a linha e só das colunas usadas (o banco grande caiu de 2,5 GB para 600 MB de memória).
- Novo teste `testes/t_historico.py`.

## 0.44.0
- **Mesas** e **Comandas** só aparecem se forem marcadas na Implantação, cada uma por si: loja que usa só mesa não vê comanda (no caixa, nas configurações e no garçom do celular), e vice-versa. Delivery e Entrega continuam como antes.
- Instalação antiga que nunca passou pela Implantação e já lança mesa ou comanda continua com o que usa (não some no meio do expediente).
- A configuração "Mesa" virou "Mesa e comanda" (taxa de serviço e couvert valem para as duas) e, com as permissões da mesa, aparece se qualquer uma das duas estiver ligada.
- O 2K Service recusa lançamento do celular num tipo que a loja não usa.

## 0.43.0
- **Pizza e produtos por tamanho** (P, M, G, GG, Extra) e **happy hour e dias de venda**: dois recursos opcionais de restaurante/bar. Ficam desligados (e escondidos) até serem marcados em Configurações › Implantação; o perfil "Restaurante" já marca, o "Varejo" não.
- Cadastro do produto ganha a aba "Tamanhos e happy hour": preço e nome de cada tamanho, tamanho padrão (vira o preço de varejo), happy hour por desconto em % ou preço fixo, com dias, horário (inclusive passando da meia-noite) e onde vale (balcão, mesa, comanda, delivery), e os dias em que o produto é vendido.
- Caixa, salão, delivery e garçom no celular perguntam o tamanho (no caixa, tecla o número), lançam "NOME (Grande)" com o preço do tamanho, aplicam o happy hour e não lançam produto fora do dia. As regras ficam em `js/regras-cardapio.js`, usadas também pelo 2K Service, para o preço ser igual em todo lugar.
- Migração do RP Food: com o recurso ligado, os tamanhos da pizza ficam dentro do produto; o happy hour e os dias de venda do RP também vêm.
- Migração (KStore e planilhas): dois produtos diferentes com o mesmo código de barras não são mais juntados; o segundo entra sem o código e com uma observação. Achado num banco de 14.512 produtos.
- Testes antigos sem caminho fixo de pasta. Novo teste `testes/t_cardapio.py`.

## 0.42.0
- Migração do KStore traz as **comandas e mesas abertas**: elas voltam ABERTAS no salão da 2kStore com o mesmo número, nome, itens e hora de abertura, e com a taxa de serviço igual à do KStore (com ou sem). A conferência compara o total dos itens.
- Número que já estiver aberto na 2kStore não é mexido, e importar de novo não duplica.

## 0.41.0
- Migração do **RP Food** (PostgreSQL) lendo o backup direto no navegador, sem instalar o PostgreSQL: aceita o .zip que o RP gera, o .backup de dentro dele (tar) e o backup custom do pg_dump/pgAdmin (compactado ou não).
- Traz produtos (categoria, unidade, setor de produção, estoque), os tamanhos de pizza (cada tamanho com preço vira um produto "NOME (Tamanho)"), clientes, fornecedores e contas a receber/pagar em aberto, com a mesma conferência do KStore.
- Backup corrompido na cópia (ex.: salvo como texto) é recusado com aviso claro, em vez de importar dados errados.
- Teste `testes/t_rp_backup.py` (precisa de um backup real em `RP_BACKUP`, fora do repositório).

## 0.40.0 · Migração completa testada em 7 bancos reais do KStore + armazenamento grande (IndexedDB)

**Armazenamento:** o localStorage do navegador tem só uns 5 MB e não aguentava loja real (uma loja de material de construção com 5.933 produtos já estourava). Agora as tabelas grandes vão sozinhas para o **IndexedDB** (centenas de MB) e as configurações continuam no localStorage. O sistema carrega o IndexedDB para a memória antes de abrir (`armazem.iniciar` no `index.html`: **módulo novo entra na lista do `armazem.iniciar`**, não em `<script src>` solto). O que estava grande no localStorage passa sozinho na primeira abertura. Backup, restauração, envio ao servidor e a fila de sincronização enxergam as duas partes (`armazem.chaves()`, `lerTexto`, `gravarTexto`, `remover`, `tamanho`). Testes esperam `window.armazemPronto`.

**Migração do KStore (.FDB):**
- Traz também o **fiado em aberto** (parcelas abertas, com o que já foi pago como baixa) e as **contas a pagar em aberto** (com fornecedor e tipo).
- **Conferência KStore × 2kStore** no fim: produtos, estoque somado, valor do estoque, clientes, saldo do fiado e das contas a pagar, com ✔ bate / ✖ diferente.
- Opção **estoque negativo entra como zero** (restaurantes que não controlam estoque chegam com saldos muito negativos).
- Migração em lote sem auditar item por item (antes travava o navegador com milhares de registros): fica um registro de auditoria com o resumo.
- Testada com 7 bancos reais (varejo de roupas, material de construção, cafeteria, espetarias, mercadinho com fiado, atacado de redes): todos com a conferência batendo, inclusive 17.590 clientes e R$ 136.306,21 de fiado em aberto.

**Migração por planilha (outros sistemas):**
- Novos tipos: **Contas a receber (fiado)** e **Contas a pagar** (pessoa, documento, tipo, emissão, vencimento, valor, valor pago ou "PG"), ligados ao cadastro pelo CPF/CNPJ ou nome; não duplicam ao reimportar.
- Acha sozinha a **linha do cabeçalho** (relatórios exportados com título e período antes das colunas) e ignora o rodapé de total.
- Produtos: coluna **SETOR** cria o setor de produção; "$ VAREJO" reconhecido como preço de venda.
- Testada com planilhas reais: 12.437 produtos, produtos de cafeteria com setor e boletos de outro sistema.

## 0.39.0 · Migração direta do banco do KStore (.FDB), sem Firebird

Em **Configurações › Migração de dados › Banco do KStore (.FDB)** (`js/migracao-kstore.js`), o técnico escolhe a **cópia do banco do KStore** (ex.: `SRVDR.FDB`) e a 2kStore lê o arquivo **direto no navegador, sem precisar do Firebird instalado**.
- O leitor entende o arquivo do Firebird 3 (ODS 12): páginas de dados, tabelas, colunas e **o formato de cada registro** (bancos alterados ao longo dos anos, com colunas em ordem diferente, saem certos), versões antigas de registros (só vale a atual) e registros grandes divididos em partes.
- Lê o arquivo em blocos e guarda só as tabelas de cadastro: aguenta banco grande, com anos de vendas.
- **Traz:** produtos (código, descrição e descrição reduzida, código de barras da tabela CODIGO_BARRA, código auxiliar como referência, preço de varejo, oferta, preço 2 e 3 com quantidades, custo, estoque somado por local, mínimo e máximo, unidade, seção/grupo, marca, NCM, CEST, origem, validade, ativo, balança e preço variável), clientes (PF/PJ, RG ou IE, contatos, endereço com IBGE, limite, nascimento, observação) e fornecedores. Mostra a loja do banco (nome, CNPJ) e uma prévia dos produtos.
- Passa pela mesma importação das planilhas: atualizar ou pular o que já existe, criação de seções/unidades, saldo inicial do estoque, conferências e auditoria. Cliente com o mesmo CPF/CNPJ repetido no KStore vira um cliente só. O "CONSUMIDOR" padrão sem documento não é importado.
- Testado com dois bancos reais do KStore: loja de roupas (731 produtos, 279 clientes) e restaurante (206 produtos, 18 seções, colunas em outra ordem).
- **Limites:** Firebird 3 (o do KStore atual). Banco de Firebird 4 ou 2.5 pede a planilha (a tela avisa). Use uma cópia feita com o KStore e o Firebird parados. Ainda não traz contas a receber, histórico de vendas e fotos.

Teste novo: `testes/t_kstore_fdb.py` (precisa de duas cópias de banco do KStore, que não vão para o repositório).

## 0.38.0 · Migração de dados por planilha (produtos, clientes e fornecedores)

Para trazer os clientes do KStore (ou de qualquer sistema) sem redigitar: **Configurações › Migração de dados (planilhas)** (`js/migracao.js`).
- **Arquivos:** .xlsx e .xlsm (lidos no próprio navegador, sem biblioteca, com escolha da aba), .csv e .txt (separador `;` `,` tab ou `|` e acentuação UTF-8 ou Windows detectados sozinhos). Para .xls, .xlsb, .ods, .xltx e .pdf a tela explica como salvar em .xlsx/CSV e por quê.
- **Planilha modelo** para baixar (produtos, clientes, fornecedores), com exemplos.
- **Colunas ligadas sozinhas pelo nome** (CÓD, DESCRIÇÃO, EAN, PREÇO VENDA, SALDO, UND, GRUPO, CPF/CNPJ, CELULAR…); dá para trocar qualquer uma.
- **Prévia** das 15 primeiras linhas com a situação de cada uma (erro ou aviso) e o total de linhas com erro antes de importar.
- **Conferências:** preço 1.234,56 ou 1234.56 ou "R$ 39,90"; estoque com vírgula; NCM com pontos limpo (inválido é ignorado com aviso); CEST; EAN numérico do Excel preservado (notação científica avisada); CPF/CNPJ validados (inválido entra sem documento); telefone, CEP e IE só números; UF, e-mail e data (15/03/1985 ou número do Excel).
- **Já existe?** (produto pelo código ou código de barras; cliente/fornecedor pelo CPF/CNPJ ou código): **atualizar** ou **pular**. Reimportar a mesma planilha não duplica. O estoque de quem já existe não é mexido pela planilha.
- **Produtos:** cria categorias, marcas e unidades que faltarem (opcional) e lança o saldo dos novos como movimento "saldo inicial da migração".
- Linhas com erro saem num CSV para corrigir e importar de novo. Fica registrado na auditoria.
- **Com a rede de caixas ligada,** tudo sobe para o servidor numa fila só no fim (importar 10 mil produtos não trava o caixa), e o saldo inicial não é somado duas vezes no servidor.

Teste novo: `testes/t_migracao.py`.

## 0.31.0 · Distribuição de NF-e (radar) com entrada da nota e foto pelo código de barras · 2K Service 1.6.0

- **Notas fiscais › Distribuição de NF-e:** as notas que os fornecedores emitem contra o CNPJ da loja, agora com o botão **Dar entrada**.
  - Se a nota ainda não tem o XML completo, a 2kStore pergunta, dá a ciência da operação, busca o XML na SEFAZ (pelo ACBr) e abre a tela de entrada.
  - **Na entrada,** cada item é vinculado a um produto existente (pelo código de barras, pela referência ou pelo nome) ou vira produto novo. O estoque e o custo médio são atualizados e as parcelas vão para contas a pagar.
  - A mesma nota não entra duas vezes, e o radar mostra "entrada feita".
- **Foto, NCM e marca pelo código de barras:** na entrada (XML ou distribuição), os produtos novos com código de barras são completados pela base Cosmos (cosmos.bluesoft.com.br).
  - O token fica no 2K Service (Integrações › 2K Service › Código de barras), com botão de teste.
  - O plano gratuito do Cosmos tem limite de consultas por dia. As respostas ficam guardadas 30 dias.
- **2Kcloud:** a aba "Notas de fornecedores" mostra, de todas as lojas, as notas recebidas, a manifestação e se a entrada já foi feita.
- **Ponte do ACBr:** nova ação `lerXml` para ler o XML que o ACBr guardou. Só arquivo .xml, só leitura e só neste computador.

## 0.30.0 · 2Kcloud 1.2.0 · Fiscal na 2Kcloud (NF-e, MDF-e, NFS-e e pedidos de emissão) e cores iguais nos dois sistemas

- **Notas fiscais na 2Kcloud** com abas:
  - **NF-e e NFC-e:** com Ver DANFE, da NF-e em A4 e da NFC-e com QR Code;
  - **MDF-e:** com DAMDFE, percurso e motoristas;
  - **NFS-e;**
  - **Pedidos de emissão.**
  
  O DANFE e o DAMDFE são montados pelo mesmo arquivo da loja (`js/documentos.js`).
- **Pedir NF-e e MDF-e pela 2Kcloud** (permissão nova "Emitir NF-e e MDF-e"):
  - **NF-e:** escolha a loja e importe uma venda (não baixa o estoque de novo) ou uma pré-venda (baixa e registra a venda), com o destinatário do cadastro da loja.
  - **MDF-e:** escolha as NF-e sem manifesto, o cavalo, até 3 carretas e até 3 motoristas.
  - **Quem emite é a loja,** com o certificado e o ACBr dela. O computador marcado em Configuração fiscal ("Este computador emite os pedidos da 2Kcloud") emite sozinho a cada 20 segundos. Sem isso, a loja clica em "Pedidos da 2Kcloud".
  - **O resultado volta para a 2Kcloud:** número, chave ou o motivo do erro. Também entra na auditoria.
- **Cores iguais nos dois sistemas:** as paletas, a organização e os cantos ficam num arquivo só (`js/temas.js`). A 2Kcloud ganhou as mesmas 15 paletas da retaguarda, incluindo as escuras e a de alto contraste, mais as organizações dos cartões (mosaico, cartões, compacto, lista, balões) e os cantos, em Minha conta › Aparência. Paleta nova criada ali aparece nos dois.

## 0.29.0 · Visualizar DANFE, DANFE NFC-e e DAMDFE, MDF-e com mais de um motorista

- **Visualizar documentos** (botão Visualizar em Notas fiscais e DAMDFE no MDF-e):
  - DANFE da NF-e em A4, com o código de barras da chave;
  - DANFE da NFC-e em bobina de 80 mm, com o QR Code;
  - DAMDFE em A4, com cavalo, carretas, condutores, percurso e as chaves.
  
  Os documentos são montados com o que foi enviado à SEFAZ. Em homologação, aparece "SEM VALOR FISCAL". Servem para conferir e reimprimir sem o ACBr; a impressão oficial continua no ACBrMonitor (Reimprimir DANFE).
- **MDF-e com revezamento:** até 3 motoristas na emissão. Com o manifesto já autorizado, o botão "Incluir condutor" envia o evento 110114 à SEFAZ quando outro motorista assume. O limite é de 10 condutores no manifesto, e o mesmo motorista não entra duas vezes.
- **Correção:** a NF-e com desconto no item era recusada antes de sair ("pagamentos menores que o total"), porque o total era conferido sem o desconto.
- O gerador de QR Code passa a ser um só (`js/qrcode.js`) para a 2kStore e a 2Kcloud.

## 2Kcloud 1.1.0 · novo nome, logomarca e ícone

- **"2kStore Cloud" passa a se chamar 2Kcloud** em todas as telas, mensagens, manuais e no 2K Service.
- **Logomarca:** o "2" com o K em mosaico colorido K'INFOR e "cloud", que é a mesma família do 2Kclick e da 2kStore. No menu, o K entra peça por peça com as animações ligadas.
- **Ícone de aplicativo:** nuvem branca com o 2K sobre o roxo, em `cloud/web/icone.svg` mais os PNG de 512, 192, 180 (iPhone) e 32 (aba do navegador). Com o manifesto, dá para instalar no celular como aplicativo ("Adicionar à tela inicial").
- A 1.1.0 inclui a auditoria das lojas, as formas de pagamento com e sem taxa e a agenda de recebíveis.

## 0.28.0 · Taxas de cartão e Pix por parcela, conciliação com e sem taxa, agenda de recebíveis

- **Formas de pagamento › aba Taxas e recebimento** (tudo opcional):
  - taxa em % por venda (débito, Pix, crédito à vista) e taxa fixa em R$;
  - dias para o dinheiro cair;
  - parcelas no máximo e taxa por número de parcelas (ex.: 2=4,59; 3=5,29; 12=11,9);
  - se recebe parcela a parcela ou tudo de uma vez (antecipado);
  - intervalo entre parcelas e conta onde o dinheiro cai.
- **Caixa:** campo Parcelas no pagamento, quando alguma forma aceita parcelar. Cada pagamento guarda a taxa, o líquido e os recebimentos previstos. Pix ou débito que cai na hora já conta como recebido, sem a taxa.
- **Crédito loja e fiado parcelados:** uma conta a receber por parcela. A primeira vence no prazo do cliente; as demais, no intervalo da forma.
- **Relatórios** (Caixa e recebimentos), também na 2Kcloud:
  - **Formas de pagamento com e sem taxa:** bruto, taxa, líquido e taxa média;
  - **Agenda de recebíveis:** o que cai em cada dia, por forma, já sem a taxa.
  
  A conciliação já existente passa a usar a taxa e o líquido de verdade.
- **A mesma regra de cálculo da taxa** (`CALC.taxasDaForma`) vale para a loja e para a Cloud.

## 0.27.0 · Cadastro de clientes e venda a prazo com limite

- **Pessoas › Clientes** (antes estava "em breve"):
  - **Geral:** nome ou razão social, fantasia, pessoa jurídica, CPF ou CNPJ (com conferência dos dígitos e sem duplicar), RG, inscrição estadual, nascimento, celular/WhatsApp, telefone e e-mail.
  - **Endereço:** inclui o código IBGE (NF-e) e o ponto de referência.
  - **Crédito:** limite, prazo padrão, bloqueio para venda a prazo e observações.
  
  É o mesmo cadastro usado pelo caixa, pelo delivery, pela OS e pelo destinatário da NF-e.
- **Venda a prazo no caixa** (forma que gera conta a receber):
  - exige o cliente;
  - recusa cliente bloqueado;
  - pede a permissão "Venda fiado";
  - passando do limite de crédito (contas em aberto + esta venda), só segue com a liberação do gerente. Isso fica na auditoria como grave.
  
  A conta a receber guarda o cliente e vence no prazo do cadastro.
- **Correção:** telas vazias diziam "Nenhuma fornecedor cadastrada".

## 0.26.1 · MDF-e com cavalo mecânico e carretas

- **Cadastro de veículo:**
  - **tipos:** "Tração", que é o caminhão ou o cavalo mecânico, e "Reboque / semirreboque", que é a carreta, cada uma com a sua placa;
  - **campos novos:** tipo de rodado (truck, toco, cavalo mecânico…), carroceria (aberta, baú, graneleira, porta-contêiner, sider), RENAVAM e capacidade em m³;
  - **placa** conferida no padrão antigo e no Mercosul.
- **No MDF-e:** escolha o cavalo e **até 3 carretas**, sem repetir a mesma. Com carreta, o rodado sai como cavalo mecânico.
- **Veículo de terceiro** (agregado ou arrendado): proprietário com nome, CPF/CNPJ, RNTRC, IE, UF e tipo (TAC agregado, TAC independente, outros). Vai no MDF-e do cavalo ou da carreta.
- **Valide em homologação** o grupo do proprietário: ele segue o padrão de seções do ACBrMonitor e foi testado no simulador.

## 0.26.0 · Auditoria completa, permissões com liberação do gerente, reabrir caixa, alterar venda com histórico, avisos ao dono · 2K Service 1.5.0

**Auditoria** (Relatórios › Pessoas e auditoria › Auditoria do sistema, e na 2Kcloud › Auditoria):
- **O que fica registrado:**
  - **caixa:** abertura, fechamento (com a diferença), reabertura, sangria, suprimento e reimpressão de cupom;
  - **vendas:** desconto, item cancelado, cancelamento, alteração (o que saiu, o que entrou e o que mudou de quantidade), cliente na venda e venda a prazo;
  - **mesa, comanda e delivery:** item cancelado, transferência, junção de contas, pré-fechamento retirado, reabertura e delivery cancelado;
  - **estoque:** ajuste manual, perda, entrada, transferência e entrada de nota (e o cancelamento dela);
  - **cadastros:** produto novo, preço alterado (antes → depois), produto desativado ou excluído;
  - **fiscal:** nota cancelada, rejeitada ou em contingência;
  - **financeiro:** conta a receber gerada;
  - **acesso:** usuário criado ou alterado, liberação do gerente e senha de liberação recusada.
- Cada registro tem quem fez, quando, em qual caixa e quem autorizou. Sobe para o servidor e para a Cloud, onde dá para filtrar por assunto, só os graves ou texto, e imprimir, exportar para planilha ou mandar pelo WhatsApp.
- A Cloud tem a permissão nova "Auditoria", para liberar por usuário.

**Permissões aplicadas de verdade:** as permissões por cargo (Configurações › Permissões do PDV e da mesa) agora valem no caixa e na mesa. O cadastro de usuário ganhou o campo Cargo.
- **Sem configuração,** Diretoria e Gerente podem tudo. O operador pode tudo, menos cancelar venda, reabrir venda, reabrir caixa, alterar venda e reabrir mesa.
- **Quando falta permissão,** aparece a liberação do gerente: usuário e senha de quem pode, com 3 tentativas, e tudo vai para a auditoria.
- **No caixa,** pedem permissão: cancelar item, dar desconto (no item e na venda), cancelar venda e cupom, alterar venda, abrir, fechar e reabrir caixa, sangria, reforço e reimprimir.
- **Na mesa,** pedem permissão: cancelar item, transferir, juntar, pré-fechar e reabrir.

**Reabrir caixa** (F12 › 18): só quando este terminal não tem caixa aberto e nenhum outro caixa com o mesmo número está aberto. Pede o motivo e a liberação.
- Guarda o histórico: quem reabriu, quem liberou, quando e o fechamento anterior (data, operador, diferença e valores declarados).
- Enquanto reaberto, as vendas daquele caixa aparecem para cancelar, alterar ou reimprimir. O fechamento seguinte é refeito com os valores novos.

**Alterar venda com histórico:** pede o motivo e a liberação.
- A venda original fica como "alterada", com o estoque devolvido, e não entra no faturamento.
- A nova guarda o número da original, o motivo, quem alterou, quem liberou e a diferença dos itens.

**Avisos ao dono e ao gerente** (Integrações › 2K Service):
- Pelo Telegram (grátis), pelo WhatsApp (API oficial da Meta, com modelo aprovado) e por e-mail (Brevo ou Resend).
- Você escolhe os assuntos, se quer só os graves e se recebe na hora ou em resumo a cada X minutos.
- Sem internet, os avisos esperam na fila e saem quando ela volta. Tem botão de teste.

## 0.25.0 · NF-e a partir da venda e da pré-venda, MDF-e montado pelas notas, recibo

**NF-e sem digitar de novo** (Notas fiscais › Emitir NF-e):
- **Importar venda:** traz os itens com o desconto de cada um, a taxa de entrega rateada (a nota bate centavo a centavo com a venda), a forma de pagamento e o cliente com o endereço do cadastro. O estoque **não** é baixado de novo, porque o caixa já baixou: a opção fica travada.
- **Venda que já tem nota não aceita outra.** Para trocar uma NFC-e por NF-e, é preciso cancelar a NFC-e primeiro.
- **Importar pré-venda:** quando a nota é autorizada, baixa o estoque uma vez só e registra a venda (canal NF-e, entra nos relatórios). A pré-venda sai da lista do caixa.
- **NF-e manual:** você escolhe se baixa o estoque e se registra a venda.
- **Desconto por item na NF-e e na NFC-e** (vDesc), com a base do ICMS, PIS, COFINS e IBS/CBS já descontada. A taxa de entrega vai em "outros". Antes, a taxa de entrega aparecia como troco na NFC-e.

**Caixa:** a pesquisa de vendas (função 98) ganhou os botões Recibo e Emitir NFC-e, que transforma a venda não fiscal em NFC-e da mesma venda, sem baixar o estoque de novo.

**MDF-e a partir das NF-e** (Notas fiscais › MDF-e › Novo MDF-e a partir das NF-e, ou o botão Emitir MDF-e na nota):
- O que entra sozinho:
  - carregamento: município, UF e CEP da loja;
  - descarga: municípios dos destinatários, cada um com as suas notas;
  - **percurso:** os estados no caminho, pelo menor caminho entre as divisas (dá para ajustar se a rota for outra);
  - valor da carga, peso bruto (pelo peso do cadastro do produto), produto predominante e NCM.
- Você escolhe só o veículo, os reboques e o motorista.
- Nota que já está num manifesto ativo não aparece para outro. Notas para estados diferentes geram um aviso: é um MDF-e por estado de descarga.
- O MDF-e manual continua disponível.

**Recibo:** recibo de venda, NFC-e e NF-e com o valor por extenso, os dados da loja e o rodapé K'INFOR. A regra do valor por extenso fica em `js/calculos.js` e é a mesma na 2kStore e na 2Kcloud.

Valide em homologação antes de produção: o MDF-e e os campos novos da NF-e (vDesc, vOutro, prodPred, infPercurso) seguem o manual do ACBrMonitor e foram testados no simulador.

## 0.24.0 · 2Kcloud (matriz e filiais) · 2K Service 1.4.0

**2Kcloud** (pasta `cloud`, roda na VPS): o painel da rede de lojas, no celular ou no computador.
- **Painel:** receita, vendas, ticket, itens, lucro bruto, descontos, canceladas e caixas abertos de todas as lojas ou de uma. Tocando na receita ou nas vendas, aparece cada loja. Também mostra formas de pagamento e receita por dia e por hora.
- **Lojas:** online ou offline, último contato, versão do 2K Service, caixas ligados, conferência, token de cada loja e fuso horário.
- **Usuários:** dono (vê tudo) ou usuário com permissões por menu e lojas vinculadas. Gerente vê só a loja dele.
- **Relatórios:**
  - vendas e cupons, com reimpressão do cupom, recibo e nota;
  - resumo de caixa por abertura e por operador (formas, sangria, suprimento, diferença);
  - vendedores e comissão;
  - vendas por cliente e quem comprou um produto;
  - estoque por loja e estoque mínimo, e o mesmo produto em todas as lojas;
  - curva ABC de vendas, de lucro, de quantidade e de forma de pagamento, vendas por loja e por hora;
  - notas fiscais com XML, chave, QR Code, segunda via e recibo.
  
  Tudo exporta para planilha.
- **A matriz manda para as lojas:**
  - reajuste de preço em massa, com prévia, arredondamento ,90/,99 e desfazer;
  - promoções com início e fim (o caixa troca o preço sozinho, mesmo sem internet);
  - cadastro de produto com categoria, ou só os preços;
  - transferência de estoque: sai da origem na hora, fica em trânsito e entra no destino quando a loja confere, com a diferença registrada;
  - pré-venda que cai no caixa da loja (puxar venda salva).
  
  A tela Envios às lojas mostra o que já foi aplicado.
- **Relatório fiel ao caixa:** as regras de cálculo ficam num arquivo só, `js/calculos.js`, usado pela retaguarda, pelo 2K Service e pela Cloud. A loja manda os totais de cada dia; se a Cloud tiver outro número, pede o dia de novo e a loja reenvia tudo. Cada tela mostra "Conferido com o caixa das lojas" ou o que ainda está chegando, e até quando os dados foram recebidos.
- **Marca e suporte:** logomarca animada, robô K'INFOR (pode ser desligado em Minha conta), versão, telefone, site e propaganda. Erros de uso explicam como corrigir; falha do sistema mostra o código, o botão Copiar erro e o envio ao suporte. A K'INFOR vê todos os erros em Erros do sistema.
- **Segurança:** senha com scrypt, sessão guardada só como hash, token da loja guardado só como hash, limite de tentativas, CSP sem script de fora, auditoria das ações e backup diário às 3h (14 dias).
- **Instalação:** `cloud/deploy/instalar-cloud.sh`, que pode rodar na mesma VPS do 2Kclick, na porta interna 3700.

**2kStore e 2K Service**
- **Correção de horário nos relatórios:** a venda das 21h às 23h59 (horário de Fortaleza) caía no dia seguinte em alguns relatórios, porque o dia era lido em UTC. Agora dia e hora seguem o fuso da loja em relatórios de gestão, vendas do dia no caixa, pesquisa de vendas, NFC-e pendentes e contas de mesa e delivery.
- **2K Service 1.4.0:** ligação com a Cloud em Integrações › 2K Service › 2Kcloud (endereço, token, Testar, Enviar agora). O envio segue a ordem da base central e só avança depois de a Cloud confirmar; os saldos de estoque vão à parte.

## 0.23.0 · Ligação completa com o 2Kclick (cardápio digital K'INFOR) · 2K Service 1.3.0

O 2Kclick entra no 2K Service como mais um canal de pedidos (como iFood e 99Food), nos dois sentidos, pela API de integração v1 do 2Kclick.

**Pedidos (2Kclick → 2kStore)**
- Chegam em Pedidos online e no quadro de Delivery com cliente, CPF/CNPJ da nota, endereço, itens com o **código do produto**, tamanho, meio a meio (½ Calabresa + ½ Frango), adicionais com preço, observação, pagamento com troco, cupom, fidelidade e agendamento.
- **Sem perder e sem duplicar:** o serviço lê os eventos do 2Kclick por cursor e só avança depois de gravar o pedido aqui; com o serviço desligado, os pedidos esperam e chegam todos quando ele volta. Cada pedido é confirmado no 2Kclick com o código daqui (confirmar de novo não duplica).
- Ao aceitar, os itens vão para a **produção por setor e o KDS** pelo código do produto (pizza na Cozinha, bebida no Bar).
- **Status nos dois sentidos:** aceitar, pronto para retirar, saiu para entrega, entregue e recusar aqui (2KPDV, Pedidos online, quadro de Delivery) mudam o pedido no 2Kclick e o cliente recebe no WhatsApp. O que for mudado no painel do 2Kclick (aceite, saiu, recusa com motivo) aparece aqui. Na entrega, "pronto" da cozinha fica só aqui (no 2Kclick o próximo passo é "saiu").
- Pedidos online ganharam a ação **Entregue** (concluir), que o quadro de Delivery já usava para finalizar.

**Produtos (2kStore → 2Kclick)**
- **Vincular cardápio** (Serviço 2K › 2Kclick): cada item do cardápio do 2Kclick é ligado a um produto daqui pelo código, com sugestão automática pelo nome.
- **Preço e disponibilidade** do cadastro daqui vão sozinhos para o item vinculado (oferta vigente vale; produto inativo ou fora do delivery fica indisponível; opcional: estoque zerado deixa indisponível). Só o que mudou é enviado, num lote só; o 2Kclick guarda uma cópia do cardápio antes de cada mudança de preço. Itens com tamanhos mantêm o preço do 2Kclick.
- Botão **Mandar preços e disponibilidade agora** para a primeira carga.

**Configurar:** no 2Kclick, Painel › Integrações › Nova chave (permissões de pedidos e de cardápio). Aqui, Configurações › Serviço 2K › 2Kclick: endereço, chave, ativar e Testar conexão. A chave fica só no serviço (a tela mostra ••••). Preço e disponibilidade saem da base do servidor (rede de caixas ligada).

**Teste:** `node testes/t_2kclick.js` sobe o 2Kclick e o 2K Service de verdade e confere 35 pontos (vínculo, preço, disponibilidade, histórico, pedido completo, produção por setor, status nos dois sentidos, recusa com motivo, serviço desligado e nenhum pedido duplicado).

## 0.22.0 · Comprovante do art. 79, atestado técnico e pacote para o INPI

- **Comprovante de Registro de Ponto do Trabalhador** com todos os itens do art. 79 da Portaria 671: título, NSR, empregador (nome, CNPJ/CPF e CNO/CAEPF), local da prestação do serviço (endereço da loja), trabalhador (nome e CPF), data e hora, número de registro no INPI e hash SHA-256 completo da marcação. Lançamento manual sai como "Registro de lançamento manual", porque não é marcação do registrador.
- **Atestado Técnico e Termo de Responsabilidade** (art. 89), no modelo publicado pelo Ministério do Trabalho em gov.br: Pessoas › Ponto › Arquivos fiscais do ponto › **Atestado técnico (PDF)**. Sai uma página para o REP-P e outra para o programa de tratamento (PTRP), com a empresa destinatária, os dados da K'INFOR e os dois signatários (responsável legal e responsável técnico, nome e CPF, configurados em "Dados do registro e do desenvolvedor"). Sem o número do INPI sai com a marca **MINUTA · NÃO ASSINAR**. A assinatura é do e-CPF de cada signatário, em PDF com assinatura PAdES.
- **CNO/CAEPF** da loja (Configurações › Loja › Documentos fiscais): vai para o cabeçalho do AFD, o registro 01 do AEJ e o comprovante.
- **Pacote para o INPI** (pasta `inpi/`): `gerar-pacote-inpi.bat` junta o código-fonte num .zip e gera o resumo SHA-512 e SHA-256 para o formulário e-Software. Passo a passo do registro em `inpi/LEIA-ME.md`.

**O que ainda falta para o 2kStore ser REP-P (e o atestado poder ser assinado)**
1. **Registro no INPI** concluído.
2. **Registro do ponto no servidor:** a Portaria define o REP-P como programa executado em servidor dedicado ou em nuvem. Hoje o NSR e o hash são gerados no computador onde a batida é feita; o passo seguinte é levar isso para o 2K Service (servidor da loja), com o celular e a retaguarda como coletores (relógio com horas, minutos e segundos na tela).
3. **Comprovante disponível ao trabalhador** após cada marcação e para baixar as marcações das últimas 48 horas, em PDF assinado (PAdES) com o certificado da K'INFOR. Precisa da assinatura feita pelo servidor da K'INFOR, para o certificado não ficar no cliente.

Assinar o atestado antes disso é declarar algo que ainda não é verdade: a Portaria e o próprio modelo lembram das consequências legais.

Testes: `testes/t_ponto_arquivos.py` passou a conferir os itens do comprovante e o atestado.

## 0.21.0 · AFD e AEJ do ponto (Portaria 671/2021)

Em **Pessoas › Ponto › Arquivos fiscais do ponto** (quem configura o sistema): escolha o período e gere os arquivos que a fiscalização do trabalho pode pedir. Os leiautes seguem os documentos publicados pelo Ministério do Trabalho em gov.br (`js/ponto-arquivos.js`).

- **AFD (Arquivo Fonte de Dados), leiaute 004:** cabeçalho (tipo 1, com CRC-16/KERMIT), uma linha por marcação do relógio (tipo 7: NSR, data e hora, CPF em 12 posições, gravação, coletor "02" navegador, on-line e hash SHA-256 encadeado), trailer (tipo 9) e a linha `ASSINATURA_DIGITAL_EM_ARQUIVO_P7S`. Nome: `AFD` + número do INPI + CNPJ + `REP_P`. Texto ISO 8859-1, linhas com CR LF.
- **AEJ (Arquivo Eletrônico de Jornada), leiaute 002:** registros 01 (empregador), 02 (REP-P), 03 (funcionários), 04 (horário contratual da escala), 05 (marcações: originais "O", incluídas à mão "I" com motivo, desconsideradas "D" com motivo), 07 (faltas e movimentos diários do banco de horas), 08 (programa e desenvolvedor) e 99 (contagens), separados por `|`.
- **Dados do registro e do desenvolvedor:** número do INPI e CNPJ, razão social e e-mail da K'INFOR (já preenchidos). Sem o número do INPI, os arquivos saem com `SEM_REGISTRO_INPI` no nome: servem só para conferência.
- **Assinatura:** pasta `ponto-assinatura/`. Arraste o .txt para o `assinar-ponto.bat` no computador da K'INFOR: gera o `.p7s` destacado (CAdES-BES, SHA-256) com o certificado ICP-Brasil da K'INFOR. O certificado do desenvolvedor não vai para o computador do cliente.

**Mudanças no ponto**
- O NSR agora conta **só as batidas do relógio**, com o hash no formato do registro tipo 7. O lançamento manual ganhou numeração própria (M1, M2…), com hash próprio, e vai só para o AEJ. Na primeira abertura da tela, as batidas da 0.20.0 são renumeradas nesse modelo.
- A batida passa a guardar a hora local (antes, uma batida perto da meia-noite podia cair no dia seguinte).
- Dia com **falta lançada** sai do banco de horas: a falta é descontada no pagamento, não no banco.

**Limite honesto**
- A Portaria não diz como juntar os campos para o hash do tipo 7 nem se o hexadecimal é maiúsculo ou minúsculo. Foi usado o caminho natural: SHA-256 das posições 001-073 do registro seguidas do hash anterior, em minúsculas. Confirme com um validador de AFD antes do primeiro uso oficial.
- Os registros tipo 2 (empresa), 4 (ajuste de relógio), 5 (empregados) e 6 (eventos) não são gerados, e o registro 06 do AEJ (matrícula do eSocial) também não.
- O script de assinatura não rodou num Windows real: assine um arquivo de teste e confira no Verificador de Conformidade do ITI.
- Continua faltando o **registro do programa no INPI** e o **atestado técnico** assinado: sem eles o 2kStore não é REP-P.

Teste novo: `testes/t_ponto_arquivos.py` (confere posições, CRC, hash encadeado e contagens em Python, sem usar o código do sistema).

## 0.20.0 · Fiscal (CC-e, inutilização, contingência) e ponto com banco de horas

Trazido do ERP Karnox, só o que a 2kStore ainda não tinha.

**Notas fiscais** (`js/fiscal-eventos.js`, botões novos em Notas fiscais › Emissão)
- **NFC-e em contingência offline:** se a SEFAZ não responde (retorno 108/109 ou falha de comunicação no ACBr), a NFC-e sai na hora com `tpEmis=9`, mesmo número, e o DANFC-e de contingência é impresso pelo ACBr. A venda não trava. A cada 5 minutos o sistema tenta transmitir sozinho; também dá para transmitir pelo botão **Transmitir contingência** ou pela função **206** do caixa. A tela avisa quantas faltam e o prazo de 24 h. Pode ser desligada em Configuração fiscal (a nota volta a ficar "pendente").
- **Carta de correção (CC-e)** da NF-e: de 15 a 1000 caracteres, sequência até 20, com aviso do que a CC-e não pode corrigir. Cada nova carta substitui a anterior (o texto anterior já vem preenchido).
- **Inutilizar números:** por modelo, série e faixa, com justificativa. Recusa número já usado e, se a faixa passar do próximo número, a numeração continua depois dela.
- **Reimprimir DANFE** pelo ACBr.
- Relatório novo: **Inutilizações e cartas de correção**.
- Ponte ACBr: ações `cce`, `criar` (`NFe.CriarNFe`), `enviarXml` (`NFe.EnviarNFe`) e `imprimir` (`NFe.ImprimirDANFE`). O simulador entende todas e simula a SEFAZ fora do ar com o arquivo `2kstore-sefaz-fora.flag` na pasta temporária (ou `MOCK_SEFAZ=fora`).

**Ponto** (Pessoas › Ponto)
- Cada batida recebe **NSR** e um **código SHA-256 ligado à batida anterior**. **Conferir integridade** mostra batida apagada ou alterada por fora. As batidas antigas recebem NSR na primeira abertura da tela.
- A batida nunca é apagada: o gerente **desconsidera** com justificativa e ela continua visível, riscada.
- **Comprovante** de cada batida (bobina de 80 mm), sob demanda ou automático ao registrar.
- **Abonar o dia** (feriado, atestado, folga): o dia sai das horas previstas.
- **Banco de horas:** saldo do mês = trabalhado − previsto pela escala (dias da semana da escala; até 10 min de diferença no dia não contam). **Fechar o mês** grava previsto, trabalhado, saldo e acumulado, e bloqueia alterações; só o último mês fechado pode ser reaberto. Não fecha com jornada aberta.
- **Exportar marcações (CSV)** com NSR e código. Relatório novo: **Banco de horas**.

**Limite honesto**
- Os comandos novos do ACBrMonitor foram escritos pela documentação e testados só no simulador. Valide contingência, CC-e e inutilização em homologação antes de usar em produção.
- O ponto é **controle interno**. Para valer como ponto eletrônico oficial (REP-P, Portaria 671/2021) faltam o registro do programa no INPI, o atestado técnico assinado e os arquivos AFD/AEJ no leiaute oficial, assinados (CAdES), além do comprovante em PDF assinado (PAdES). Use um só computador para registrar o ponto: o NSR é sequencial por computador.
- Feriados não entram sozinhos no banco de horas: abone o dia.

Testes novos: `testes/t_fiscal_eventos.py` e `testes/t_ponto.py`.

## 0.19.0 · Instalador com Firebird 5

- **`instalador/`**: um só `2kStore-Setup.exe` (Inno Setup) para **Servidor** e **Estação de caixa**. Passo a passo em `instalador/LEIA-ME.md`.
- **Servidor:** instala Node.js e o **Firebird 5 numa instância própria** (`C:\KINFOR\Firebird5`, serviço `FirebirdServer2kStore`, porta 3050 ou a próxima livre). O Firebird do sistema antigo continua funcionando. Cria o banco `2KSTORE.FDB` com senhas geradas na hora e guardadas só para administradores. Também deixa o 2K Service ligando com o Windows, o backup diário com `gbak` (15 dias), o firewall liberado só para a rede local, os atalhos e o resumo em `INSTALACAO.txt`.
- **Estação:** Node.js, pontes do ACBr e do TEF ligando com o Windows, e atalhos que já abrem conectados ao servidor (IP e token informados no Setup).
- **Sem internet no cliente:** `scripts/baixar-terceiros.ps1` deixa Node.js, Firebird e o driver dentro do instalador.
- **2K Service 1.2.0 · espelho no Firebird** (`servico-2k/lib/firebird.js`): cada mudança aceita vai para as tabelas `DIARIO` (histórico em ordem) e `REGISTROS` (retrato atual). Se o Firebird cair, as mudanças esperam na fila e seguem quando ele voltar. Na primeira ligação, o banco é completado com todo o diário. O estado aparece em `/status` (campo `firebird`).
- **Limite honesto:** os scripts de instalação ainda não rodaram num Windows real (aqui não há Windows). Faça a primeira instalação num computador de teste. O espelho foi testado com um driver simulado; o teste com o Firebird de verdade é nessa primeira instalação.

Teste novo: `testes/t_firebird_espelho.js`.

## 0.18.0 · Pedidos do iFood e da 99Food direto na cozinha

- Quando o pedido da plataforma é **aceito** (no caixa ou aceito automaticamente pela plataforma), ele vai sozinho para a produção: imprime no setor e aparece no KDS como **"iFood #1234"** / **"99Food #5678"** (ou "iFood Retirada"), com o nome do cliente, os adicionais ("1x Bacon") e a observação.
- **Vínculo com o produto:** pelo **código externo** cadastrado no portal da plataforma (use o mesmo código do produto na 2kStore) ou, se não houver, pelo **nome igual**. Produto vinculado segue os setores dele (refrigerante sem setor não vai para a cozinha). Item **sem vínculo** vai para o setor "Cozinha" (ou o primeiro setor) com o aviso "(produto não vinculado no cadastro)", para nada se perder.
- **Volta para a plataforma:** quando a cozinha toca **Iniciar** no KDS, a plataforma recebe "em preparo"; quando **todos os setores** do pedido marcam **Pronto**, a plataforma recebe "pronto" (o entregador/cliente é avisado pelo app dela). Se a plataforma recusar, o pedido fica com alerta no caixa.
- **Cancelado pela plataforma** depois de aceito: sai "CANCELADO" no setor e aparece em vermelho no KDS.
- Pedido que ainda não foi aceito **não** vai para a cozinha.
- **Limite honesto:** testado só com as plataformas simuladas (`mock/mock-plataformas.js`), como o resto das integrações. Confira na primeira semana se os códigos externos dos produtos no portal batem com os da 2kStore.

Teste novo: `testes/t_online.js`.

## 0.17.0 · Aviso de pedido pronto no celular do garçom

- Quando a cozinha/bar toca **Pronto** no KDS, o celular do garçom (`http://IP-DO-SERVIDOR:3636/m`) mostra o botão **🍽 N prontos**, vibra e toca um aviso. O botão fica vermelho e pulsando quando há pedido **do próprio garçom** (quem lançou o item).
- Opção **Avisar só os meus pedidos** (ligada por padrão): o garçom vê todos os prontos, mas só é alertado pelos dele e pelos que não têm garçom definido.
- **Prontos para servir** (no início do app e no botão): mesa/comanda, setor, itens com observação e minutos desde que ficou pronto; os do garçom aparecem primeiro. **Servido** tira o pedido do KDS (marca como entregue).
- **Caixa:** delivery ou retirada pronto aparece como aviso no caixa ("Pronto para entregar: Delivery 34"), com som se o bipe estiver ligado em Serviço 2K.
- O celular consulta a cada 5 segundos (funciona em qualquer navegador de celular, sem instalar nada). Com a tela do celular apagada o navegador pode pausar a consulta; ao acender, os avisos chegam.

Teste novo: `testes/t_pronto.py`.

## 0.16.0 · Produção por setor e KDS

Tudo o que é lançado em **mesa, comanda e delivery** (no caixa, no celular do garçom ou na retaguarda) passa pelo 2K Service e é separado pelos **setores de produção** do produto (Cozinha, Bar, Chapa…). Produto sem setor (refrigerante de geladeira, por exemplo) não gera produção.

- **Impressão por setor** (`servico-2k/lib/producao.js`): a comanda sai na impressora do setor, com letra grande para o setor e a mesa/comanda/delivery, quantidade, item, observação, garçom e hora. Itens lançados juntos saem num papel só. Item **cancelado** depois de impresso sai como "CANCELADO".
  - Impressora de rede (térmica Ethernet): cadastro de Impressoras, tipo *Rede (IP)*, destino `192.168.0.50:9100`. Funciona com o serviço em qualquer sistema.
  - USB: compartilhe a impressora no Windows e use o nome do compartilhamento no destino (tipo *SPOOL* ou *USB*). Serial: tipo *Serial (COM)* e destino `COM3`.
  - No setor, o campo impressora recebe o **nome do cadastro de Impressoras** (ou direto `IP:porta`). Vazio = o setor usa só o KDS.
  - Impressora desligada ou sem papel: o ticket fica marcado no KDS ("não imprimiu") e o serviço tenta de novo a cada 30 s. Botão 🖨 reimprime.
- **KDS** (tela da cozinha/bar): `http://IP-DO-SERVIDOR:3636/kds`. Colunas Novos, Em preparo e Prontos; toque no ticket para avançar (Iniciar → Pronto → Entregue), ↩ volta uma etapa. Tempo em minutos com cor (amarelo a partir de 10, vermelho a partir de 20; ajuste com `?amarelo=8&vermelho=15`). Som de pedido novo, tela cheia e um setor por tela (ou todos). Atualiza na hora.
- Quando um ticket fica **pronto**, o serviço publica `producao.pronto` no barramento (o garçom e o caixa são avisados a partir da 0.17.0).
- **Retaguarda › Configurações › Serviço 2K › Produção por setor e KDS**: link do KDS de cada setor (abrir/copiar) e **Testar impressora** do setor.
- Ao ligar a primeira vez com dados antigos, nada do histórico é reimpresso. Reenvio de um mesmo item (queda de rede) não imprime de novo.
- **Precisa da rede de caixas ligada** (2K Service). Caixa sozinho, sem serviço, não imprime produção.
- **Limite honesto:** testado com impressora de rede simulada e no navegador; impressão USB/compartilhada e serial só funciona com o serviço no Windows e precisa ser validada na impressora do cliente. Pedidos do iFood/99Food entram na produção ao serem aceitos (0.18.0).

Teste novo: `testes/t_kds.py`.

## 0.15.0 · Balança, Mercado Pago Point e arquitetura local + web

**Como o sistema se divide (decisão desta versão)**
- **Na loja (local, não depende de internet):** 2K Service + base de dados + ponte do ACBr + ponte TEF. Aqui ficam emissão de NFC-e/NF-e/NFS-e/MDF-e, impressoras, balança, gaveta e cartão.
- **Desktop:** 2KPDV e retaguarda no computador do caixa, com os periféricos ligados nele.
- **Web e celular na rede da loja:** comanda do garçom, mesas, delivery, KDS e painel de chamadas. Mandam o pedido ao 2K Service, que imprime e emite; o celular não precisa saber imprimir nem ter certificado.
- **Nuvem (VPS):** licenças, backup, painel do dono, cardápio digital e pedidos das plataformas.

**Balança** (`js/balanca.js`)
- Leitura do peso por dois caminhos: **Ponte ACBr** (recomendado; a balança fica configurada no ACBrMonitor e a ponte usa `BAL.LePeso`) ou **porta serial do navegador** (a porta escolhida fica lembrada).
- Entende peso estável, **instável** (tenta de novo até 3 vezes), negativo, sobrecarga e falta de resposta, com mensagem do que fazer.
- **Etiqueta de balança no caixa:** código que começa com 2 lança o produto direto, sem pedir peso. Usa o "Tamanho do código de balança" (4 a 6) e o "Cálculo do total da balança" (preço total ou peso) de Configurações › Ponto de venda › PDV › Periféricos; confere o dígito verificador e avisa se nenhum produto usa o código.
- **Tela de diagnóstico** (F12 › 30): método, modelo, porta e velocidade; *Testar leitura*, *Peso ao vivo*, resposta crua e teste de etiqueta.
- **Simuladores:** `MOCK_PESO` no `mock-acbr.js` e `ponte-acbr/simulador-balanca.js` para testar porta serial com com0com.
- **Limite honesto:** no modo "preço total", o peso sai com 3 casas e o total do item pode diferir 1 centavo da etiqueta.

**Mercado Pago Point** (`ponte-tef/mppoint.js`) — modo `mppoint` na ponte TEF: cobra na maquininha Point pela API de Orders, acompanha até aprovar/recusar, estorna ao desfazer/cancelar e não cobra duas vezes se a requisição for repetida (chave de idempotência). O PDV usa do mesmo jeito que o SiTef (forma de pagamento com *Pagamento integrado*). Testado só no simulador `mock-mppoint.js`.

Teste novo: `testes/t_bal.py`.

Ficam para a próxima: Pix na Point e comanda/PDV no celular com o token da retaguarda.

## 0.14.0
- **Publicar no GitHub sem complicação:** `publicar-github.bat` (Windows) ou `publicar-github.sh`. Dê dois cliques: guarda as mudanças, e na primeira vez cria o repositório privado e envia (pede usuário e token); nas próximas só envia. A autoria sai sempre como Gleison Forte.
- **PDV:** a barra PDV / Mesa / Comanda / Delivery agora tem faixa própria na base da tela e não sobe mais sobre o total nem sobre os botões.
- **Mesa, comanda e delivery:** três visuais à escolha, **Cards**, **Balões** e **Lista**, no botão "Visual" da barra (ou em Aparência do PDV). A escolha fica salva por tela, neste computador.
- **Retaguarda (Configurações > Aparência e sistema):** 15 paletas de cor (antes 6), 5 organizações dos botões do Início (mosaico, cartões, compacto, lista e balões) e formato dos cantos. Cor, organização e cantos se combinam livremente.
- **Contrato e manuais:** visitas de segunda a sexta em horário comercial; visita por problema de equipamento é cobrada (R$ 80 cliente, R$ 160 avulso), por problema do sistema não; fim de semana e feriado só em extrema urgência, podendo ser cobrada; suporte remoto todos os dias, 07h às 23h40.
- Teste novo: `testes/t_vis.py` (PDV) e `testes/t_tema.py` (retaguarda).

## 0.13.0 · OS, NFS-e, Entrega, implantação por módulos, KPixel, backup em nuvem, relatórios e treinamento

- **Central de erros** (Ctrl+Shift+E, função 86 do caixa): todo erro do sistema é gravado com módulo e versão e pode ser copiado para colar no suporte. Erro de uso (campo faltando, valor errado) mostra **como corrigir** em vez de virar "bug" (`ErroOperacao` em `js/nucleo.js`). O 2K Service e as páginas do celular/painel também copiam o erro.
- **Ordem de serviço e orçamento** (`js/os.js`): entrada do aparelho, laudo, itens (serviço e peça do estoque), orçamento por WhatsApp/impressão, aprovação, faturamento em venda (baixa de peças e contas a receber), garantia e termo.
- **NFS-e** (`js/nfse.js`): modo portal (espelho para digitar no emissor da prefeitura/nacional) ou ACBr (ponte `nfseEmitir`/`nfseCancelar`). **Limite honesto:** o layout do INI varia por município/provedor e só foi testado contra o mock; precisa de homologação por cidade.
- **Entrega** (`js/entrega.js`) para o varejo (mercadinho, loja de roupa, armarinho): código de confirmação de 4 números, falha com motivo, cobrança na entrega com acerto do entregador, romaneio e aviso por WhatsApp. O **Delivery** continua sendo o módulo do restaurante.
- **Implantação por módulos e licença** (`js/catalogo-modulos.js`, `js/licenca.js`, `js/implantacao.js`): o implantador marca o que o cliente usa; o que não for marcado some do menu, dos hubs, do caixa e dos relatórios. A licença é um código assinado (ECDSA P-256). **Limite honesto:** roda no navegador, então quem editar o código consegue burlar; serve para controle comercial, não é cofre.
- **KPixel** (pasta `kpixel/`, antigo gerador de licença): cadastro de clientes, planos com a tabela de valores da K'INFOR (implantação, mensalidade fiscal/não fiscal, estação extra, TEF, plano anual), código de licença, **contrato automático** com os dados da K'INFOR e do cliente e **assinatura por link** (`kpixel-servidor/`, zero dependências): o cliente abre o link no celular, lê, desenha a assinatura e aceita; ficam registrados data, hora, IP, aparelho e a impressão digital SHA-256 do texto (assinatura eletrônica simples, Lei 14.063/2020). O contrato é um modelo: revise com um advogado.
- **Backup em nuvem** (`js/backup.js`): 2 por dia no horário comercial (11:30 e 17:30, configuráveis) enviados ao servidor KPixel com token do cliente; na instalação de PC vazio o sistema oferece restaurar da nuvem e lista os backups. Só roda com o computador ligado, o sistema aberto e internet.
- **Painel de chamadas**: escolha de voz (automática, feminina, masculina, suave, locutor, ou uma voz pelo nome), velocidade e volume.
- **Relatórios** (`js/relatorios-servicos.js`): 10 de OS, 9 de NF-e/NFC-e e 5 de NFS-e, com gráficos (barras, linha e pizza) na tela, no PDF e na impressão. **Todo relatório e impresso sai com o rodapé K'INFOR**: logomarca, mascote, telefones, site, Instagram, slogan e versão do sistema.
- **Treinamento**: pasta `manuais/` (manual do usuário, manual técnico, slides, checklist e vídeos) e tela **Ajuda e treinamento** no sistema.
- **Correções**: janelas do PDV não fechavam ao cancelar (desfazer TEF estava no lugar errado); funções do caixa duplicadas renumeradas (201–205); `abrirForm` passa a orientar erros de uso.
- **Valores de referência do portfólio K'INFOR** (editáveis no KPixel): implantação R$ 550 (não fiscal) / R$ 850 (fiscal); mensal R$ 140 / R$ 160 (1 servidor + 1 estação), estação extra R$ 20; TEF R$ 120 (1ª maquineta) + R$ 40 por extra; anual R$ 1.580 / R$ 1.880; visita R$ 80 (cliente) / R$ 160 (avulso). Suporte remoto 07h–23h40 todos os dias; visitas em horário comercial.
