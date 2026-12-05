'use strict';
// Módulos 0.5.0: Configurações, Vendas, Financeiro, Estoque, Notas fiscais e Pessoas.
// Telas de lista usam o motor de cadastros; as janelas de configuração, permissões e consultas têm motor próprio, abaixo.

Object.assign(ic, {
 impressora:svg('M7 8V3h10v5 M7 17H4v-7h16v7h-3 M7 14h10v7H7z'),
 balanca:svg('M12 4v16 M7 20h10 M4 8h16 M6 8l-3 7a3 3 0 006 0z M18 8l-3 7a3 3 0 006 0z'),
 veiculo:svg('M2 7h11v9H2z M13 10h4l3 3v3h-7z M6 19a1.5 1.5 0 100-3 1.5 1.5 0 000 3z M17 19a1.5 1.5 0 100-3 1.5 1.5 0 000 3z'),
 mensagem:svg('M4 5h16v11H9l-5 4z'),
 promocao:svg('M3 12V4h8l10 10-8 8z M7.5 8.5h.01'),
 processo:svg('M5 5h5v5H5z M14 14h5v5h-5z M10 7.5h4a2 2 0 012 2V14'),
 chave:svg('M14 10a4 4 0 11-3.5 6L3 20v-3l2-2h2v-2h2l1.500-1.500A4 4 0 0114 10z'),
 pos:svg('M7 3h10v18H7z M9.500 6h5 M9.500 10h.01 M12 10h.01 M14.500 10h.01 M9.500 13h.01 M12 13h.01 M14.500 13h.01'),
 relogio:svg('M12 21a9 9 0 100-18 9 9 0 000 18z M12 7v5l3 2'),
 estrela:svg('M12 3l2.700 5.600 6.100.9-4.400 4.300 1 6.100L12 17l-5.400 2.900 1-6.100L3.200 9.500l6.100-.9z'),
 grafico:svg('M4 20V4 M4 20h16 M8 16v-4 M12 16V8 M16 16v-6'),
 conta:svg('M3 7h18v12H3z M3 11h18 M7 15h3'),
 escala:svg('M4 5h16v15H4z M4 10h16 M8 3v4 M16 3v4'),
 caminhao:svg('M2 7h11v9H2z M13 10h4l3 3v3h-7z')
});

// ---------- cadastros novos (mesmo motor dos cadastros de produtos) ----------
const tx = (n, r, o = {}) => ({n, r, t:'texto', max:80, ...o});
const nu = (n, r, o = {}) => ({n, r, t:'num', min:0, max:999999, padrao:0, ...o});
const it = (n, r, o = {}) => ({n, r, t:'int', min:0, max:9999, padrao:0, ...o});
const ck = (n, r, padrao = false, o = {}) => ({n, r, t:'chk', padrao, ...o});
const se = (n, r, op, o = {}) => ({n, r, t:'sel', op:op.map(x => Array.isArray(x) ? x : [x, x]), padrao:(Array.isArray(op[0]) ? op[0][0] : op[0]), ...o});
const da = (n, r, o = {}) => ({n, r, t:'data', ...o});
const ar = (n, r, o = {}) => ({n, r, t:'area', ...o});
const UFS = 'AC AL AP AM BA CE DF ES GO MA MT MS MG PA PB PR PE PI RJ RN RS RO RR SC SP SE TO'.split(' ');
const PAI = {};
PAI.cfg = [['Configurações', '#configuracoes']];
PAI.pv = [...PAI.cfg, ['Ponto de venda', '#configuracoes/ponto-de-venda']];
PAI.pdv = [...PAI.pv, ['PDV', '#configuracoes/pdv']];
PAI.perif = [...PAI.cfg, ['Periféricos', '#configuracoes/perifericos']];
PAI.vendas = [['Vendas', '#vendas']];
PAI.entrega = [...PAI.vendas, ['Entrega', '#vendas/entrega']];
PAI.fin = [['Financeiro', '#financeiro']];
PAI.nf = [['Notas fiscais', '#notas-fiscais']];
PAI.pes = [['Pessoas', '#pessoas']];
const endereco = aba => [tx('cep', 'CEP', {max:9, digitos:true, aba}), tx('endereco', 'Endereço', {max:80, aba}), tx('numero', 'Número', {max:10, aba}), tx('complemento', 'Complemento', {max:40, aba}), tx('bairro', 'Bairro', {max:40, aba}),
 se('uf', 'Estado', UFS, {padrao:'CE', aba}), tx('cidade', 'Cidade', {max:50, aba})];
const comAba = (aba, lista) => lista.map(c => ({...c, aba}));

Object.assign(cadastros, {
 impressoras:{slug:'impressoras', titulo:'Impressoras', singular:'impressora', icone:'impressora', modulo:'configuracoes', pai:PAI.perif, autoCodigo:true,
  campos:[tx('nome', 'Nome da impressora', {obrig:true, unico:true}), se('tipo', 'Tipo de conexão', ['SPOOL (Windows)', 'Rede (IP)', 'Serial (COM)', 'USB', 'Arquivo']),
   se('impressao', 'Impressão', ['Texto', 'Gráfica']), tx('modelo', 'Modelo (ex.: Epson TM-T20, Bematech MP-4200)', {max:40}), tx('destino', 'Nome no Windows, IP:porta ou COM', {max:60}),
   it('colunas', 'Colunas', {padrao:48, min:20, max:80}), it('espacoLinhas', 'Espaço entre linhas', {padrao:0, max:50}), it('buffer', 'Buffer (bytes)', {padrao:0, max:65535}),
   it('linhasEntreCupons', 'Linhas entre cupons', {padrao:4, max:30}), se('codificacao', 'Codificação', ['850', '1252', '437', 'UTF-8']), se('bobina', 'Bobina (mm)', ['80', '76', '65', '58']),
   it('margemEsq', 'Margem esquerda', {max:50}), it('margemDir', 'Margem direita', {max:50}), ck('corte', 'Guilhotina (corte automático)', true), ck('padrao', 'Impressora padrão do caixa', false)],
  colunas:['codigo', 'nome', 'tipo', 'modelo', 'padrao']},
 cartazes:{slug:'cartazes', titulo:'Cartazes', singular:'modelo de cartaz', icone:'promocao', modulo:'configuracoes', pai:PAI.cfg, autoCodigo:true,
  campos:[tx('nome', 'Nome do modelo', {obrig:true, unico:true}), se('modelo', 'Tipo', ['Oferta', 'Atacado', 'Atacado e varejo']), tx('titulo', 'Título (ex.: OFERTA)', {max:30}),
   se('cor', 'Cor do fundo', ['Vermelho', 'Amarelo', 'Azul', 'Verde', 'Preto']), se('tamanho', 'Papel', ['A4', 'A5'])],
  colunas:['codigo', 'nome', 'modelo', 'tamanho']},
 veiculos:{slug:'veiculos', titulo:'Veículos', singular:'veículo', icone:'veiculo', modulo:'configuracoes', pai:PAI.cfg, autoCodigo:true,
  campos:[tx('descricao', 'Descrição', {obrig:true, max:60}), tx('placa', 'Placa', {max:8, maiusculo:true, unico:true})], colunas:['codigo', 'descricao', 'placa']},
 mensagens:{slug:'mensagens', titulo:'Mensagens', singular:'mensagem', icone:'mensagem', modulo:'configuracoes', pai:PAI.cfg, autoCodigo:true,
  aviso:'Use {cliente}, {pedido}, {total} e {loja} no texto; o sistema troca pelos dados reais ao enviar.',
  campos:[tx('nome', 'Nome da mensagem', {obrig:true, unico:true}), se('tipo', 'Quando enviar', ['Pedido recebido', 'Pedido em preparo', 'Saiu para entrega', 'Pedido entregue', 'Aniversário', 'Promoção', 'Outra']), ar('texto', 'Texto', {max:500, obrig:true})],
  colunas:['codigo', 'nome', 'tipo']},
 promocoes:{slug:'promocao-programada', titulo:'Promoção programada', singular:'promoção', icone:'promocao', modulo:'configuracoes', pai:PAI.cfg, autoCodigo:true,
  campos:[tx('nome', 'Nome da promoção', {obrig:true, unico:true}), da('inicio', 'Início'), da('fim', 'Fim'), nu('descontoPct', 'Desconto (%)', {max:100}),
   se('aplica', 'Aplicar em', ['Todos os produtos', 'Uma categoria', 'Produtos escolhidos']), ck('ativo', 'Ativa', true)],
  colunas:['codigo', 'nome', 'inicio', 'fim', 'descontoPct', 'ativo']},
 processos:{slug:'processos', titulo:'Processos', singular:'processo', icone:'processo', modulo:'configuracoes', pai:PAI.cfg, autoCodigo:true,
  aviso:'Etapas que o pedido percorre (ex.: Recebido, Em preparo, Pronto, Entregue).',
  campos:[tx('nome', 'Nome da etapa', {obrig:true}), se('tipo', 'Tipo', ['Início', 'Etapa', 'Entrega', 'Fim']), it('ordem', 'Posição', {min:1, padrao:1}),
   ck('delivery', 'Usa no delivery', true), ck('mesa', 'Usa na mesa', true), ck('comanda', 'Usa na comanda', true), ck('balcao', 'Usa no balcão', true)],
  colunas:['ordem', 'nome', 'tipo']},
 pontosVenda:{slug:'pontos-de-venda', titulo:'Pontos de venda', singular:'ponto de venda', icone:'pos', modulo:'configuracoes', pai:PAI.pv, autoCodigo:true,
  campos:[tx('nome', 'Nome (ex.: Caixa 1)', {obrig:true, unico:true, max:40}), tx('impressora', 'Impressora do caixa', {max:60}), ck('ativo', 'Ativo', true)], colunas:['codigo', 'nome', 'impressora', 'ativo']},
 atalhos:{slug:'atalhos', titulo:'Atalhos', singular:'atalho', icone:'config', modulo:'configuracoes', pai:PAI.pdv,
  campos:[tx('tecla', 'Tecla', {obrig:true, max:12, unico:true, maiusculo:true}), tx('acao', 'O que faz', {obrig:true, max:60})], colunas:['tecla', 'acao']},
 taras:{slug:'taras', titulo:'Taras', singular:'tara', icone:'balanca', modulo:'configuracoes', pai:PAI.pv, autoCodigo:true,
  campos:[tx('nome', 'Nome (ex.: Tigela 500 ml)', {obrig:true, unico:true, max:40}), it('pesoG', 'Peso da embalagem (g)', {max:5000, obrig:true}), ck('automatica', 'Tara automática: já vem marcada em toda pesagem'), ck('ativo', 'Ativa', true)], colunas:['codigo', 'nome', 'pesoG', 'automatica']},
 observacoes:{slug:'observacoes', titulo:'Observações', singular:'observação', icone:'mensagem', modulo:'configuracoes', pai:PAI.pv, autoCodigo:true,
  aviso:'Observações rápidas que o caixa ou o garçom escolhem no item (ex.: sem cebola, bem passado).',
  campos:[tx('texto', 'Observação', {obrig:true, unico:true, max:60})], colunas:['codigo', 'texto']},
 pos:{slug:'pos', titulo:'P.O.S', singular:'maquininha (P.O.S)', icone:'pos', modulo:'vendas', pai:PAI.vendas, autoCodigo:true,
  campos:[tx('descricao', 'Descrição', {obrig:true, unico:true, max:50}), se('adquirente', 'Adquirente', ['Cielo', 'Rede', 'Stone', 'PagSeguro', 'Getnet', 'Mercado Pago', 'SumUp', 'Outra']), tx('serie', 'Número de série', {max:30})],
  colunas:['codigo', 'descricao', 'adquirente', 'serie']},
 formasPagamento:{slug:'formas-de-pagamento', titulo:'Formas de pagamento', singular:'forma de pagamento', icone:'financeiro', modulo:'vendas', pai:PAI.vendas, autoCodigo:true,
  campos:[tx('descricao', 'Descrição', {obrig:true, unico:true, max:40, maiusculo:true}), ck('ativa', 'Ativa', true),
   se('tipo', 'Tipo de pagamento', ['Dinheiro', 'Cartão de crédito', 'Cartão de débito', 'Vale refeição', 'Vale alimentação', 'Crédito loja', 'Cheque', 'PIX', 'Outros']), ck('integrado', 'Pagamento integrado (maquininha ou PIX automático)', false),
   se('modalidade', 'Modalidade de pagamento', ['À vista', 'A prazo']), nu('acrescimo', 'Acréscimo (%)', {max:100}), nu('desconto', 'Desconto (%)', {max:100}), nu('pontoSangria', 'Ponto de sangria (R$)', {max:9999999}),
   ck('troco', 'Permite troco', true), ck('sangria', 'Permite sangria', true), ck('fundo', 'Permite fundo de caixa', true), ck('geraReceber', 'Gera conta a receber', false), ck('abrirGaveta', 'Abrir gaveta', true),
   ck('alertarSangria', 'Alertar ao atingir o ponto de sangria', false), ck('travarSangria', 'Travar venda ao atingir o ponto de sangria', false),
   // Pix: QR Code com o valor na tela do caixa (chave da loja) e, se ligado, confirmação automática pelo banco (2K Service).
   ...comAba('Pix', [se('pixTipo', 'Tipo da chave Pix', ['CNPJ', 'CPF', 'Celular', 'E-mail', 'Chave aleatória']), tx('pixChave', 'Chave Pix da loja', {max:77}), tx('pixNome', 'Nome do recebedor (como está no banco)', {max:25}), tx('pixCidade', 'Cidade do recebedor', {max:15}),
    ck('pixAuto', 'Confirmar pelo banco (2K Service › Pix); sem isso o operador confirma com Enter', false)]),
   // Taxas e recebimento (opcional): base da conciliação com e sem taxa e da agenda de recebíveis.
   ...comAba('Taxas e recebimento', [nu('taxaPct', 'Taxa por venda (%) · débito, Pix, crédito à vista', {max:100}), {n:'taxaFixa', r:'Taxa fixa por venda (R$)', t:'din', padrao:0}, it('prazoDias', 'Dias para o dinheiro cair (0 = na hora)', {max:365, padrao:0}),
    it('parcelasMax', 'Parcelas no máximo (crédito ou crédito loja)', {max:24, padrao:1}), tx('taxasParcelas', 'Taxa por número de parcelas (%) · ex.: 2=4,59; 3=5,29; 6=7,9; 12=11,9', {max:200}),
    ck('recebeParcelado', 'Recebe parcela a parcela (uma a cada 30 dias); desmarcado = recebe tudo no prazo (antecipado)', false), it('intervaloParcelas', 'Dias entre as parcelas (crédito loja)', {max:120, padrao:30}), tx('contaDestino', 'Conta onde o dinheiro cai (banco, maquininha)', {max:40})])],
  colunas:['codigo', 'descricao', 'tipo', 'ativa'],
  validar(d) { const e = {}; if (d.taxasParcelas && !/^\s*(\d{1,2}\s*=\s*\d+([.,]\d+)?\s*[;\s]*)+$/.test(d.taxasParcelas)) e.taxasParcelas = 'Use o formato 2=4,59; 3=5,29 (parcelas=taxa).'; if (d.parcelasMax < 1) d.parcelasMax = 1; return e; }},
 zonasEntrega:{slug:'zonas-de-entrega', titulo:'Zonas de entrega', singular:'zona de entrega', icone:'local', modulo:'vendas', pai:PAI.entrega, autoCodigo:true,
  campos:[tx('descricao', 'Descrição (bairro ou região)', {obrig:true, unico:true, max:60}), nu('taxa', 'Taxa de entrega (R$)', {max:9999})], colunas:['codigo', 'descricao', 'taxa']},
 especies:{slug:'especies', titulo:'Espécies', singular:'espécie', icone:'notas', modulo:'financeiro', pai:PAI.fin, autoCodigo:true,
  campos:[tx('descricao', 'Descrição', {obrig:true, unico:true, max:40}), ck('pagar', 'Usa em contas a pagar', true), ck('receber', 'Usa em contas a receber', true)], colunas:['codigo', 'descricao', 'pagar', 'receber']},
 planosPagamento:{slug:'plano-de-pagamento', titulo:'Plano de pagamento', singular:'plano de pagamento', icone:'escala', modulo:'financeiro', pai:PAI.fin, autoCodigo:true,
  campos:[tx('descricao', 'Descrição (ex.: 30/60/90)', {obrig:true, unico:true, max:40}), ck('ativo', 'Ativo', true), nu('entradaMin', 'Entrada mínima (%)', {max:100}),
   it('parcelas', 'Parcelas', {min:1, max:120, padrao:1, obrig:true}), it('primeiraDias', 'Primeira parcela em (dias)', {max:365}), it('intervalo', 'Intervalo entre parcelas (dias)', {max:365, padrao:30})],
  colunas:['codigo', 'descricao', 'parcelas', 'intervalo', 'ativo']},
 contasCorrentes:{slug:'conta-corrente', titulo:'Conta corrente', singular:'conta corrente', icone:'conta', modulo:'financeiro', pai:PAI.fin, autoCodigo:true,
  campos:[tx('descricao', 'Descrição', {obrig:true, unico:true, max:50}), se('tipo', 'Tipo', ['Caixa', 'Banco', 'Carteira digital'])], colunas:['codigo', 'descricao', 'tipo']},
 tiposContaPagar:{slug:'tipo-de-contas-a-pagar', titulo:'Tipos de conta a pagar', singular:'tipo de conta a pagar', icone:'financeiro', modulo:'financeiro', pai:PAI.fin, autoCodigo:true,
  campos:[tx('descricao', 'Descrição', {obrig:true, unico:true, max:50, maiusculo:true})], colunas:['codigo', 'descricao']},
 operacoesNfe:{slug:'operacoes-de-nfe', titulo:'Operações de NFe', singular:'operação de NFe', icone:'notas', modulo:'notas-fiscais', pai:PAI.nf, autoCodigo:true,
  campos:[tx('descricao', 'Descrição', {obrig:true, unico:true, max:60}), se('tipo', 'Tipo', ['Entrada', 'Saída']), se('finalidade', 'Finalidade', ['Normal', 'Complementar', 'Ajuste', 'Devolução']),
   tx('cfop', 'CFOP', {max:4, digitos:true}), ck('estoque', 'Atualizar estoque', true), ck('custos', 'Atualizar custos', true)], colunas:['codigo', 'descricao', 'tipo', 'finalidade', 'cfop']},
 seriesFiscais:{slug:'series', titulo:'Séries NF-e e MDF-e', singular:'série', icone:'notas', modulo:'notas-fiscais', pai:PAI.nf, autoCodigo:true,
  campos:[se('documento', 'Documento', ['NF-e', 'NFC-e', 'MDF-e']), it('serie', 'Série', {min:1, max:999, padrao:1, obrig:true}), it('ultimo', 'Último número emitido', {max:999999999})], colunas:['codigo', 'documento', 'serie', 'ultimo']},
 funcionarios:{slug:'funcionarios', titulo:'Funcionários', singular:'funcionário', icone:'pessoas', modulo:'pessoas', pai:PAI.pes, autoCodigo:true,
  campos:[...comAba('Geral', [tx('nome', 'Nome', {obrig:true, max:80, maiusculo:true}), tx('apelido', 'Apelido', {max:30, maiusculo:true}), ck('ativo', 'Ativo', true), ck('vendedor', 'Vendedor', false), ck('entregador', 'Entregador', false)]), ...endereco('Geral'),
   ...comAba('Geral', [tx('telefone', 'Telefone / WhatsApp', {max:16, digitos:true}), tx('telegram', 'Telegram ID', {max:30}), tx('email', 'E-mail', {max:80})]),
   ...comAba('Pessoal', [tx('cpf', 'CPF', {max:11, digitos:true}), tx('rg', 'RG', {max:20}), tx('cnh', 'CNH', {max:15}), tx('mae', 'Nome da mãe', {max:80}), tx('pai', 'Nome do pai', {max:80}), da('nascimento', 'Data de nascimento')]),
   ...comAba('Outros', [tx('escala', 'Escala de trabalho', {max:50}), nu('comissao', 'Comissão (%)', {max:100}), nu('descMax', 'Desconto máximo na venda (%)', {max:100}), tx('cargo', 'Cargo', {max:40}), tx('pin', 'Senha do KStore Mobile (garçom)', {max:12, digitos:true}), se('chamadaPerm', 'Painel de chamadas (celular/web)', [['', 'Sem acesso'], ['chamar', 'Só chamar / marcar atendido'], ['emitir', 'Chamar e emitir senhas'], ['total', 'Acesso total']]), tx('chamadaDestino', 'Destino fixo do usuário (ex.: Sala 01)', {max:30}), da('admissao', 'Data de admissão'), da('demissao', 'Data de demissão')])],
  colunas:['codigo', 'nome', 'apelido', 'telefone', 'ativo']},
 fornecedores:{slug:'fornecedores', titulo:'Fornecedores', singular:'fornecedor', icone:'pessoas', modulo:'pessoas', pai:PAI.pes, autoCodigo:true,
  campos:[...comAba('Geral', [tx('nome', 'Nome', {obrig:true, max:80}), ck('juridica', 'Pessoa jurídica', false)]), ...endereco('Geral'), ...comAba('Geral', [tx('contato1', 'Contato 1', {max:16}), tx('contato2', 'Contato 2', {max:16}), tx('email', 'E-mail', {max:80})]),
   ...comAba('Pessoal', [tx('cpf', 'CPF ou CNPJ', {max:14, digitos:true}), tx('rg', 'RG ou Inscrição Estadual', {max:20})])],
  colunas:['codigo', 'nome', 'contato1']},
 // Clientes (tabela "pessoas", a mesma do delivery, da OS e do destinatário da NF-e).
 pessoas:{slug:'clientes', titulo:'Clientes', singular:'cliente', icone:'pessoas', modulo:'pessoas', pai:PAI.pes, autoCodigo:true,
  campos:[...comAba('Geral', [tx('nome', 'Nome ou razão social', {obrig:true, max:80}), tx('fantasia', 'Nome fantasia', {max:60}), ck('juridica', 'Pessoa jurídica (CNPJ)', false), tx('cpf', 'CPF ou CNPJ', {max:14, digitos:true}),
    tx('rg', 'RG', {max:20}), tx('ie', 'Inscrição estadual (se contribuinte)', {max:14, digitos:true}), da('nascimento', 'Nascimento / fundação'), tx('tel1', 'Celular / WhatsApp', {max:16, digitos:true}), tx('telefone', 'Telefone', {max:16, digitos:true}), tx('email', 'E-mail', {max:80})]),
   ...endereco('Endereço'), ...comAba('Endereço', [tx('ibge', 'Código IBGE do município (NF-e)', {max:7, digitos:true}), tx('referencia', 'Ponto de referência', {max:80})]),
   ...comAba('Crédito', [{n:'limiteCredito', r:'Limite de crédito (venda a prazo)', t:'din', padrao:0}, it('prazoDias', 'Prazo padrão (dias)', {max:365, padrao:30}), ck('bloqueado', 'Bloqueado para venda a prazo', false), ar('obs', 'Observações', {max:500}), ck('cliente', 'É cliente', true), ck('ativo', 'Ativo', true)])],
  colunas:['codigo', 'nome', 'cpf', 'tel1', 'cidade'],
  validar(d, reg, outros) {
   const doc = soDigitos(d.cpf), e = {};
   if (doc && doc.length !== (d.juridica ? 14 : 11)) e.cpf = d.juridica ? 'O CNPJ tem 14 números.' : 'O CPF tem 11 números.';
   else if (doc && !(d.juridica ? validaCnpj(doc) : validaCpf(doc))) e.cpf = (d.juridica ? 'CNPJ' : 'CPF') + ' inválido: confira os números.';
   else if (doc && outros.some(x => soDigitos(x.cpf || x.documento) === doc)) e.cpf = 'Já existe um cliente com este documento.';
   if (d.ibge && d.ibge.length !== 7) e.ibge = 'O código IBGE tem 7 números.';
   if (d.email && !/^\S+@\S+\.\S+$/.test(d.email)) e.email = 'E-mail inválido.';
   return e;
  }},
 filiais:{slug:'filiais', titulo:'Filiais', singular:'filial', icone:'local', modulo:'pessoas', pai:PAI.pes, autoCodigo:true,
  campos:[tx('nome', 'Nome', {obrig:true, unico:true, max:60}), tx('cnpj', 'CNPJ', {max:14, digitos:true}), tx('telefone', 'Telefone', {max:16}), tx('endereco', 'Endereço', {max:100})], colunas:['codigo', 'nome', 'telefone']},
 escalas:{slug:'escalas', titulo:'Escalas', singular:'escala de trabalho', icone:'escala', modulo:'pessoas', pai:PAI.pes, autoCodigo:true,
  campos:[tx('descricao', 'Descrição', {obrig:true, unico:true, max:50}), it('tolAtraso', 'Tolerância de atraso (min)', {padrao:5, max:60}), it('tolSaida', 'Tolerância de saída antecipada (min)', {padrao:5, max:60}), it('tolExtra', 'Tolerância de hora extra (min)', {padrao:5, max:60}),
   tx('entrada1', 'Entrada (hh:mm)', {max:5, padrao:'08:00'}), tx('saida1', 'Saída (hh:mm)', {max:5, padrao:'12:00'}), tx('entrada2', '2ª entrada (hh:mm)', {max:5}), tx('saida2', '2ª saída (hh:mm)', {max:5}),
   ck('seg', 'Segunda', true), ck('ter', 'Terça', true), ck('qua', 'Quarta', true), ck('qui', 'Quinta', true), ck('sex', 'Sexta', true), ck('sab', 'Sábado', false), ck('dom', 'Domingo', false)],
  colunas:['codigo', 'descricao', 'entrada1', 'saida1']},
 cargos:{slug:'cargos', titulo:'Cargos', singular:'cargo', icone:'chave', modulo:'pessoas', pai:PAI.pes, autoCodigo:true,
  campos:[tx('nome', 'Nome do cargo', {obrig:true, unico:true, max:40})], colunas:['codigo', 'nome']}
});
for (const k of ['impressoras', 'cartazes', 'veiculos', 'mensagens', 'promocoes', 'processos', 'pontosVenda', 'atalhos', 'taras', 'observacoes', 'pos', 'formasPagamento', 'zonasEntrega', 'especies', 'planosPagamento', 'contasCorrentes', 'tiposContaPagar', 'operacoesNfe', 'seriesFiscais', 'funcionarios', 'fornecedores', 'filiais', 'escalas', 'cargos'])
 cadastros[k].ordem = 100;

function semearModulos() {
 const grava = (nome, lista) => { const t = tabela(nome); if (!armazem.existe(t.chave)) t.substituir(lista.map((x, i) => ({ativo:true, ativa:true, codigo:String(i + 1), ...x, id:nome + '-' + (i + 1), criadoEm:new Date().toISOString(), versao:1}))); };
 grava('formasPagamento', ['DINHEIRO', 'CARTAO DE CREDITO', 'CARTAO DE DEBITO', 'VALE REFEIÇÃO', 'VALE ALIMENTAÇÃO', 'CRÉDITO LOJA', 'CHEQUE', 'PIX'].map((d, i) => ({descricao:d,
  tipo:['Dinheiro', 'Cartão de crédito', 'Cartão de débito', 'Vale refeição', 'Vale alimentação', 'Crédito loja', 'Cheque', 'PIX'][i], modalidade:i === 0 || i === 7 ? 'À vista' : 'A prazo', troco:i === 0, sangria:i === 0, fundo:i === 0, abrirGaveta:i === 0})));
 grava('tiposContaPagar', ['ENERGIA ELETRICA', 'AGUA/ESGOTO', 'ALUGUEL', 'COMBUSTIVEL'].map(descricao => ({descricao})));
 grava('cargos', ['Diretoria', 'Operador de caixa', 'Operador de CPD', 'Fiscal de loja', 'Gerente'].map(nome => ({nome})));
 grava('pontosVenda', [{nome:'Caixa 1', impressora:''}]);
 grava('contasCorrentes', [{descricao:'Caixa interno', tipo:'Caixa'}]);
 grava('especies', [{descricao:'Boleto', pagar:true, receber:true}, {descricao:'Duplicata', pagar:true, receber:true}]);
 grava('atalhos', [['F1', 'Ajuda'], ['F2', 'Pesquisar produto'], ['F3', 'Identificar cliente'], ['F4', 'Cancelar item'], ['F5', 'Cancelar venda'], ['F6', 'Desconto'], ['F7', 'Sangria'], ['F8', 'Fundo de caixa'], ['F9', 'Reimprimir cupom'], ['F10', 'Fechar venda'], ['F12', 'Fechar o caixa']].map(([tecla, acao]) => ({tecla, acao})));
 grava('processos', [['Recebido', 'Início'], ['Em preparo', 'Etapa'], ['Pronto', 'Etapa'], ['Saiu para entrega', 'Entrega'], ['Finalizado', 'Fim']].map(([nome, tipo], i) => ({nome, tipo, ordem:i + 1, delivery:true, mesa:true, comanda:true, balcao:true})));
}

// ---------- janelas de configuração (valores em 2kstore.cfg.<id>) ----------
const cfgLer = id => armazem.ler('2kstore.cfg.' + id, {});
const CF = {
 chk:(n, r, p = false) => ({n, r, t:'chk', p}), num:(n, r, p = 0, o = {}) => ({n, r, t:'num', p, min:0, max:999999, ...o}),
 txt:(n, r, p = '', o = {}) => ({n, r, t:'txt', p, ...o}), sel:(n, r, op, p) => ({n, r, t:'sel', op, p:p ?? (typeof op === 'function' ? '' : (Array.isArray(op[0]) ? op[0][0] : op[0]))}),
 area:(n, r, p = '') => ({n, r, t:'area', p}), img:(n, r) => ({n, r, t:'img', p:''}), secreto:(n, r) => ({n, r, t:'secreto', p:''})
};
const impressorasOp = () => [['', '(nenhuma)'], ...tabela('impressoras').todos().map(i => [i.nome, i.nome])];
const camposObrig = [CF.chk('obrigNome', 'Nome', true), CF.chk('obrigTelefone', 'Telefone'), CF.chk('obrigCpf', 'CPF ou CNPJ'), CF.chk('obrigEndereco', 'Endereço'), CF.chk('obrigEmail', 'E-mail')];
const camposObrigTabs = [['Cliente', 'cli'], ['Fornecedor', 'for'], ['Funcionário', 'fun']].map(([n, k]) => ({n, campos:camposObrig.map(c => ({...c, n:k + c.n}))}));
const cfgSpecs = {
 pdv:{titulo:'Configurações do PDV', tabs:[
  {n:'Geral', campos:[CF.chk('pedirVendedor', 'Solicitar vendedor'), CF.chk('pedirCliente', 'Solicitar cliente'), CF.chk('senhaOperador', 'Pedir senha do operador', true), CF.chk('biometria', 'Usar biometria do operador'),
   CF.num('tentativas', 'Tentativas de senha antes de bloquear', 3, {max:10}), CF.chk('atacadoGeral', 'Preço de atacado por quantidade geral'), CF.num('qtdMinAtacado', 'Quantidade mínima para atacado', 0, {max:99999}),
   CF.sel('telaCliente', 'Tela do cliente', ['Nenhuma', 'Segundo monitor', 'Tablet'])]},
  {n:'Cupom', campos:[CF.chk('imprimirCupom', 'Imprimir cupom', true), CF.chk('perguntarCpf', 'Perguntar CPF/CNPJ e nome do cliente ao emitir a NFC-e (F7). Desmarcado, só entra se o operador usar o F4'), CF.chk('viaCliente', 'Imprimir via do cliente'), CF.chk('detalharItens', 'Detalhar itens no cupom', true), CF.chk('cupDesconto', 'Mostrar os descontos no cupom do cliente', true), CF.chk('cupAcrescimo', 'Mostrar os acréscimos e taxas no cupom do cliente', true), CF.chk('cupTara', 'Mostrar a tara no cupom do cliente', true), CF.chk('cupObs', 'Mostrar as observações dos itens no cupom do cliente', true), CF.area('rodape', 'Mensagem no rodapé do cupom')]},
  {n:'Quantidade e peso', campos:[CF.chk('qtdMultiplicar', 'Permitir quantidade × código no campo do código (ex.: 3*7891000) e a tecla Q', true),
   CF.sel('qtdFracionada', 'Quantidade digitada em produto de quilo ou metro (KG, M, L)', () => REGRAS_DIGITAR, 'permitir'), CF.sel('pesoDigitado', 'Peso digitado em produto de balança (o produto pode travar: "Só aceita peso da balança")', () => REGRAS_DIGITAR, 'permitir'),
   CF.chk('usarTara', 'Usar tara na pesagem (cadastro em Configurações › Ponto de venda › Taras; tecla T troca a tara do item)')]},
  {n:'Fiado', campos:[CF.sel('comprovanteFiado', 'Comprovante da venda a prazo para o cliente assinar (com o saldo anterior)', [['sempre', 'Imprimir sempre'], ['perguntar', 'Perguntar'], ['nao', 'Não imprimir']], 'sempre'), CF.num('viasFiado', 'Vias do comprovante (a assinada fica na loja)', 2, {min:1, max:3})]},
  {n:'Botões da tela', get campos() { return typeof BOTOES_PDV === 'undefined' ? [] : BOTOES_PDV.map(([k, t]) => CF.chk('btn_' + k, `${k} · ${t}`, BOTOES_PADRAO_PDV.includes(k))); }}, // lido ao abrir: os botões vêm do pdv.js
  {n:'Bloqueio e sangria', campos:[CF.chk('bloqueio', 'Usar a tela de bloqueio (F12 › 63 ou botão B)', true), CF.num('bloqueioMin', 'Bloquear sozinho depois de quantos minutos sem mexer (0 = nunca)', 0, {max:240}), CF.chk('bloqueioGerente', 'O gerente também pode desbloquear', true),
   CF.area('bloqueioMsg', 'Mensagens que passam na tela de bloqueio (uma por linha; as ofertas entram sozinhas)'),
   CF.chk('sangriaVerSaldo', 'Mostrar o dinheiro do caixa na sangria', true), CF.num('sangriaLimite', 'Pedir sangria quando o dinheiro do caixa chegar a (R$; 0 = desligado)', 0, {max:999999}),
   CF.sel('sangriaAcao', 'Ao chegar ao limite', [['avisar', 'Só avisar (e mandar o aviso ao dono)'], ['bloquear', 'Avisar e bloquear vendas novas até fazer a sangria']], 'avisar'), CF.num('sangriaVias', 'Vias do comprovante de sangria', 1, {min:1, max:3}),
   CF.txt('sangriaMotivos', 'Motivos sugeridos (separados por vírgula)', 'Guardar no cofre, Depósito no banco, Pagamento a fornecedor, Compra para a loja, Troco para outro caixa'),
   CF.chk('fundoObrigatorio', 'Fundo de caixa obrigatório na abertura'), CF.chk('fundoSoma', 'Fundo de caixa soma no saldo do caixa (desmarcado: o saldo e a conferência são sem o fundo)', true)]},
  {n:'Impressão e envio', campos:[CF.sel('modoFiscal', 'Emissão fiscal neste caixa', () => MODOS_FISCAIS, 'operador'), CF.sel('imp_cupom', 'Cupom não fiscal 80 mm (F6)', () => IMP_MODOS, 'tela'), CF.sel('imp_nfce', 'NFC-e (F7)', () => IMP_MODOS, 'tela'), CF.sel('imp_nfe', 'NF-e modelo 55 (F12 › 56)', () => IMP_MODOS, 'perguntar'),
   CF.sel('enviarCliente', 'Ao finalizar a venda, enviar o comprovante ao cliente (WhatsApp, e-mail ou Telegram)', [['nao', 'Não perguntar (envio manual em F12 › 58 ou na Pesquisa de vendas)'], ['perguntar', 'Perguntar em toda venda']], 'nao')]},
  {n:'Pesquisa', campos:[CF.chk('pesqDescricao', 'Pesquisar por descrição', true), CF.chk('pesqCodigo', 'Pesquisar por código', true), CF.chk('pesqBarras', 'Pesquisar por código de barras', true), CF.chk('pesqEstoque', 'Mostrar estoque na pesquisa'), CF.chk('pesqMaisVendidos', 'Mostrar os mais vendidos primeiro')]},
  {n:'Cancelamento', campos:[CF.chk('cancItemSenha', 'Pedir senha para cancelar item', true), CF.chk('cancVendaSenha', 'Pedir senha para cancelar venda', true), CF.chk('cancMotivo', 'Exigir motivo do cancelamento', true), CF.chk('cancImprimir', 'Imprimir comprovante de cancelamento')]},
  {n:'Fechamento', campos:[CF.chk('fechDescontoSenha', 'Pedir senha para dar desconto', true), CF.chk('fechTrocoMaior', 'Permitir troco maior que o total'), CF.chk('fechComprovante', 'Imprimir comprovante dos cartões', true), CF.chk('fechGaveta', 'Abrir gaveta ao fechar', true)]},
  {n:'Periféricos', campos:[CF.num('codBalanca', 'Tamanho do código de balança', 6, {max:13}), CF.sel('calcTotal', 'Cálculo do total da balança', ['Preço total', 'Peso × preço']), CF.num('digVerificador', 'Posição do dígito verificador (flag)', 2, {max:9}),
   CF.num('qtdMax', 'Quantidade máxima por item', 9999, {max:999999}), CF.num('descMax', 'Desconto máximo (%)', 50, {max:100}), CF.num('acrescMax', 'Acréscimo máximo (%)', 50, {max:100})]},
  {n:'Campos obrigatórios', sub:camposObrigTabs},
  {n:'Imagens', campos:[CF.img('logoCupom', 'Logo do cupom'), CF.img('fundoCaixa', 'Imagem de fundo do caixa')]}]},
 mesa:{titulo:'Configurações da mesa', tabs:[
  {n:'Geral', campos:[CF.sel('impPreFechamento', 'Impressora do pré-fechamento', impressorasOp), CF.chk('couvert', 'Cobrar couvert'), CF.num('couvertMasc', 'Couvert masculino (R$)', 8, {max:9999}), CF.num('couvertFem', 'Couvert feminino (R$)', 8, {max:9999}),
   CF.chk('taxaServico', 'Cobrar taxa de serviço', true), CF.num('taxaPct', 'Taxa de serviço (%)', 10, {max:100}), CF.chk('pedirGarcom', 'Exigir garçom ao abrir a mesa', true), CF.chk('transfMesa', 'Permitir transferir mesa', true)]},
  {n:'Imagens', campos:[CF.img('mapaSalao', 'Mapa do salão'), CF.img('logoPreFechamento', 'Logo do pré-fechamento')]}]},
 servidor:{titulo:'Configurações do servidor', tabs:[
  {n:'Geral', campos:[CF.txt('nomeLoja', 'Nome da loja no sistema'), CF.num('porta', 'Porta de comunicação com os caixas', 8080, {max:65535}), CF.chk('backupAuto', 'Backup automático ao fechar o dia', true), CF.num('diasLog', 'Guardar registro de erros por (dias)', 30, {max:365})]},
  {n:'Campos obrigatórios', sub:camposObrigTabs},
  {n:'Pré-venda', sub:[{n:'Geral', campos:[CF.chk('pvIdentificador', 'Exigir identificador', true), CF.chk('pvCliente', 'Exigir cliente'), CF.chk('pvVendedor', 'Exigir vendedor'), CF.num('pvValidade', 'Validade da pré-venda (dias)', 7, {max:365})]},
   {n:'Impressão', campos:[CF.sel('pvImpressora', 'Impressora', impressorasOp), CF.chk('pvImprimirAuto', 'Imprimir ao salvar'), CF.area('pvRodape', 'Mensagem no rodapé')]}]},
  {n:'KMessenger', sub:[{n:'Conexão', campos:[CF.chk('kmAtivo', 'Ativar KMessenger'), CF.txt('kmNumero', 'Número de WhatsApp da loja (com DDD)')]},
   {n:'Mensagens', campos:[CF.chk('kmPedido', 'Avisar o cliente do pedido recebido', true), CF.chk('kmSaiu', 'Avisar quando sair para entrega', true), CF.chk('kmEntregue', 'Avisar quando for entregue')]},
   {n:'Horários', campos:[CF.txt('kmInicio', 'Enviar a partir de (hh:mm)', '08:00'), CF.txt('kmFim', 'Enviar até (hh:mm)', '22:00')]},
   {n:'Avisos', campos:[CF.chk('kmAniversario', 'Parabenizar clientes aniversariantes'), CF.chk('kmAvaliacao', 'Pedir avaliação após a entrega')]}]},
  {n:'Integrações', sub:[{n:'API', campos:[CF.chk('apiAtiva', 'Ativar API'), CF.secreto('apiChave', 'Chave da API')]}, {n:'WooCommerce', campos:[CF.chk('wooAtivo', 'Ativar'), CF.txt('wooUrl', 'Endereço da loja'), CF.secreto('wooChave', 'Chave')]},
   {n:'Mais Delivery', campos:[CF.chk('maisAtivo', 'Ativar'), CF.secreto('maisChave', 'Chave')]}, {n:'B2 Food', campos:[CF.chk('b2Ativo', 'Ativar'), CF.secreto('b2Chave', 'Chave')]}, {n:'2kStore', campos:[CF.chk('kstAtivo', 'Ativar loja online 2kStore'), CF.txt('kstUrl', 'Endereço'), CF.secreto('kstChave', 'Chave')]}]}]},
 balanca:{titulo:'Configuração da balança', tabs:[
  {n:'Comunicação', campos:[CF.chk('monitorar', 'Monitorar a balança'), CF.sel('porta', 'Porta serial', Array.from({length:16}, (_, i) => 'COM' + (i + 1))),
   CF.sel('modelo', 'Modelo', ['Toledo Prix', 'Toledo MGV6', 'Filizola', 'Urano', 'Elgin', 'Outro']), CF.sel('velocidade', 'Velocidade (baud)', ['2400', '4800', '9600', '19200', '38400', '57600', '115200'], '9600'),
   CF.sel('bits', 'Bits de dados', ['5', '6', '7', '8'], '8'), CF.sel('paridade', 'Paridade', ['Nenhuma', 'Par', 'Ímpar', 'Marca', 'Espaço']), CF.sel('stop', 'Bits de parada', ['1', '1,5', '2']), CF.sel('fluxo', 'Controle de fluxo', ['Nenhum', 'XON/XOFF', 'Hardware'])]}]},
 loja:{titulo:'Loja', tabs:[
  {n:'Geral', campos:[CF.img('logo', 'Logo da loja'), CF.chk('juridica', 'Pessoa jurídica', true), CF.txt('razao', 'Razão social'), CF.txt('fantasia', 'Nome fantasia'), CF.txt('cep', 'CEP'), CF.txt('endereco', 'Endereço'), CF.txt('numero', 'Número'), CF.txt('complemento', 'Complemento'), CF.txt('bairro', 'Bairro'),
   CF.sel('uf', 'Estado', UFS, 'CE'), CF.txt('cidade', 'Cidade'), CF.txt('telefone', 'Telefone / WhatsApp'), CF.txt('email', 'E-mail')]},
  {n:'Pessoal', campos:[CF.txt('cnpj', 'CNPJ'), CF.txt('ie', 'Inscrição estadual'), CF.txt('im', 'Inscrição municipal (NFS-e)'), CF.txt('codMunicipio', 'Código IBGE do município (NFS-e)'), CF.sel('regime', 'Regime tributário', ['Simples Nacional', 'Simples Nacional - excesso de sublimite', 'Regime normal'])]},
  {n:'Documentos fiscais', campos:[CF.txt('certificado', 'Nome do certificado digital'), CF.txt('certificadoValidade', 'Validade do certificado (AAAA-MM-DD)'), CF.sel('cripto', 'Biblioteca de criptografia', ['WinCrypt', 'OpenSSL']), CF.sel('comunicacao', 'Biblioteca de comunicação', ['WinHttp', 'cURL', 'Indy']),
   CF.sel('xml', 'Biblioteca de XML', ['LibXml 2', 'MsXml']), CF.sel('ambiente', 'Ambiente de emissão', ['Produção', 'Homologação'], 'Homologação'), CF.sel('emissao', 'Tipo de emissão', ['Emissão normal', 'Contingência']), CF.txt('telFiscal', 'Telefone para envio de arquivos fiscais'),
   CF.txt('idCsc', 'ID do CSC'), CF.secreto('csc', 'CSC')]}]}
};
const dlgConfig = document.createElement('dialog');
dlgConfig.className = 'janela'; dlgConfig.id = 'dlgConfig';
document.body.append(dlgConfig);
const br2 = v => Number(v || 0).toLocaleString('pt-BR', {minimumFractionDigits:2, maximumFractionDigits:2});
// Máscara de documento conforme a quantidade de números: até 11 vira CPF (000.000.000-00), acima vira CNPJ (00.000.000/0000-00).
function mascaraCpfCnpj(v) {
 const d = soDigitos(v).slice(0, 14);
 if (d.length <= 11) return d.replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d{1,2})$/, '$1-$2');
 return d.replace(/(\d{2})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1.$2').replace(/(\d{3})(\d)/, '$1/$2').replace(/(\d{4})(\d{1,2})$/, '$1-$2');
}
function campoCfg(c, v) {
 const nome = `name="${c.n}"`;
 if (c.t === 'chk') return `<label class="chave"><input type="checkbox" ${nome} ${v ? 'checked' : ''}><span class="trilho"></span>${esc(c.r)}</label>`;
 if (c.t === 'num') return `<label>${esc(c.r)}<input ${nome} inputmode="decimal" autocomplete="off" value="${esc(/R\$|%/.test(c.r) ? br2(v) : Number(v || 0).toLocaleString('pt-BR', {maximumFractionDigits:2, useGrouping:false}))}"><small class="erro" data-e="${c.n}"></small></label>`;
 if (c.t === 'sel') return `<label>${esc(c.r)}<select ${nome}>${(typeof c.op === 'function' ? c.op() : c.op).map(o => { const [a, b] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(a)}" ${a === v ? 'selected' : ''}>${esc(b)}</option>`; }).join('')}</select></label>`;
 if (c.t === 'area') return `<label class="larga">${esc(c.r)}<textarea ${nome} rows="3" maxlength="400">${esc(v)}</textarea></label>`;
 if (c.t === 'img') return `<div class="larga cfg-img"><span>${esc(c.r)}</span><img alt="" data-prev="${c.n}" ${v ? `src="${esc(v)}"` : 'hidden'}><input type="hidden" ${nome} value="${esc(v)}"><input type="file" accept="image/*" data-arq="${c.n}"> <button type="button" data-limpar="${c.n}">Remover</button></div>`;
 const entrada = `<input ${nome} type="${c.t === 'secreto' ? 'password' : 'text'}" autocomplete="off" value="${esc(v)}"${c.doc ? ' data-doc="1" inputmode="numeric" maxlength="18"' : ''}>`;
 return `<label>${esc(c.r)}${c.busca ? `<span class="cfg-busca">${entrada}<button type="button" class="btn-barra" data-busca="${c.n}"><span>Buscar</span></button></span>` : entrada}</label>`;
}
function abrirConfig(id) {
 const spec = cfgSpecs[id], val = cfgLer(id), todos = [];
 const painel = campos => `<div class="campos">${campos.map(c => { todos.push(c); return campoCfg(c, val[c.n] ?? c.p); }).join('')}</div>`;
 const corpo = spec.tabs.map((t, i) => `<section data-aba="${i}" ${i ? 'hidden' : ''}>${t.sub ? `<div class="abas sub-abas">${t.sub.map((s, j) => `<button type="button" class="aba" data-sub="${j}" aria-selected="${j === 0}">${esc(s.n)}</button>`).join('')}</div>` +
  t.sub.map((s, j) => `<div data-subp="${j}" ${j ? 'hidden' : ''}>${painel(s.campos)}</div>`).join('') : painel(t.campos)}</section>`).join('');
 dlgConfig.innerHTML = `<form id="formCfg" novalidate><div class="jan-topo"><h2>${esc(spec.titulo)}</h2><div class="jan-botoes"><button type="button" id="cfgCancelar">Cancelar</button><button type="submit" class="primario">Salvar <kbd>F10</kbd></button></div></div>
  <div class="abas" role="tablist">${spec.tabs.map((t, i) => `<button type="button" class="aba" role="tab" data-t="${i}" aria-selected="${i === 0}">${esc(t.n)}</button>`).join('')}</div>
  <div class="jan-corpo painel">${corpo}<p class="erro" id="cfgErro" role="alert"></p></div></form>`;
 const form = dlgConfig.querySelector('form');
 form.querySelectorAll('[data-t]').forEach(b => b.onclick = () => { form.querySelectorAll('[data-t]').forEach(x => x.setAttribute('aria-selected', x === b)); form.querySelectorAll('[data-aba]').forEach(s => s.hidden = s.dataset.aba !== b.dataset.t); });
 form.querySelectorAll('[data-sub]').forEach(b => b.onclick = () => { const sec = b.closest('section'); sec.querySelectorAll('[data-sub]').forEach(x => x.setAttribute('aria-selected', x === b)); sec.querySelectorAll('[data-subp]').forEach(s => s.hidden = s.dataset.subp !== b.dataset.sub); });
 form.querySelectorAll('[data-arq]').forEach(inp => inp.onchange = () => {
  const arq = inp.files[0]; if (!arq) return;
  if (arq.size > 400 * 1024) { aviso('A imagem tem mais de 400 KB. Use uma menor para o sistema continuar leve.', true); inp.value = ''; return; }
  const l = new FileReader(); l.onload = () => { form.elements[inp.dataset.arq].value = l.result; const p = form.querySelector(`[data-prev="${inp.dataset.arq}"]`); p.src = l.result; p.hidden = false; }; l.readAsDataURL(arq);
 });
 form.querySelectorAll('[data-limpar]').forEach(b => b.onclick = () => { form.elements[b.dataset.limpar].value = ''; form.querySelector(`[data-prev="${b.dataset.limpar}"]`).hidden = true; });
 form.querySelectorAll('[data-doc]').forEach(i => i.addEventListener('input', () => { i.value = mascaraCpfCnpj(i.value); }));
 form.querySelectorAll('[data-busca]').forEach(b => b.onclick = () => { const c = todos.find(x => x.n === b.dataset.busca); if (typeof c?.buscar === 'function') seguro('buscar-' + c.n, () => c.buscar(form)); });
 el('cfgCancelar').onclick = () => dlgConfig.close();
 form.onsubmit = e => {
  e.preventDefault();
  seguro('configuração', () => {
   const novo = {...val}, erros = [];
   for (const c of todos) {
    const x = form.elements[c.n];
    if (c.t === 'chk') novo[c.n] = x.checked;
    else if (c.t === 'num') { const n = numero(x.value); if (!permitido(n, c.min ?? 0, c.max ?? 1e9)) erros.push(`${c.r}: informe um valor entre ${c.min ?? 0} e ${c.max}.`); else novo[c.n] = n; }
    else novo[c.n] = String(x.value ?? '').trim();
   }
   if (erros.length) { el('cfgErro').textContent = erros[0]; return; }
   armazem.gravar('2kstore.cfg.' + id, novo);
   dlgConfig.close(); aviso('Configurações salvas.');
  });
 };
 dlgConfig.onF10 = () => form.requestSubmit();
 abrirDialogo(dlgConfig);
 return dlgConfig;
}

// ---------- permissões por cargo (guardadas em 2kstore.perm.<grupo>; a aplicação nas telas vem com PDV e servidor) ----------
const permLista = {
 pdv:{titulo:'Permissões do PDV', itens:['Abrir o caixa', 'Fechar o caixa', 'Vender', 'Cancelar item', 'Cancelar venda', 'Dar desconto no item', 'Dar desconto na venda', 'Dar acréscimo', 'Alterar preço', 'Alterar quantidade', 'Reimprimir cupom', 'Reabrir venda', 'Fazer sangria', 'Fazer fundo de caixa', 'Trocar operador', 'Venda fiado', 'Devolução / vale troca', 'Consultar estoque', 'Abrir gaveta sem venda', 'Emitir relatório do caixa', 'Ver ocorrências do caixa', 'Reabrir caixa', 'Alterar venda', 'Emitir NFC-e de venda anterior', 'Liberar acima do limite de crédito', 'Confirmar Pix sem a confirmação do banco']},
 mesa:{titulo:'Permissões da mesa', itens:['Abrir mesa', 'Lançar pedido', 'Cancelar item', 'Transferir mesa', 'Juntar mesas', 'Dividir conta', 'Pré-fechamento', 'Fechar mesa', 'Reabrir mesa', 'Remover taxa de serviço', 'Remover couvert', 'Dar desconto', 'Ver histórico de mesas']},
 servidor:{titulo:'Permissões do servidor', itens:['Cadastrar produtos', 'Alterar preços', 'Excluir produtos', 'Cadastrar pessoas', 'Ver financeiro', 'Lançar contas a pagar', 'Baixar contas a receber', 'Ver relatórios de vendas', 'Ajustar estoque', 'Emitir notas fiscais', 'Alterar configurações', 'Gerenciar usuários', 'Exportar dados', 'Fazer backup']}
};
const dlgPerm = document.createElement('dialog');
dlgPerm.className = 'janela'; dlgPerm.id = 'dlgPerm';
document.body.append(dlgPerm);
function abrirPermissoes(grupo) {
 const def = permLista[grupo], cargos = tabela('cargos').todos().map(c => c.nome), salvo = armazem.ler('2kstore.perm.' + grupo, null) ?? {};
 dlgPerm.innerHTML = `<form id="formPerm"><div class="jan-topo"><h2>${esc(def.titulo)}</h2><div class="jan-botoes"><button type="button" id="permCancelar">Cancelar</button><button type="submit" class="primario">Salvar <kbd>F10</kbd></button></div></div>
  <div class="jan-corpo"><p class="muted">Marque o que cada cargo pode fazer. Diretoria e Gerente começam com tudo liberado.</p><div class="tabela-area alta"><table><thead><tr><th>Permissão</th>${cargos.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead>
  <tbody>${def.itens.map((i, n) => `<tr><td>${esc(i)}</td>${cargos.map((c, k) => `<td><input type="checkbox" data-i="${n}" data-c="${esc(c)}" aria-label="${esc(i + ' — ' + c)}" ${(salvo[c] ? salvo[c].includes(i) : ['Diretoria', 'Gerente'].includes(c)) ? 'checked' : ''}></td>`).join('')}</tr>`).join('')}</tbody></table></div></div></form>`;
 el('permCancelar').onclick = () => dlgPerm.close();
 dlgPerm.querySelector('form').onsubmit = e => {
  e.preventDefault();
  seguro('permissões', () => {
   const novo = {}; for (const c of cargos) novo[c] = [...dlgPerm.querySelectorAll(`input[data-c="${CSS.escape(c)}"]:checked`)].map(x => def.itens[Number(x.dataset.i)]);
   armazem.gravar('2kstore.perm.' + grupo, novo); tabela('permissoes').salvar({id:grupo, porCargo:novo}); dlgPerm.close(); aviso('Permissões salvas.');
  });
 };
 dlgPerm.onF10 = () => dlgPerm.querySelector('form').requestSubmit();
 abrirDialogo(dlgPerm);
 return dlgPerm;
}

// ---------- exportar arquivo de balança ----------
const dlgBal = document.createElement('dialog');
dlgBal.className = 'janela'; dlgBal.id = 'dlgBalanca';
document.body.append(dlgBal);
const semAcento = t => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toUpperCase().replace(/[^\x20-\x7E]/g, ' ');
function linhaBalanca(modelo, p, dept) {
 const cod = String(p.balancaCodigo || p.codigo).replace(/\D/g, '').slice(-6).padStart(6, '0'), preco = String(Math.round((p.precoVarejo || 0))).slice(-6).padStart(6, '0'),
  val = String(Math.min(999, p.validadeDias || 0)).padStart(3, '0'), tipo = p.unidadeId === 'u-kg' ? '0' : '1', d = semAcento(p.descricao);
 return modelo === 'MGV5' ? `${dept}${tipo}${cod}${preco}${val}${d.slice(0, 22).padEnd(22)}` : `${dept}${tipo}${cod}${preco}${val}${d.slice(0, 25).padEnd(25)}${''.padEnd(25)}`;
}
function abrirExportBalanca() {
 const lista = todosProdutos().filter(p => p.flags.balanca && p.ativo !== false);
 dlgBal.innerHTML = `<form id="formBal"><div class="jan-topo"><h2>Exportar arquivo de balança</h2><div class="jan-botoes"><button type="button" id="balFechar">Fechar</button><button type="submit" class="primario">Exportar</button></div></div>
  <div class="jan-corpo"><div class="campos"><label>Modelo<select name="modelo"><option value="MGV6">Toledo MGV6 (ITENSMGV.TXT)</option><option value="MGV5">Toledo MGV5 (TXITENS.TXT)</option></select></label><label>Departamento<input name="dept" value="01" maxlength="2" inputmode="numeric"></label></div>
  <p class="muted">${lista.length} produto(s) marcados como “Produto de balança” serão exportados. Confira o arquivo em uma balança de teste antes de usar na loja: o layout varia conforme o firmware.</p>
  <div class="tabela-area"><table><thead><tr><th>Código</th><th>Descrição</th><th>Preço</th><th>Validade (dias)</th></tr></thead><tbody>${lista.map(p => `<tr><td>${esc(p.balancaCodigo || p.codigo)}</td><td>${esc(p.descricao)}</td><td>${br2((p.precoVarejo || 0) / 100)}</td><td>${p.validadeDias || 0}</td></tr>`).join('')}</tbody></table></div></div></form>`;
 el('balFechar').onclick = () => dlgBal.close();
 dlgBal.querySelector('form').onsubmit = e => {
  e.preventDefault();
  seguro('balança', () => {
   if (!lista.length) { aviso('Nenhum produto está marcado como produto de balança.', true); return; }
   const fm = dlgBal.querySelector('form').elements, dept = String(fm.dept.value).replace(/\D/g, '').padStart(2, '0').slice(-2);
   const txt = lista.map(p => linhaBalanca(fm.modelo.value, p, dept)).join('\r\n') + '\r\n', bytes = Uint8Array.from(txt, c => c.charCodeAt(0) & 255);
   const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob([bytes], {type:'text/plain'})); a.download = fm.modelo.value === 'MGV5' ? 'TXITENS.TXT' : 'ITENSMGV.TXT'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
   aviso(`${lista.length} produto(s) exportados.`);
  });
 };
 abrirDialogo(dlgBal);
 return dlgBal;
}

// ---------- consultas (filtros + resultado; ligam a dados reais quando o módulo de origem existir) ----------
const dlgFiltro = document.createElement('dialog');
dlgFiltro.className = 'janela'; dlgFiltro.id = 'dlgFiltro';
document.body.append(dlgFiltro);
const SEM_MOVIMENTO = 'Nenhum registro no período. Os dados aparecem aqui assim que o PDV e os lançamentos gravarem movimento.';
const blocoF = (t, c) => `<fieldset class="bloco"><legend>${esc(t)}</legend>${c}</fieldset>`;
function campoFiltro(c, i) {
 if (c === 'periodo') return blocoF('Período', `<div class="g2"><label>De<input type="date" name="de" value="${hoje()}"></label><label>Até<input type="date" name="ate" value="${hoje()}"></label></div>`);
 if (c.t === 'todos') return blocoF(c.r, `<div class="g-chave"><label>Código<input name="cod${i}" inputmode="numeric" disabled></label><label>${esc(c.ph)}<input name="nome${i}" disabled></label><label class="chave"><input type="checkbox" name="todos${i}" checked data-todos="${i}"><span class="trilho"></span>Todos</label></div>`);
 if (c.t === 'sel') return `<label>${esc(c.r)}<select name="${c.n}">${c.op.map(o => `<option>${esc(o)}</option>`).join('')}</select></label>`;
 if (c.t === 'chk') return `<label class="chave"><input type="checkbox" name="${c.n}"><span class="trilho"></span>${esc(c.r)}</label>`;
 if (c.t === 'cats') return blocoF('Categorias', `<div class="g1">${tabela('categorias').todos().map(x => `<label class="chave"><input type="checkbox" name="cat" value="${esc(x.id)}" checked><span class="trilho"></span>${esc(x.nome)}</label>`).join('') || '<p class="muted">Nenhuma categoria cadastrada.</p>'}</div>`);
 return '';
}
function graficoSvg(rows, rotulo) {
 const max = Math.max(1, ...rows.map(r => r[1])), l = 640, a = 220;
 const barras = rows.map((r, i) => { const h = Math.round(r[1] / max * (a - 40)), w = Math.min(60, (l - 60) / Math.max(1, rows.length) - 8), x = 50 + i * ((l - 60) / Math.max(1, rows.length)); return `<rect x="${x}" y="${a - 20 - h}" width="${w}" height="${h}" fill="var(--c3, #8e4ec6)"><title>${esc(r[0])}: ${r[1]}</title></rect><text x="${x + w / 2}" y="${a - 6}" font-size="10" text-anchor="middle" fill="currentColor">${esc(String(r[0]).slice(0, 10))}</text>`; }).join('');
 return `<svg viewBox="0 0 ${l} ${a}" role="img" aria-label="${esc(rotulo)}" style="width:100%;max-height:260px"><line x1="40" y1="10" x2="40" y2="${a - 20}" stroke="currentColor" opacity=".4"/><line x1="40" y1="${a - 20}" x2="${l - 10}" y2="${a - 20}" stroke="currentColor" opacity=".4"/>${barras}</svg>`;
}
function baixarCsv(nome, cols, rows) {
 const linhas = [cols, ...rows].map(r => r.map(c => '"' + String(c ?? '').replace(/"/g, '""') + '"').join(';')).join('\r\n');
 const a = document.createElement('a'); a.href = URL.createObjectURL(new Blob(['﻿' + linhas], {type:'text/csv;charset=utf-8'})); a.download = nome + '.csv'; a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}
function imprimirTabela(titulo, cols, rows) {
 const w = open('', '_blank'); if (!w) { aviso('O navegador bloqueou a janela de impressão. Libere pop-ups para este endereço.', true); return; }
 w.document.write(`<title>${esc(titulo)}</title><style>body{font-family:Arial;margin:24px}td,th{border-bottom:1px solid #ccc;padding:4px 8px;text-align:left}footer{margin-top:24px;font-size:12px;color:#555}</style><h2>${esc(titulo)}</h2><table><tr>${cols.map(c => `<th>${esc(c)}</th>`).join('')}</tr>${rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</table><footer>${esc(config.empresa)} · ${esc(config.telefones)} · 2kStore v${esc(versao)}</footer>`);
 w.document.close(); w.print();
}
function abrirFiltro(def) {
 dlgFiltro.innerHTML = `<form id="formFiltro" novalidate><div class="jan-topo"><h2>${esc(def.titulo)}</h2><div class="jan-botoes"><button type="button" id="fltFechar">Fechar</button>${def.enviar ? '<button type="button" id="fltEnviar">Enviar</button>' : ''}${def.saidas ? '<button type="button" id="fltPdf" disabled>PDF</button><button type="button" id="fltExcel" disabled>Excel</button>' : ''}<button type="submit" class="primario">${esc(def.botao ?? 'Gerar')}</button></div></div>
  <div class="jan-corpo painel">${def.aviso ? `<p class="muted">${esc(def.aviso)}</p>` : ''}${def.campos.map(campoFiltro).join('')}<div id="fltResultado"></div></div></form>`;
 const form = dlgFiltro.querySelector('form');
 form.querySelectorAll('[data-todos]').forEach(c => c.onchange = () => { form.elements['cod' + c.dataset.todos].disabled = form.elements['nome' + c.dataset.todos].disabled = c.checked; });
 el('fltFechar').onclick = () => dlgFiltro.close();
 let ultimo = null;
 el('fltEnviar') && (el('fltEnviar').onclick = () => aviso('O envio por WhatsApp, e-mail ou Telegram usa as contas ligadas em Configurações › Integrações.'));
 if (def.saidas) { el('fltPdf').onclick = () => ultimo && imprimirTabela(def.titulo, ultimo.cols, ultimo.rows); el('fltExcel').onclick = () => ultimo && baixarCsv(norm(def.titulo).replace(/\s+/g, '-'), ultimo.cols, ultimo.rows); }
 const gerar = () => seguro('consulta', () => {
  const v = Object.fromEntries(new FormData(form).entries());
  if (v.de && v.ate && v.de > v.ate) { el('fltResultado').innerHTML = '<p class="erro">A data inicial é maior que a final. Corrija o período.</p>'; return; }
  const rows = def.dados ? def.dados(v) : [];
  ultimo = rows.length ? {cols:def.colunas ?? [], rows} : null;
  if (def.saidas) { el('fltPdf').disabled = el('fltExcel').disabled = !ultimo; }
  const grafico = def.grafico ? graficoSvg(rows.map(r => [r[0], Number(String(r[1]).replace(/\./g, '').replace(',', '.')) || 0]), def.titulo) : '';
  el('fltResultado').innerHTML = (grafico) + (def.colunas ? `<div class="tabela-area"><table><thead><tr>${def.colunas.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${esc(c)}</td>`).join('')}</tr>`).join('')}</tbody></table></div>` : '') +
   (rows.length ? `<p class="rodape-lista">${rows.length} registro(s)</p>` : `<p class="vazio">${esc(def.vazio ?? SEM_MOVIMENTO)}</p>`);
 });
 form.onsubmit = e => { e.preventDefault(); gerar(); };
 dlgFiltro.onF10 = gerar;
 abrirDialogo(dlgFiltro);
 if (def.auto) gerar();
 return dlgFiltro;
}
const PERIODO = 'periodo', fTodos = (r, ph) => ({t:'todos', r, ph}), seleciona = (r, n, op) => ({t:'sel', r, n, op});
const filtros = {
 comissoes:{titulo:'Comissões a receber', campos:[PERIODO, fTodos('Vendedor (F2 para pesquisar)', 'Vendedor'), seleciona('Tipo de relatório', 'tipo', ['Somente totais', 'Detalhado'])], colunas:['Vendedor', 'Vendas', 'Comissão'], saidas:true, enviar:true},
 abcVendas:{titulo:'Curva ABC de vendas', campos:[PERIODO, fTodos('Produto (F2 para pesquisar)', 'Descrição'), fTodos('Caixa (F2 para pesquisar)', 'Caixa'), seleciona('Ordem', 'ordem', ['Código', 'Descrição', 'Valor']), {t:'cats'}], colunas:['Produto', 'Valor', '%'], saidas:true},
 abcLucro:{titulo:'Curva ABC de lucro', campos:[PERIODO, fTodos('Produto (F2 para pesquisar)', 'Descrição'), fTodos('Caixa (F2 para pesquisar)', 'Caixa'), seleciona('Ordem', 'ordem', ['Código', 'Descrição', 'Lucro']), {t:'cats'}], colunas:['Produto', 'Lucro', '%'], saidas:true},
 abcPagamento:{titulo:'Curva ABC de forma de pagamento', campos:[PERIODO, fTodos('Caixa (F2 para pesquisar)', 'Caixa')], colunas:['Forma de pagamento', 'Valor', '%'], saidas:true},
 vendasHora:{titulo:'Vendas por hora', campos:[seleciona('Tipo de gráfico', 'tipo', ['Barras', 'Linhas']), PERIODO], colunas:['Hora', 'Número de vendas'], grafico:true, saidas:true, enviar:true},
 vendasProdutos:{titulo:'Venda de produtos', campos:[seleciona('Tipo de gráfico', 'tipo', ['Barras', 'Pizza']), seleciona('Filtro', 'filtro', ['Produtos mais vendidos', 'Produtos menos vendidos']), seleciona('Quantidade', 'qtd', ['10', '20', '50']), PERIODO], colunas:['Produto', 'Quantidade vendida'], grafico:true, saidas:true, enviar:true},
 vendasClientes:{titulo:'Vendas por clientes', campos:[seleciona('Tipo de gráfico', 'tipo', ['Barras', 'Pizza']), seleciona('Filtro', 'filtro', ['Clientes com mais vendas', 'Clientes com menos vendas']), seleciona('Quantidade', 'qtd', ['10', '20', '50']), PERIODO], colunas:['Cliente', 'Valor vendido'], grafico:true, saidas:true, enviar:true},
 vendasMes:{titulo:'Vendas por mês', campos:[seleciona('Tipo de gráfico', 'tipo', ['Barras', 'Linhas']), PERIODO], colunas:['Mês', 'Valor vendido'], grafico:true, saidas:true, enviar:true},
 custoLucro:{titulo:'Custo / lucro efetivo', campos:[PERIODO, fTodos('Produto (F2 para pesquisar)', 'Descrição'), seleciona('Ordem', 'ordem', ['Lucro', 'Custo', 'Descrição'])], colunas:['Produto', 'Custo', 'Lucro'], saidas:true, enviar:true},
 taxasEntrega:{titulo:'Relatório de taxas de entrega', campos:[PERIODO, fTodos('Entregador (F2 para pesquisar)', 'Entregador'), seleciona('Tipo de relatório', 'tipo', ['Somente totais', 'Detalhado'])], colunas:['Entregador', 'Entregas', 'Taxas'], saidas:true},
 sangrias:{titulo:'Relatório de sangrias', campos:[PERIODO, fTodos('Caixa (F2 para pesquisar)', 'Caixa'), fTodos('Funcionário (F2 para pesquisar)', 'Funcionário')], colunas:['Data', 'Caixa', 'Funcionário', 'Valor'], saidas:true},
 resumoCaixa:{titulo:'Resumo de caixa', campos:[PERIODO, fTodos('Funcionário (F2 para pesquisar)', 'Funcionário')], colunas:['Funcionário', 'Data', 'Caixa', 'Turno'], saidas:true, botao:'Pesquisar'},
 pesquisaVenda:{titulo:'Pesquisa de venda', campos:[PERIODO, fTodos('Caixa (F2 para pesquisar)', 'Caixa'), fTodos('Vendedor (F2 para pesquisar)', 'Vendedor'), fTodos('Forma de pagamento (F2 para pesquisar)', 'Forma'), fTodos('Produto (F2 para pesquisar)', 'Produto'), fTodos('Cliente (F2 para pesquisar)', 'Cliente'),
  seleciona('Status da venda', 'status', ['Venda concretizada', 'Cancelada', 'Em aberto']), {t:'chk', n:'entrega', r:'Somente vendas com entrega'}], colunas:['Cx', 'Seq.', 'Data', 'Hora', 'Cliente', 'Total'], saidas:true, botao:'Pesquisar'},
 exportXml:{titulo:'Exportação de XML de arquivos fiscais', campos:[PERIODO, {t:'todos', r:'Enviar para o número (com DDD) — opcional', ph:'WhatsApp'}], botao:'Exportar', vazio:'Nenhum documento fiscal emitido no período. A exportação passa a funcionar com a emissão de NFC-e/NF-e.'},
 ocorrencias:{titulo:'Ocorrências do caixa', campos:[PERIODO, fTodos('Funcionário (F2 para pesquisar)', 'Funcionário'), seleciona('Tipo', 'tipo', ['Todas', 'Cancelamento de item', 'Cancelamento de venda', 'Desconto', 'Troca de operador', 'Senha incorreta', 'Gaveta aberta'])], colunas:['Data', 'Hora', 'Caixa', 'Funcionário', 'Ocorrência'], saidas:true},
 contasPagar:{titulo:'Contas a pagar', campos:[PERIODO, seleciona('Filtro de data', 'tipoData', ['Data de emissão', 'Data de vencimento']), fTodos('Fornecedor (F2 para pesquisar)', 'Fornecedor'), seleciona('Situação', 'situacao', ['Em aberto', 'Pagas', 'Todas']), seleciona('Tipo de conta', 'tipoConta', ['(todos)', ...(() => { try { return tabela('tiposContaPagar').todos().map(t => t.descricao); } catch { return []; } })()])],
  colunas:['Fornecedor', 'Vencimento', 'Valor', 'Valor pago', 'Valor devido', 'Status'], saidas:true, botao:'Pesquisar'},
 contasReceber:{titulo:'Pesquisa de contas a receber', campos:[PERIODO, seleciona('Filtro de data', 'tipoData', ['Data de emissão', 'Data de vencimento']), fTodos('Cliente (F2 para pesquisar)', 'Cliente'), seleciona('Situação', 'situacao', ['Em aberto', 'Recebidas', 'Todas'])],
  colunas:['Cliente', 'Vencimento', 'Valor', 'Valor pago', 'Valor devido', 'Status'], saidas:true, enviar:true, botao:'Gerar relatório'},
 avalVendedor:{titulo:'Avaliação do vendedor', campos:[PERIODO, fTodos('Vendedor (F2 para pesquisar)', 'Vendedor')], colunas:['Vendedor', 'Nota média total', 'Nota média do período'], saidas:true, botao:'Pesquisar', vazio:'Nenhuma avaliação recebida. As notas chegam pelo pedido online e pelo KMessenger.'},
 avalLoja:{titulo:'Avaliação da loja', campos:[PERIODO], colunas:['Data', 'Hora', 'Cliente', 'Nota', 'Origem'], saidas:true, botao:'Pesquisar', vazio:'Nenhuma avaliação recebida. As notas chegam pelo pedido online e pelo KMessenger.'},
 aniversariantes:{titulo:'Aniversariantes', auto:false, botao:'Gerar relatório', campos:[PERIODO], colunas:['Nome', 'Nascimento', 'Telefone'], saidas:true,
  dados:v => { const mmdd = d => d.slice(5), de = mmdd(v.de), ate = mmdd(v.ate); return tabela('funcionarios').todos().filter(p => p.nascimento && (de <= ate ? mmdd(p.nascimento) >= de && mmdd(p.nascimento) <= ate : mmdd(p.nascimento) >= de || mmdd(p.nascimento) <= ate)).map(p => [p.nome, dataBr(p.nascimento), p.telefone ?? '']); },
  vazio:'Nenhum aniversariante no período entre os funcionários cadastrados.'}
};

// ---------- rotas e menus dos módulos ----------
const rotas = {};
const rota = (chave, def) => { rotas[chave] = {chave, ...def}; };
const hub = (chave, nome, icone, pai, itens) => rota(chave, {nome, icone, tipo:'hub', pai, itens});
const cad = (chave, spec, pai) => rota(chave, {nome:cadastros[spec].titulo, icone:cadastros[spec].icone, tipo:'cad', spec, pai});
const janela = (chave, nome, icone, pai, abrir) => rota(chave, {nome, icone, tipo:'janela', pai, abrir});
const emBreve = (chave, nome, icone, pai, texto) => rota(chave, {nome, icone, tipo:'wip', pai, texto});
const nomeModulo = id => modulos.find(m => m.id === id)?.nome ?? id;
function trilhaDe(chave) {
 const partes = [];
 for (let c = rotas[chave]?.pai; c; c = rotas[c]?.pai) partes.unshift([rotas[c].nome, '#' + c]);
 return partes;
}

// Configurações
hub('configuracoes', 'Configurações', 'config', null, ['configuracoes/servidor', 'configuracoes/ponto-de-venda', 'configuracoes/perifericos', 'configuracoes/permissoes', 'configuracoes/exportar-balanca', 'configuracoes/cartazes', 'configuracoes/promocao-programada', ['Setores de produção', 'setores', '#produtos/setores-de-producao'], 'configuracoes/processos', 'configuracoes/mensagens', 'configuracoes/veiculos', 'configuracoes/loja', 'configuracoes/sistema']);
janela('configuracoes/servidor', 'Servidor', 'config', 'configuracoes', () => abrirConfig('servidor'));
hub('configuracoes/ponto-de-venda', 'Ponto de venda', 'pos', 'configuracoes', ['configuracoes/pontos-de-venda', 'configuracoes/pdv', 'configuracoes/mesa', 'configuracoes/comanda', 'configuracoes/delivery', 'vendas/pos', 'configuracoes/taras', 'configuracoes/observacoes']);
cad('configuracoes/pontos-de-venda', 'pontosVenda', 'configuracoes/ponto-de-venda');
hub('configuracoes/pdv', 'PDV', 'pos', 'configuracoes/ponto-de-venda', ['configuracoes/config-pdv', 'vendas/formas-de-pagamento', 'configuracoes/atalhos', 'configuracoes/permissoes-pdv', 'configuracoes/ocorrencias']);
janela('configuracoes/config-pdv', 'Configurações do PDV', 'config', 'configuracoes/pdv', () => abrirConfig('pdv'));
cad('configuracoes/atalhos', 'atalhos', 'configuracoes/pdv');
janela('configuracoes/permissoes-pdv', 'Permissões do PDV', 'chave', 'configuracoes/pdv', () => abrirPermissoes('pdv'));
janela('configuracoes/ocorrencias', 'Ocorrências', 'listagem', 'configuracoes/pdv', () => abrirFiltro(filtros.ocorrencias));
janela('configuracoes/mesa', 'Mesa e comanda', 'setores', 'configuracoes/ponto-de-venda', () => abrirConfig('mesa'));
emBreve('configuracoes/comanda', 'Comanda', 'notas', 'configuracoes/ponto-de-venda', 'A configuração da comanda será criada junto com o módulo de mesa e comanda (etapa 5).');
emBreve('configuracoes/delivery', 'Delivery', 'veiculo', 'configuracoes/ponto-de-venda', 'A configuração do delivery será criada junto com o módulo de delivery (etapa 4). Zonas de entrega, processos e veículos já estão cadastráveis.');
cad('configuracoes/taras', 'taras', 'configuracoes/ponto-de-venda');
cad('configuracoes/observacoes', 'observacoes', 'configuracoes/ponto-de-venda');
hub('configuracoes/perifericos', 'Periféricos', 'impressora', 'configuracoes', ['configuracoes/impressoras', ['Etiquetas', 'etiquetas', '#produtos/etiquetas-de-produtos'], 'configuracoes/balanca', 'configuracoes/exportar-balanca']);
cad('configuracoes/impressoras', 'impressoras', 'configuracoes/perifericos');
janela('configuracoes/balanca', 'Balança', 'balanca', 'configuracoes/perifericos', () => abrirConfig('balanca'));
janela('configuracoes/exportar-balanca', 'Exportar balança', 'balanca', 'configuracoes', () => abrirExportBalanca());
hub('configuracoes/permissoes', 'Permissões', 'chave', 'configuracoes', ['configuracoes/permissoes-servidor', 'configuracoes/permissoes-pdv', 'configuracoes/permissoes-mesa']);
janela('configuracoes/permissoes-servidor', 'Permissões do servidor', 'chave', 'configuracoes/permissoes', () => abrirPermissoes('servidor'));
janela('configuracoes/permissoes-mesa', 'Permissões da mesa', 'chave', 'configuracoes/permissoes', () => abrirPermissoes('mesa'));
cad('configuracoes/cartazes', 'cartazes', 'configuracoes');
cad('configuracoes/promocao-programada', 'promocoes', 'configuracoes');
cad('configuracoes/processos', 'processos', 'configuracoes');
cad('configuracoes/mensagens', 'mensagens', 'configuracoes');
cad('configuracoes/veiculos', 'veiculos', 'configuracoes');
janela('configuracoes/loja', 'Loja', 'local', 'configuracoes', () => abrirConfig('loja'));
rota('configuracoes/sistema', {nome:'Aparência e sistema', icone:'config', tipo:'custom', pai:'configuracoes', tela:() => telaConfiguracoes()});

// Vendas
hub('vendas', 'Vendas', 'vendas', null, ['vendas/vendas', 'vendas/pre-venda', 'vendas/resumo-de-caixa', 'vendas/sangrias', 'vendas/formas-de-pagamento', 'vendas/exportacao-de-cfe', 'vendas/pos', 'vendas/entrega', 'vendas/relatorios', 'vendas/devolucoes', 'vendas/metas', 'vendas/promocao-de-cupom']);
janela('vendas/vendas', 'Vendas', 'vendas', 'vendas', () => abrirFiltro(filtros.pesquisaVenda));
emBreve('vendas/pre-venda', 'Pré-venda', 'notas', 'vendas', 'A pré-venda (orçamento que vira venda no caixa) será criada junto com o PDV (etapa 3), com listagem por cliente, vendedor e status.');
janela('vendas/resumo-de-caixa', 'Resumo de caixa', 'financeiro', 'vendas', () => abrirFiltro(filtros.resumoCaixa));
janela('vendas/sangrias', 'Sangrias', 'financeiro', 'vendas', () => abrirFiltro(filtros.sangrias));
cad('vendas/formas-de-pagamento', 'formasPagamento', 'vendas');
janela('vendas/exportacao-de-cfe', 'Exportação de CFe', 'exportar', 'vendas', () => abrirFiltro(filtros.exportXml));
cad('vendas/pos', 'pos', 'vendas');
hub('vendas/entrega', 'Entrega', 'veiculo', 'vendas', ['vendas/zonas-de-entrega', 'vendas/taxas-de-entrega']);
cad('vendas/zonas-de-entrega', 'zonasEntrega', 'vendas/entrega');
janela('vendas/taxas-de-entrega', 'Relatório de taxas de entregas', 'veiculo', 'vendas/entrega', () => abrirFiltro(filtros.taxasEntrega));
hub('vendas/relatorios', 'Relatórios de vendas', 'listagem', 'vendas', ['vendas/r-comissoes', 'vendas/r-abc-vendas', 'vendas/r-abc-lucro', 'vendas/r-abc-pagamento', 'vendas/r-hora', 'vendas/r-produtos', 'vendas/r-clientes', 'vendas/r-mes', 'vendas/r-custo-lucro']);
for (const [k, nome, ic_, fl] of [['r-comissoes', 'Relatório de comissões', 'financeiro', 'comissoes'], ['r-abc-vendas', 'Curva ABC de vendas', 'grafico', 'abcVendas'], ['r-abc-lucro', 'Curva ABC de lucro', 'grafico', 'abcLucro'], ['r-abc-pagamento', 'Curva ABC de forma de pagamento', 'financeiro', 'abcPagamento'],
 ['r-hora', 'Vendas por hora', 'relogio', 'vendasHora'], ['r-produtos', 'Vendas de produtos', 'cubo', 'vendasProdutos'], ['r-clientes', 'Vendas por clientes', 'pessoas', 'vendasClientes'], ['r-mes', 'Vendas por mês', 'escala', 'vendasMes'], ['r-custo-lucro', 'Custo / lucro efetivo', 'grafico', 'custoLucro']])
 janela('vendas/' + k, nome, ic_, 'vendas/relatorios', () => abrirFiltro(filtros[fl]));
emBreve('vendas/devolucoes', 'Devoluções / vale troca', 'cubo', 'vendas', 'Devoluções e vales-troca serão criados junto com o PDV (etapa 3): devolver itens, gerar crédito do cliente e ajustar o estoque.');
emBreve('vendas/metas', 'Metas', 'grafico', 'vendas', 'Metas por vendedor e por período serão criadas depois do PDV, usando as vendas gravadas.');
emBreve('vendas/promocao-de-cupom', 'Promoção de cupom', 'promocao', 'vendas', 'A promoção de cupom (brinde ou desconto por faixa de valor) será criada junto com o PDV.');

// Financeiro
hub('financeiro', 'Financeiro', 'financeiro', null, ['financeiro/contas-a-receber', 'financeiro/contas-a-pagar', 'financeiro/tipo-de-contas-a-pagar', 'financeiro/conta-corrente', 'financeiro/plano-de-pagamento', 'financeiro/especies']);
janela('financeiro/contas-a-receber', 'Contas a receber', 'financeiro', 'financeiro', () => abrirFiltro(filtros.contasReceber));
janela('financeiro/contas-a-pagar', 'Contas a pagar', 'financeiro', 'financeiro', () => abrirFiltro(filtros.contasPagar));
cad('financeiro/tipo-de-contas-a-pagar', 'tiposContaPagar', 'financeiro');
cad('financeiro/conta-corrente', 'contasCorrentes', 'financeiro');
cad('financeiro/plano-de-pagamento', 'planosPagamento', 'financeiro');
cad('financeiro/especies', 'especies', 'financeiro');

// Estoque
hub('estoque', 'Estoque', 'estoque', null, [['Locais de estoque', 'estoque', '#produtos/locais-de-estoque'], 'estoque/ajuste', 'estoque/transferencia', 'estoque/atual', 'estoque/movimentacao', 'estoque/lista-de-compras', 'estoque/relatorio']);
emBreve('estoque/ajuste', 'Ajuste de estoque', 'estoque', 'estoque', 'O ajuste (contagem, perda, bonificação) será criado com o controle de estoque: cada ajuste fica no histórico com data, usuário e motivo.');
emBreve('estoque/transferencia', 'Transferência de estoque', 'estoque', 'estoque', 'A transferência entre locais de estoque (Venda, Depósito…) será criada com o controle de estoque.');
emBreve('estoque/atual', 'Estoque atual', 'estoque', 'estoque', 'A posição de estoque por produto e local será mostrada aqui assim que as entradas, vendas e ajustes gravarem movimento.');
emBreve('estoque/movimentacao', 'Movimentação de estoque', 'listagem', 'estoque', 'O histórico de entradas e saídas aparecerá aqui junto com o controle de estoque.');
emBreve('estoque/lista-de-compras', 'Lista de compras', 'notas', 'estoque', 'A lista de compras sugerida (produtos abaixo do estoque mínimo) será criada com o controle de estoque.');
emBreve('estoque/relatorio', 'Relatório de estoque', 'listagem', 'estoque', 'O relatório de estoque será criado com o controle de estoque.');

// Notas fiscais
hub('notas-fiscais', 'Notas fiscais', 'notas', null, ['notas-fiscais/notas', 'notas-fiscais/entrada', 'notas-fiscais/assistente', 'notas-fiscais/mdfe', 'notas-fiscais/operacoes', 'notas-fiscais/series', 'notas-fiscais/exportacao']);
emBreve('notas-fiscais/notas', 'Notas fiscais', 'notas', 'notas-fiscais', 'A listagem e a emissão de NF-e e NFC-e dependem do certificado digital e de homologação com a SEFAZ; entram numa etapa própria.');
emBreve('notas-fiscais/entrada', 'Entrada de nota fiscal', 'notas', 'notas-fiscais', 'A entrada de nota (por XML ou digitação) atualiza estoque e custos; será criada com o controle de estoque.');
emBreve('notas-fiscais/assistente', 'Assistente de entrada', 'notas', 'notas-fiscais', 'O assistente que lê o XML do fornecedor e vincula os itens aos produtos será criado junto com a entrada de nota.');
emBreve('notas-fiscais/mdfe', 'MDF-e', 'veiculo', 'notas-fiscais', 'O MDF-e (manifesto de transporte) depende da emissão fiscal e dos veículos; as séries já podem ser cadastradas.');
cad('notas-fiscais/operacoes', 'operacoesNfe', 'notas-fiscais');
cad('notas-fiscais/series', 'seriesFiscais', 'notas-fiscais');
janela('notas-fiscais/exportacao', 'Exportação de XML', 'exportar', 'notas-fiscais', () => abrirFiltro(filtros.exportXml));

// Pessoas
hub('pessoas', 'Pessoas', 'pessoas', null, ['pessoas/clientes', 'pessoas/funcionarios', 'pessoas/fornecedores', 'pessoas/filiais', ['Loja', 'local', '#configuracoes/loja'], 'pessoas/escalas', 'pessoas/cargos', 'pessoas/ponto', 'pessoas/aval-vendedor', 'pessoas/aval-loja', 'pessoas/aniversariantes', 'pessoas/limite', ['Alterar senha', 'chave', '#configuracoes/sistema']]);
cad('pessoas/clientes', 'pessoas', 'pessoas');
cad('pessoas/funcionarios', 'funcionarios', 'pessoas');
cad('pessoas/fornecedores', 'fornecedores', 'pessoas');
cad('pessoas/filiais', 'filiais', 'pessoas');
cad('pessoas/escalas', 'escalas', 'pessoas');
cad('pessoas/cargos', 'cargos', 'pessoas');
emBreve('pessoas/ponto', 'Ponto', 'relogio', 'pessoas', 'O ponto eletrônico (batidas, atrasos e horas extras por escala) será criado depois do PDV. As escalas já podem ser cadastradas.');
janela('pessoas/aval-vendedor', 'Avaliação do vendedor', 'estrela', 'pessoas', () => abrirFiltro(filtros.avalVendedor));
janela('pessoas/aval-loja', 'Avaliação da loja', 'estrela', 'pessoas', () => abrirFiltro(filtros.avalLoja));
janela('pessoas/aniversariantes', 'Aniversariantes', 'pessoas', 'pessoas', () => abrirFiltro(filtros.aniversariantes));
emBreve('pessoas/limite', 'Limite de crédito', 'financeiro', 'pessoas', 'O limite de crédito por cliente (limite, utilizado e disponível) será criado junto com o cadastro de clientes e o fiado do PDV.');

function itemHub(i) {
 if (Array.isArray(i)) return {nome:i[0], icone:i[1], href:i[2]};
 const r = rotas[i]; return {nome:r.nome, icone:r.icone, href:'#' + i};
}
function telaHubModulo(chave) {
 const r = rotas[chave], itens = r.itens.filter(i => Array.isArray(i) || rotaLiberada(i)).map(itemHub);
 tela.innerHTML = cabecalho(ic[rotas[chave.split('/')[0]].icone] ?? ic.cubo, [...trilhaDe(chave), [r.nome]]) + `<div class="grade sub" id="grade">${itens.map((x, i) =>
  `<a class="cartao" href="${esc(x.href)}" style="${estiloBloco(i)}" data-n="${esc(norm(x.nome))}"><span class="cartao-nome">${esc(x.nome)}</span>${ic[x.icone] ?? ic.cubo}</a>`).join('')}</div><p class="vazio" id="vazio" hidden>Nenhuma opção com esse nome.</p>`;
 definirBusca('Procurando algo?', t => { let achou = 0; for (const c of tela.querySelectorAll('.cartao')) { const ok = c.dataset.n.includes(norm(t.trim())); c.hidden = !ok; achou += ok; } el('vazio').hidden = achou > 0; });
}
function telaEmBreve(r) {
 tela.innerHTML = cabecalho(ic[r.icone] ?? ic.cubo, [...trilhaDe(r.chave), [r.nome]]) + `<p class="vazio">${esc(r.texto)}</p>`;
 definirBusca('Procurando algo?', () => {});
}
// Módulos novos: id do módulo + sub (um nível). Janelas abrem sobre o menu de origem e, ao fechar, voltam para ele.
function rotaModulo(id, sub) {
 const chave = sub ? id + '/' + sub : id, r = rotas[chave];
 if (!r) { location.replace('#' + id); return; }
 if (r.tipo === 'hub') return telaHubModulo(chave);
 if (r.tipo === 'cad') { cadastros[r.spec].pai = [...trilhaDe(chave)]; return telaCadastro(r.spec); }
 if (r.tipo === 'wip') return telaEmBreve(r);
 if (r.tipo === 'custom') return r.tela();
 if (r.tipo === 'janela') {
  telaHubModulo(r.pai);
  const d = r.abrir();
  d.addEventListener('close', () => { if (location.hash === '#' + chave) location.hash = '#' + r.pai; }, {once:true});
 }
}
