# Testes automatizados (Playwright + Python)

Rodam o sistema de verdade num navegador, com serviços simulados. Não fazem parte do que vai para o cliente.

| Arquivo | O que cobre | Precisa de |
|---|---|---|
| t_os.py | OS, orçamento, faturar, NFS-e (ACBr simulado), Entrega, filtro de implantação | mock-acbr (porta 3439) + ponte-acbr (3539) |
| t_rel.py | 24 relatórios de OS, notas fiscais e NFS-e; PDFs com gráfico e rodapé | — |
| t_kp.py | KPixel: planos, contrato, assinatura por link, nuvem | kpixel-servidor (3837, `KPIXEL_DADOS=/tmp/kp`) |
| t_bk.py | Backup em nuvem e restauração em PC vazio | kpixel-servidor |
| t_impl.py | Licença assinada, implantação por módulos, erros | — (chave privada em /mnt/user-data/outputs) |
| t_cham.py | Painel de chamadas, mídia, controle remoto | 2K Service (3643, `SERVICO_PASTA=/tmp/t6s`) |
| t_salao.py | Mesas, comandas, delivery, mobile | 2K Service (3641, `SERVICO_PASTA=/tmp/t5s`) |
| t_tef.py | TEF (aprovada, negada, desfazer) | ponte-tef + mock-tef, ambos com `TEF_REQ=/tmp/tef/req TEF_RESP=/tmp/tef/resp` |
| t_kds.py | Produção por setor e KDS (chegada em tempo real, etapas, cancelamento, filtro por setor) | 2K Service (3699, `SERVICO_PASTA=/tmp/tk`) |
| t_pronto.py | Aviso de pronto no celular do garçom (só os meus, lista, Servido) | 2K Service (3698, `SERVICO_PASTA=/tmp/tp`) |
| t_online.js (node) | iFood/99Food na produção: aceite, preparo/pronto devolvidos à plataforma, sem vínculo, cancelamento | mock-plataformas (3939) + 2K Service (3697, `SERVICO_PASTA=/tmp/po/srv`) |
| t_2kclick.js (node) | Ligação com o 2Kclick: vínculo, preço e disponibilidade para o cardápio, pedido completo, produção por setor, status nos dois sentidos, serviço desligado sem perder nem duplicar | sobe o 2Kclick (`KCLICK_DIR`, padrão `../2kclick`) e o 2K Service sozinho |
| t_cloud.js (node) | 2Kcloud com dois 2K Service reais: lojas, relatórios no fuso da loja, conferência e reenvio do dia, comissão, caixa, clientes, notas, reajuste e desfazer, promoção, transferência, produto e pré-venda, permissões | — |
| cloud_demo.js (node) | Sobe uma Cloud de demonstração com 3 lojas e uma semana de vendas (`node testes/cloud_demo.js 3799`, dono@demo.com / demo-1234) | — |
| t_firebird_espelho.js (node) | Espelho no Firebird com driver simulado: completar pelo diário, ordem, fila com o banco fora | — |
| t_kstore_fdb.py | Leitura direta do .FDB do KStore (duas lojas) e importação | `KSTORE_FDB_A` e `KSTORE_FDB_B` (cópias de banco, fora do repositório); opcional `KSTORE_FDB_COMANDAS` |
| t_rp_backup.py | Leitura do backup do RP Food (PostgreSQL) e importação | `RP_BACKUP` (opcionais `RP_CUSTOM`, `RP_RUIM`; cópias fora do repositório) |
| t_cardapio.py | Pizza por tamanho, happy hour e dias de venda: regras, cadastro, caixa, salão, garçom no celular e migração do RP | — (opcional `RP_BACKUP`) |
| t_historico.py | Histórico de vendas do sistema antigo: envio pela migração, importação no 2K Service (confere com o banco), resumo e consultas | `KSTORE_FDB` (opcional `RP_BACKUP`); sobe o 2K Service na 3686 |
| t_fechamento_pendentes.py | Fechamento com atendimentos pendentes (bloquear ou avisar) e cancelamentos por módulo em todas as saídas | — |
| t_contabilidade.py | Pacote fiscal do mês para a contabilidade (pastas, XML, relatórios), envio automático uma vez por mês, CPF/CNPJ e nome na NFC-e | — |
| t_pdv_envio.py | Modo fiscal do caixa (F6 oculto), transformar venda em NFC-e/NF-e, NF-e no caixa, impressão sempre/perguntar/não, comprovante ao cliente (PDF + XML) | mock-acbr (3459) + ponte (3559) |
| t_pdv_teclas.py | Função pelo número com barra (98/), letras de atalho, botões por modo fiscal, quantidade × código, KG/M digitado, peso de balança (permitir, senha, só balança) | — |
| t_pdv_fidelidade.py | Tara (automática, tecla T, tela e cupom), fidelidade (cashback, N compras), vale-troca usado como pagamento, devolução pela forma, comprovante do fiado com saldo anterior, telas da retaguarda | — |
| t_pdv_seguranca.py | Tela de bloqueio (senha, gerente, automática), sangria (saldo visível ou não, motivo, comprovante), limite (avisar/bloquear), retorno de troco, fundo de caixa (obrigatório, soma), relatório de sangrias | — |
| t_cupom_opcoes.py | Desconto, acréscimo, tara e observação saem ou não no cupom do cliente | — |
| t_mesa_transf.py | Motivo na transferência e junção, histórico embaixo do produto, comprovantes de transferência, junção e cancelamento, retaguarda | — |
| t_migracao.py | Migração por planilha: xlsx com abas, CSV Windows, atualizar/pular, erros, modelo | — |
| t_bal.py | Balança: protocolo, códigos do ACBrBAL, peso pela ponte, etiqueta no PDV, diagnóstico | mock-acbr (3449) + ponte-acbr (3549) |
| t_fiscal_eventos.py | NFC-e em contingência (SEFAZ fora e de volta), CC-e, inutilização, botões e relatório | mock-acbr (`ACBR_PORTA=3459`) + ponte-acbr (`ACBR_PORTA=3459 PONTE_PORTA=3559`) |
| t_nfe_mdfe.py | NF-e importando venda (sem baixa dupla) e pré-venda (baixa uma vez, registra venda), desconto e taxa de entrega na nota, MDF-e montado pelas notas (descarga, percurso, valor, peso), recibo por extenso | mock-acbr (`ACBR_PORTA=3469`) + ponte-acbr (`ACBR_PORTA=3469 PONTE_PORTA=3569`) |
| t_auditoria.py | Auditoria (preço, desconto, cancelado, fiado, sangria, fechamento, reabertura, alteração), permissões por cargo, liberação do gerente, reabrir caixa, alterar venda com histórico, avisos do 2K Service por Telegram simulado | — (sobe o 2K Service na 3689 e um Telegram falso na 3988) |
| t_taxas.py | Taxa por forma e por parcela, Pix com taxa, crédito loja parcelado, relatórios com e sem taxa e agenda de recebíveis | — |
| t_entrada.py | Entrada de nota: vínculo manual, fracionado (caixa × unidades, pacote → maços), valor unitário editado, frete no custo, markup/margem com arredondamento, atacado, foto/marca pelo código de barras e vínculo lembrado na nota seguinte | — |
| t_mesa_servico.js | Pedido da mesa pelo QR do 2Kclick entra na conta da mesa (produto vinculado, sabores, obs.), não duplica, e "pronto"/"servido" voltam ao 2Kclick | — (2Kclick falso embutido) |
| t_taxa_servico.py | Taxa de serviço da mesa/comanda: percentual das Configurações da mesa, tela da conta, tirar com motivo e permissão (auditoria), fechar no caixa, desconto, cupom, NFC-e (outras despesas), conta do QR sem taxa | — |
| t_fechamento.py | Couvert artístico por pessoa (masc./fem.), relatórios de taxa de serviço e couvert (por garçom, por conta, retiradas) e a conferência do fechamento de caixa (5 modelos, seções escolhidas, vias, imprimir/perguntar/não) | — |
| t_avisos_doc.js | Fechamento de caixa enviado aos administradores pelo 2K Service: Telegram (mensagem + arquivos), WhatsApp (upload + documento), e-mail com anexos, canal sem configuração e fila de reenvio | — (servidor falso embutido) |
| t_mobile_perm.js | Garçom no celular: permissões do cargo, cancelar item com motivo (auditado) e transferir mesa | — |
| t_distribuicao.py | Radar de NF-e: ciência, XML completo, entrada da nota, contas a pagar, foto/NCM/marca pelo código de barras (Cosmos simulado) | mock-acbr (`ACBR_PORTA=3479`) + ponte-acbr (`ACBR_PORTA=3479 PONTE_PORTA=3579`); sobe o 2K Service (3687) e o Cosmos falso (3986) |
| t_ponto.py | Ponto: NSR e hash, desconsiderar, integridade, abono, banco de horas e fechamento | — |
| t_metricas.py | Fundação da Política Padrão: contadores persistidos da instalação (P23) e usuário zero de suporte oculto e separado do admin da loja (P20) — login, gestão de usuários e desbloqueio do PDV | — |
| t_ponto_arquivos.py | AFD e AEJ da Portaria 671: posições, CRC-16, hash encadeado, contagens e assinatura (conferidos em Python) | — |

Ajuste os caminhos `/mnt/user-data/outputs/...` para a pasta onde o projeto está. Os testes da 0.20.0 recebem a pasta como argumento: `python3 testes/t_ponto.py C:/2kstore`.
