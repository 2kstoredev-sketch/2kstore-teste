'use strict';
// Migração de dados: traz produtos, clientes e fornecedores de outro sistema (KStore, Excel, qualquer ERP) por planilha.
// Lê .xlsx/.xlsm (o próprio navegador descompacta, sem biblioteca), .csv e .txt (separador e acentuação detectados sozinhos).
// Passos: escolher o que importar → arquivo → conferir as colunas (já vêm ligadas pelo nome) → prévia com erros → importar.
// Registro que já existe (mesmo código, código de barras ou CPF/CNPJ) pode ser atualizado ou pulado.

const MIG_TIPOS = {
 produtos:{nome:'Produtos', tabela:'produtos', chaveExiste:['codigo', 'barras'], campos:[
  ['codigo', 'Código', 'cod codigo codproduto codigointerno codprod id idproduto'],
  ['descricao', 'Descrição', 'descricao produto nome nomeproduto descricaoproduto desc', true],
  ['barras', 'Código de barras (EAN)', 'barras codbarras codigodebarras codigobarras ean gtin ean13 codean'],
  ['referencia', 'Referência', 'referencia ref codfabricante'],
  ['precoVarejo', 'Preço de venda', 'preco precovenda venda precovarejo varejo valor valorvenda pvenda precounitario vlvenda', false, 'din'],
  ['custo', 'Custo', 'custo precocusto valorcusto pcusto', false, 'din'],
  ['precoAtacado', 'Preço de atacado', 'precoatacado atacado preco2', false, 'din'],
  ['qtdAtacado', 'Qtd. mínima do atacado', 'qtdatacado quantidadeatacado qtdminatacado', false, 'num'],
  ['estoque', 'Estoque atual', 'estoque saldo qtd quantidade estoqueatual saldoestoque', false, 'num'],
  ['minimo', 'Estoque mínimo', 'minimo estoqueminimo estmin', false, 'num'],
  ['unidade', 'Unidade (UN, KG, CX...)', 'unidade un und unid unidademedida'],
  ['categoria', 'Categoria / grupo', 'categoria grupo grupoproduto secao departamento familia'],
  ['setor', 'Setor de produção (cozinha, bar...)', 'setor setorproducao setorimpressao'],
  ['marca', 'Marca', 'marca fabricante'],
  ['ncm', 'NCM', 'ncm codncm'],
  ['cest', 'CEST', 'cest'],
  ['ativo', 'Ativo (S/N)', 'ativo situacao status'],
  ['descAlt', 'Descrição reduzida', 'descricaoreduzida descreduzida reduzida'],
  ['precoOferta', 'Preço de oferta', 'precooferta oferta promocao precopromocional', false, 'din'],
  ['preco3', 'Preço 3', 'preco3', false, 'din'], ['qtd3', 'Qtd. mínima do preço 3', 'qtdpreco3 quantidademinpreco3', false, 'num'],
  ['maximo', 'Estoque máximo', 'maximo estoquemaximo', false, 'num'], ['validadeDias', 'Validade (dias)', 'validade diasvalidade', false, 'num'],
  ['origem', 'Origem da mercadoria (0 a 8)', 'origem'], ['balanca', 'Produto de balança (S/N)', 'balanca enviabalanca pesavel'], ['precoVariavel', 'Preço variável (S/N)', 'precovariavel']]},
 clientes:{nome:'Clientes', tabela:'pessoas', chaveExiste:['cpf', 'codigo'], campos:[
  ['codigo', 'Código', 'cod codigo codcliente id idcliente'],
  ['nome', 'Nome ou razão social', 'nome razaosocial cliente nomecliente razao', true],
  ['fantasia', 'Nome fantasia', 'fantasia nomefantasia apelido'],
  ['cpf', 'CPF ou CNPJ', 'cpf cnpj cpfcnpj documento doc cnpjcpf'],
  ['rg', 'RG', 'rg identidade'],
  ['ie', 'Inscrição estadual', 'ie inscricaoestadual insc inscestadual'],
  ['nascimento', 'Nascimento', 'nascimento datanascimento dtnasc aniversario', false, 'data'],
  ['tel1', 'Celular / WhatsApp', 'celular whatsapp cel fone1 telefone1 celular1 tel1'],
  ['telefone', 'Telefone', 'telefone fone tel fone2 telefone2'],
  ['email', 'E-mail', 'email e-mail mail'],
  ['cep', 'CEP', 'cep'], ['endereco', 'Endereço', 'endereco logradouro rua'], ['numero', 'Número', 'numero num nro'], ['complemento', 'Complemento', 'complemento compl'],
  ['bairro', 'Bairro', 'bairro'], ['cidade', 'Cidade', 'cidade municipio'], ['uf', 'UF', 'uf estado'], ['ibge', 'Código IBGE', 'ibge codibge codmunicipio'],
  ['limiteCredito', 'Limite de crédito', 'limite limitecredito credito', false, 'din'], ['obs', 'Observações', 'obs observacao observacoes']]},
 receber:{nome:'Contas a receber (fiado)', tabela:'contasReceber', titulos:true, campos:[
  ['cliente', 'Cliente (nome)', 'cliente nome nomecliente razaosocial sacado', true],
  ['clienteDoc', 'CPF/CNPJ do cliente', 'cpf cnpj cpfcnpj documento'],
  ['titulo', 'Documento / descrição', 'documento doc titulo descricao historico numero numerodocumento nf'],
  ['emissao', 'Emissão', 'emissao dataemissao data datacompra datavenda', false, 'data'],
  ['vencimento', 'Vencimento', 'vencimento datavencimento venc', true, 'data'],
  ['valor', 'Valor', 'valor valortotal valorparcela total', true, 'din'],
  ['pago', 'Valor já recebido', 'pago valorpago recebido valorrecebido', false, 'din'],
  ['situacao', 'Situação (PG = pago)', 'situacao status pagamento quitado baixa']]},
 pagar:{nome:'Contas a pagar', tabela:'contasPagar', titulos:true, campos:[
  ['fornecedor', 'Fornecedor / credor', 'fornecedor credor nome razaosocial descricao favorecido', true],
  ['titulo', 'Documento / descrição', 'documento doc titulo numero numerodocumento nf boleto'],
  ['tipo', 'Tipo / histórico', 'tipo historico categoria plano planodecontas'],
  ['emissao', 'Emissão', 'emissao dataemissao data datadeemissao', false, 'data'],
  ['vencimento', 'Vencimento', 'vencimento datavencimento datadevencimento venc', true, 'data'],
  ['valor', 'Valor', 'valor valortotal valorparcela total', true, 'din'],
  ['pago', 'Valor já pago', 'pago valorpago', false, 'din'],
  ['situacao', 'Situação (PG = pago)', 'situacao status pagamento quitado baixa']]},
 fornecedores:{nome:'Fornecedores', tabela:'fornecedores', chaveExiste:['cpf', 'codigo'], campos:[
  ['codigo', 'Código', 'cod codigo codfornecedor id'],
  ['nome', 'Nome ou razão social', 'nome razaosocial fornecedor razao', true],
  ['cpf', 'CPF ou CNPJ', 'cnpj cpf cpfcnpj documento'], ['rg', 'IE ou RG', 'ie inscricaoestadual rg'],
  ['contato1', 'Contato 1', 'telefone fone contato tel celular'], ['contato2', 'Contato 2', 'contato2 fone2 telefone2'], ['email', 'E-mail', 'email'],
  ['cep', 'CEP', 'cep'], ['endereco', 'Endereço', 'endereco logradouro rua'], ['numero', 'Número', 'numero num'], ['complemento', 'Complemento', 'complemento'],
  ['bairro', 'Bairro', 'bairro'], ['cidade', 'Cidade', 'cidade municipio'], ['uf', 'UF', 'uf estado']]}
};
const migEstado = {fonte:'planilha', tipo:'produtos', arquivo:'', planilhas:[], planilha:0, linhas:[], cab:[], mapa:{}, modo:'atualizar', criarAux:true, estoqueNovo:true, resultado:null};
const migNorm = t => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]/g, '');

// ---------- leitura de arquivos ----------
function migTexto(buf) { try { return new TextDecoder('utf-8', {fatal:true}).decode(buf).replace(/^﻿/, ''); } catch { return new TextDecoder('windows-1252').decode(buf); } }
function migCsv(texto) {
 const prim = texto.split(/\r?\n/).find(l => l.trim()) ?? '', cand = [';', '\t', ',', '|'];
 const sep = cand.map(c => [c, prim.split(c).length]).sort((a, b) => b[1] - a[1])[0][0];
 const linhas = []; let lin = [], campo = '', aspas = false;
 for (let i = 0; i < texto.length; i++) {
  const c = texto[i];
  if (aspas) { if (c === '"') { if (texto[i + 1] === '"') { campo += '"'; i++; } else aspas = false; } else campo += c; continue; }
  if (c === '"' && campo === '') aspas = true;
  else if (c === sep) { lin.push(campo); campo = ''; }
  else if (c === '\n' || c === '\r') { if (c === '\r' && texto[i + 1] === '\n') i++; lin.push(campo); campo = ''; if (lin.some(x => x.trim() !== '')) linhas.push(lin); lin = []; }
  else campo += c;
 }
 lin.push(campo); if (lin.some(x => x.trim() !== '')) linhas.push(lin);
 return linhas;
}
// ZIP (formato do .xlsx) lido com o DecompressionStream do navegador.
async function migDescompactar(buf) {
 const v = new DataView(buf), u8 = new Uint8Array(buf), dec = new TextDecoder();
 let fim = -1; for (let i = buf.byteLength - 22; i >= Math.max(0, buf.byteLength - 66000); i--) if (v.getUint32(i, true) === 0x06054b50) { fim = i; break; }
 if (fim < 0) throw new ErroOperacao('O arquivo não parece ser uma planilha .xlsx válida.', 'Abra no Excel e salve de novo como "Pasta de Trabalho do Excel (.xlsx)" ou como CSV.');
 const total = v.getUint16(fim + 10, true); let p = v.getUint32(fim + 16, true); const arquivos = {};
 for (let n = 0; n < total; n++) {
  if (v.getUint32(p, true) !== 0x02014b50) break;
  const metodo = v.getUint16(p + 10, true), tam = v.getUint32(p + 20, true), lNome = v.getUint16(p + 28, true), lExtra = v.getUint16(p + 30, true), lCom = v.getUint16(p + 32, true), local = v.getUint32(p + 42, true);
  const nome = dec.decode(u8.subarray(p + 46, p + 46 + lNome)); p += 46 + lNome + lExtra + lCom;
  arquivos[nome] = async () => {
   const ini = local + 30 + v.getUint16(local + 26, true) + v.getUint16(local + 28, true), dados = u8.subarray(ini, ini + tam);
   if (metodo === 0) return dec.decode(dados);
   if (metodo !== 8) throw new Error('Compactação não suportada no arquivo ' + nome);
   if (typeof DecompressionStream === 'undefined') throw new ErroOperacao('Este navegador não abre .xlsx.', 'Atualize o Chrome/Edge ou salve a planilha como CSV.');
   return new Response(new Blob([dados]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text();
  };
 }
 return arquivos;
}
const migXml = t => new DOMParser().parseFromString(t, 'application/xml');
const migColuna = ref => { let n = 0; for (const ch of String(ref).replace(/\d+/g, '')) n = n * 26 + ch.charCodeAt(0) - 64; return n - 1; };
async function migXlsx(buf) {
 const z = await migDescompactar(buf);
 if (!z['xl/workbook.xml']) throw new ErroOperacao('Esta planilha não tem o formato do Excel.', 'Salve como .xlsx ou CSV e tente de novo.');
 const textoDe = k => (z[k] ? z[k]() : Promise.resolve(''));
 const compartilhadas = [...migXml(await textoDe('xl/sharedStrings.xml')).getElementsByTagName('si')].map(si => [...si.getElementsByTagName('t')].map(t => t.textContent).join(''));
 const rels = Object.fromEntries([...migXml(await textoDe('xl/_rels/workbook.xml.rels')).getElementsByTagName('Relationship')].map(r => [r.getAttribute('Id'), r.getAttribute('Target')]));
 const folhas = [...migXml(await textoDe('xl/workbook.xml')).getElementsByTagName('sheet')].map(s => ({nome:s.getAttribute('name'), alvo:rels[s.getAttribute('r:id')] || ''}));
 const planilhas = [];
 for (const f of folhas) {
  const cam = f.alvo.startsWith('/') ? f.alvo.slice(1) : 'xl/' + f.alvo.replace(/^\.\//, '');
  if (!z[cam]) continue;
  const linhas = [];
  for (const row of migXml(await z[cam]()).getElementsByTagName('row')) {
   const l = [];
   for (const c of row.getElementsByTagName('c')) {
    const t = c.getAttribute('t'), vv = c.getElementsByTagName('v')[0]?.textContent ?? '';
    const val = t === 's' ? (compartilhadas[Number(vv)] ?? '') : t === 'inlineStr' ? [...c.getElementsByTagName('t')].map(x => x.textContent).join('') : t === 'b' ? (vv === '1' ? 'S' : 'N') : vv;
    l[migColuna(c.getAttribute('r'))] = val;
   }
   if (l.some(x => String(x ?? '').trim() !== '')) linhas.push(Array.from(l, x => x ?? ''));
  }
  planilhas.push({nome:f.nome, linhas});
 }
 if (!planilhas.length) throw new ErroOperacao('Não achei nenhuma aba com dados nesta planilha.');
 return planilhas;
}
async function migLerArquivo(arq) {
 const ext = (arq.name.match(/\.([a-z0-9]+)$/i)?.[1] ?? '').toLowerCase();
 const conselho = {xls:'O .xls é o formato antigo do Excel (97-2003).', xlsb:'O .xlsb é o formato binário do Excel.', xltx:'O .xltx é um modelo do Excel, não uma planilha com dados.', ods:'O .ods é do LibreOffice.', pdf:'PDF não guarda as colunas: a leitura erraria preços e códigos.'}[ext];
 if (conselho) throw new ErroOperacao(conselho + ' Não importo este formato direto.', 'Abra o arquivo no Excel ou no LibreOffice e use "Salvar como" › "Pasta de Trabalho do Excel (.xlsx)" ou "CSV (separado por ponto e vírgula)". Depois escolha o arquivo novo aqui.');
 const buf = await arq.arrayBuffer();
 if (ext === 'xlsx' || ext === 'xlsm') return migXlsx(buf);
 if (['csv', 'txt', 'tsv', ''].includes(ext)) return [{nome:arq.name, linhas:migCsv(migTexto(buf))}];
 throw new ErroOperacao(`Formato .${ext} não reconhecido.`, 'Use .xlsx, .xlsm, .csv ou .txt.');
}

// ---------- colunas, valores e validação ----------
function migAutoMapa(tipo, cab) {
 const mapa = {}, usados = new Set(), ncab = cab.map(migNorm);
 for (const [campo, , sin] of MIG_TIPOS[tipo].campos) {
  const lista = sin.split(' ').map(migNorm);
  let i = ncab.findIndex((h, k) => !usados.has(k) && lista.includes(h));
  if (i < 0) i = ncab.findIndex((h, k) => !usados.has(k) && h && lista.some(s => s.length > 3 && h.startsWith(s)));
  if (i >= 0) { mapa[campo] = i; usados.add(i); }
 }
 return mapa;
}
function migNumero(v, din) {
 if (typeof v === 'number') return din ? Math.round(v * 100) : v;
 let t = String(v ?? '').trim(); if (!t) return null;
 if (/^-?\d+\.\d+$/.test(t) && !t.includes(',')) { const n = Number(t); return din ? Math.round(n * 100) : n; } // 12.50 vindo do Excel/CSV americano
 const n = numero(t); if (!Number.isFinite(n)) return NaN; return din ? Math.round(n * 100) : n;
}
function migData(v) {
 const t = String(v ?? '').trim(); if (!t) return '';
 if (/^\d{4,5}(\.\d+)?$/.test(t)) { const d = new Date(Date.UTC(1899, 11, 30) + Math.floor(Number(t)) * 864e5); return d.toISOString().slice(0, 10); } // número de série do Excel
 let m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/); if (m) { const a = m[3].length === 2 ? (Number(m[3]) > 30 ? '19' : '20') + m[3] : m[3]; return `${a}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`; }
 m = t.match(/^(\d{4})-(\d{2})-(\d{2})/); return m ? `${m[1]}-${m[2]}-${m[3]}` : '';
}
// Converte uma linha da planilha num registro da 2kStore. Devolve {reg, erros[], avisos[]}.
function migConverter(tipo, linha, mapa) {
 const def = MIG_TIPOS[tipo], reg = {}, erros = [], avisos = [];
 for (const [campo, rot, , obrig, fmt] of def.campos) {
  if (mapa[campo] === undefined || mapa[campo] === '') { if (obrig) erros.push(`${rot}: coluna não escolhida`); continue; }
  const bruto = linha[mapa[campo]], txt = String(bruto ?? '').trim();
  if (fmt === 'din' || fmt === 'num') { const n = migNumero(bruto, fmt === 'din'); if (n === null) continue; if (!Number.isFinite(n)) { erros.push(`${rot}: "${txt}" não é número`); continue; } if (n < 0 && campo !== 'estoque') { erros.push(`${rot}: negativo`); continue; } reg[campo] = n; continue; }
  if (fmt === 'data') { const d = migData(bruto); if (txt && !d) avisos.push(`${rot}: data "${txt}" ignorada`); if (d) reg[campo] = d; continue; }
  if (!txt) { if (obrig) erros.push(`${rot} vazio`); continue; }
  reg[campo] = txt;
 }
 if (def.titulos) {
  if (reg.valor !== undefined && !(reg.valor > 0)) erros.push('Valor zerado');
  const quitado = reg.situacao !== undefined && /^(pg|pago|paga|s|sim|quitado|quitada|baixado|liquidado|recebido|ok)$/.test(migNorm(reg.situacao));
  delete reg.situacao;
  if (quitado) reg.pago = reg.valor;
  if (reg.pago > reg.valor) reg.pago = reg.valor;
  if (reg.clienteDoc) reg.clienteDoc = soDigitos(reg.clienteDoc);
  if (!reg.titulo) reg.titulo = `Migração ${reg.vencimento || ''}`.trim();
  return {reg, erros, avisos};
 }
 if (tipo === 'produtos') {
  if (reg.descricao) reg.descricao = reg.descricao.slice(0, 120);
  if (reg.barras) { reg.barras = /e\+/i.test(reg.barras) ? (avisos.push(`Código de barras "${reg.barras}" veio em notação científica (formate a coluna como texto no Excel)`), '') : soDigitos(reg.barras) || reg.barras; if (reg.barras && /^\d+$/.test(reg.barras) && ![8, 12, 13, 14].includes(reg.barras.length)) avisos.push(`Código de barras com ${reg.barras.length} dígitos`); }
  if (reg.codigo) reg.codigo = String(reg.codigo).replace(/\.0+$/, '');
  if (reg.ncm) { const d = soDigitos(reg.ncm); if (d.length === 8) reg.ncm = d; else { avisos.push(`NCM "${reg.ncm}" ignorado (precisa de 8 números)`); delete reg.ncm; } }
  if (reg.cest) { const d = soDigitos(reg.cest); if (d.length === 7) reg.cest = d; else { avisos.push(`CEST "${reg.cest}" ignorado`); delete reg.cest; } }
  const sim = v => !/^(n|nao|inativo|i|0|false|desativado|bloqueado)$/.test(migNorm(v));
  if (reg.ativo !== undefined) reg.ativo = sim(reg.ativo);
  if (reg.balanca !== undefined || reg.precoVariavel !== undefined) { reg.flags = {}; if (reg.balanca !== undefined) reg.flags.balanca = sim(reg.balanca); if (reg.precoVariavel !== undefined) reg.flags.precoVariavel = sim(reg.precoVariavel); delete reg.balanca; delete reg.precoVariavel; }
  if (reg.origem !== undefined) { if (/^[0-8]$/.test(String(reg.origem).trim())) reg.origem = String(reg.origem).trim(); else { avisos.push(`Origem "${reg.origem}" ignorada`); delete reg.origem; } }
  if (reg.validadeDias !== undefined) reg.validadeDias = Math.round(reg.validadeDias);
  if (reg.precoVarejo === undefined) avisos.push('Sem preço de venda (fica R$ 0,00)');
 } else {
  if (reg.codigo) reg.codigo = String(reg.codigo).replace(/\.0+$/, '');
  if (reg.cpf) {
   const d = soDigitos(reg.cpf).padStart(reg.cpf.replace(/\D/g, '').length > 11 ? 14 : 11, '0');
   if (d.length === 14 ? validaCnpj(d) : validaCpf(d)) { reg.cpf = d; reg.juridica = d.length === 14; }
   else { avisos.push(`CPF/CNPJ "${reg.cpf}" inválido: importado sem documento`); delete reg.cpf; }
  }
  for (const k of ['tel1', 'telefone', 'contato1', 'contato2', 'cep', 'ie', 'ibge']) if (reg[k]) reg[k] = soDigitos(reg[k]);
  if (reg.uf) { const u = String(reg.uf).toUpperCase().slice(0, 2); if (UFS.includes(u)) reg.uf = u; else { avisos.push(`UF "${reg.uf}" ignorada`); delete reg.uf; } }
  if (reg.email && !/^\S+@\S+\.\S+$/.test(reg.email)) { avisos.push(`E-mail "${reg.email}" ignorado`); delete reg.email; }
  if (reg.ibge && reg.ibge.length !== 7) delete reg.ibge;
 }
 return {reg, erros, avisos};
}

// ---------- importação em lote (uma gravação por tabela, ganchos para sincronizar e auditar) ----------
function migAuxiliar(nomeTabela, nome, criar, novos, campoNome = 'nome', extra = {}) {
 const t = tabela(nomeTabela), n = migNorm(nome);
 const ja = [...t.todos(), ...novos].find(x => migNorm(x[campoNome]) === n || migNorm(x.sigla) === n);
 if (ja) return ja.id;
 if (!criar) return '';
 const r = {id:novoId(), [campoNome]:String(nome).slice(0, 60), ativo:true, ...extra}; novos.push(r); return r.id;
}
// Contas a receber / a pagar: cada linha vira um título; o que já foi pago entra como baixa. Não duplica (mesma pessoa, documento, vencimento e valor).
function migImportarTitulos() {
 const e = migEstado, def = MIG_TIPOS[e.tipo], t = tabela(def.tabela), lista = t.todos(), agora = new Date().toISOString(), quem = e.tipo === 'pagar' ? 'fornecedor' : 'cliente';
 const res = {criados:0, atualizados:0, pulados:0, erros:[], avisos:0}, chave = r => [migNorm(r[quem]), migNorm(r.titulo), r.vencimento, r.valor].join('|');
 const existentes = new Map(lista.map(x => [chave(x), x]));
 const pessoas = e.tipo === 'pagar' ? tabela('fornecedores').todos() : tabela('pessoas').todos(), porDoc = new Map(), porNome = new Map();
 for (const p of pessoas) { const d = soDigitos(p.cpf || ''); if (d) porDoc.set(d, p); porNome.set(migNorm(p.nome), p); }
 const novos = [];
 e.linhas.forEach((linha, i) => {
  const {reg, erros, avisos} = migConverter(e.tipo, linha, e.mapa); res.avisos += avisos.length;
  if (erros.length) { res.erros.push({linha:i + 2 + (e.linhaCab || 0), motivo:erros.join('; '), dados:linha.join(' | ').slice(0, 200)}); return; }
  if (existentes.has(chave(reg))) { res.pulados++; return; }
  const pes = (reg.clienteDoc && porDoc.get(reg.clienteDoc)) || porNome.get(migNorm(reg[quem]));
  const pago = Math.round(reg.pago || 0), r = {id:novoId(), [quem]:pes?.nome || reg[quem], [quem + 'Id']:pes?.id ?? '', ...(reg.clienteDoc ? {clienteDoc:reg.clienteDoc} : {}), titulo:reg.titulo, tipo:reg.tipo || '',
   emissao:reg.emissao || reg.vencimento, vencimento:reg.vencimento, valor:reg.valor, pago, baixas:pago > 0 ? [{id:novoId(), data:reg.vencimento, em:reg.vencimento + 'T12:00:00', valor:pago, forma:'Migração'}] : [], dataPagamento:pago > 0 ? reg.vencimento + 'T12:00:00' : '', forma:pago > 0 ? 'Migração' : '',
   criadoEm:agora, atualizadoEm:agora, versao:1, origemMigracao:e.arquivo};
  lista.push(r); novos.push(r); existentes.set(chave(r), r); res.criados++;
 });
 globalThis.migracaoEmLote = true; if (typeof svcLoteIniciar === 'function') svcLoteIniciar();
 try {
  try { t.substituir(lista); } catch { throw new ErroOperacao('O armazenamento deste computador encheu antes de terminar.', 'Importe em partes menores. Nada desta importação foi gravado.'); }
  for (const r of novos) avisarGanchos('salvar', def.tabela, r, null);
 } finally { globalThis.migracaoEmLote = false; if (typeof svcLoteFechar === 'function') svcLoteFechar(); }
 if (typeof auditar === 'function') auditar('financeiro', 'Migração de dados', `${def.nome}: ${res.criados} novos, ${res.pulados} já existiam, ${res.erros.length} com erro (${e.arquivo})`, {tabela:def.tabela});
 return res;
}
function migImportar() {
 if (MIG_TIPOS[migEstado.tipo].titulos) return migImportarTitulos();
 const e = migEstado, def = MIG_TIPOS[e.tipo], t = tabela(def.tabela), lista = t.todos(), agora = new Date().toISOString();
 const res = {criados:0, atualizados:0, pulados:0, erros:[], avisos:0};
 const porCod = new Map(), porBar = new Map(), porDoc = new Map();
 for (const x of lista) { if (x.codigo) porCod.set(String(x.codigo), x); if (x.barras) porBar.set(String(x.barras), x); const d = soDigitos(x.cpf || x.documento || ''); if (d) porDoc.set(d, x); }
 const novosAux = {categorias:[], marcas:[], unidades:[], setores:[]}, mudados = [], doLote = new Set();
 let prox = lista.reduce((m, x) => Math.max(m, /^\d+$/.test(x.codigo ?? '') ? Number(x.codigo) : 0), 0);
 e.linhas.forEach((linha, i) => {
  const {reg, erros, avisos} = migConverter(e.tipo, linha, e.mapa);
  res.avisos += avisos.length;
  if (erros.length) { res.erros.push({linha:i + 2 + (e.linhaCab || 0), motivo:erros.join('; '), dados:linha.join(' | ').slice(0, 200)}); return; }
  if (e.tipo === 'produtos') {
   if (reg.unidade) { reg.unidadeId = migAuxiliar('unidades', reg.unidade.toUpperCase(), e.criarAux, novosAux.unidades, 'sigla', {nome:reg.unidade.toUpperCase(), fracionavel:/^(kg|g|l|ml|m|mt|lt)$/i.test(reg.unidade)}) || 'u-un'; delete reg.unidade; }
   if (reg.categoria) { reg.categoriaId = migAuxiliar('categorias', reg.categoria, e.criarAux, novosAux.categorias); delete reg.categoria; }
   if (reg.marca) { reg.marcaId = migAuxiliar('marcas', reg.marca, e.criarAux, novosAux.marcas); delete reg.marca; }
   if (reg.setor) { const sid = migAuxiliar('setores', reg.setor, e.criarAux, novosAux.setores); reg.setores = sid ? [sid] : []; delete reg.setor; }
  }
  const doc = soDigitos(reg.cpf || '');
  let ja = (e.tipo === 'produtos' ? ((reg.codigo && porCod.get(reg.codigo)) || (reg.barras && porBar.get(reg.barras))) : ((doc && porDoc.get(doc)) || (reg.codigo && porCod.get(reg.codigo)))) || null;
  // Dois produtos diferentes do sistema antigo com o MESMO código de barras: não junta (perderia um produto e o estoque dele).
  // O segundo entra sem o código de barras e com uma observação, para a loja conferir.
  if (ja && e.tipo === 'produtos' && doLote.has(ja) && reg.codigo && String(ja.codigo) !== String(reg.codigo) && reg.barras && porBar.get(reg.barras) === ja) {
   reg.observacoes = `${reg.observacoes ? reg.observacoes + '\n' : ''}Código de barras ${reg.barras} repetido no sistema antigo (também no produto ${ja.codigo}). Confira e cadastre o código certo.`;
   reg.barras = ''; res.avisos++; (res.barrasRepetidas ??= []).push(reg.codigo); ja = null;
  }
  if (ja) {
   if (e.modo === 'pular') { res.pulados++; return; }
   const {estoque, codigo, ...resto} = reg; // código não muda; saldo de quem já existe só muda por movimento de estoque
   const antes = {...ja}; if (resto.flags) resto.flags = {...(ja.flags ?? {}), ...resto.flags}; Object.assign(ja, resto, {atualizadoEm:agora, versao:(ja.versao || 1) + 1}); mudados.push([ja, antes]); res.atualizados++;
   return;
  }
  if (!reg.codigo || porCod.has(reg.codigo)) reg.codigo = String(++prox); else if (/^\d+$/.test(reg.codigo)) prox = Math.max(prox, Number(reg.codigo));
  const novo = {...(e.tipo === 'produtos' ? {tipo:'venda', ativo:true, unidadeId:'u-un', precoVarejo:0, custo:0, estoque:0} : e.tipo === 'clientes' ? {cliente:true, ativo:true, juridica:false} : {juridica:false}), ...reg, id:novoId(), criadoEm:agora, atualizadoEm:agora, versao:1, origemMigracao:e.arquivo};
  if (e.tipo === 'produtos' && !e.estoqueNovo) novo.estoque = 0;
  lista.push(novo); mudados.push([novo, null]); res.criados++; doLote.add(novo);
  porCod.set(novo.codigo, novo); if (novo.barras) porBar.set(novo.barras, novo); if (doc) porDoc.set(doc, novo);
 });
 globalThis.migracaoEmLote = true; if (typeof svcLoteIniciar === 'function') svcLoteIniciar();
 try {
 for (const [nomeT, novos] of Object.entries(novosAux)) if (novos.length) { const ta = tabela(nomeT), l = ta.todos(); for (const r of novos) { r.criadoEm = r.atualizadoEm = agora; r.versao = 1; l.push(r); } ta.substituir(l); for (const r of novos) avisarGanchos('salvar', nomeT, r, null); }
 try { t.substituir(lista); }
 catch (err) { throw new ErroOperacao('O armazenamento deste computador encheu antes de terminar.', 'Importe em partes menores ou ligue a rede de caixas (2K Service) e importe pelo servidor. Nada desta importação foi gravado.'); }
 for (const [r, antes] of mudados) avisarGanchos('salvar', def.tabela, r, antes);
 if (e.tipo === 'produtos' && e.estoqueNovo) { // saldo inicial: grava todos os movimentos de uma vez (o saldo já veio no produto)
  const tm = tabela('movEstoque'), lm = tm.todos(), novosMov = [];
  for (const [r, antes] of mudados) if (!antes && r.estoque) novosMov.push({id:novoId(), data:agora, produtoId:r.id, descricao:r.descricao, tipo:'implantacao', qtd:r.estoque, saldo:r.estoque, usuario:nomeUsuario(), motivo:'Saldo inicial da migração (' + e.arquivo + ')', semDelta:true, criadoEm:agora, atualizadoEm:agora, versao:1});
  if (novosMov.length) { tm.substituir([...lm, ...novosMov]); for (const m of novosMov) avisarGanchos('salvar', 'movEstoque', m, null); }
 }
 } finally { globalThis.migracaoEmLote = false; if (typeof svcLoteFechar === 'function') svcLoteFechar(); }
 res.novosAux = Object.fromEntries(Object.entries(novosAux).map(([k, v]) => [k, v.length]));
 if (typeof auditar === 'function') auditar('cadastro', 'Migração de dados', `${def.nome}: ${res.criados} novos, ${res.atualizados} atualizados, ${res.pulados} pulados, ${res.erros.length} com erro (${e.arquivo})`, {tabela:def.tabela});
 return res;
}

// ---------- modelos ----------
const MIG_EXEMPLOS = {
 produtos:[['1', 'ARROZ TIPO 1 5KG', '7896006716112', '', '27,90', '21,50', '25,90', '10', '48', '6', 'UN', 'MERCEARIA', 'CAMIL', '10063021', '', 'S'], ['2', 'QUEIJO COALHO KG', '', '', '39,90', '28,00', '', '', '12,350', '2', 'KG', 'FRIOS', '', '04069090', '', 'S']],
 clientes:[['1', 'MARIA DA SILVA', '', '52998224725', '', '', '15/03/1985', '85999990000', '', 'maria@email.com', '60000000', 'RUA DAS FLORES', '120', 'APTO 2', 'CENTRO', 'FORTALEZA', 'CE', '2304400', '500,00', 'CLIENTE ANTIGO']],
 receber:[['MARIA DA SILVA', '52998224725', 'VENDA 1520', '05/06/2026', '05/07/2026', '150,00', '50,00', ''], ['JOSE SOUZA', '', 'FIADO JUNHO', '10/06/2026', '10/07/2026', '80,00', '', '']],
 pagar:[['DISTRIBUIDORA EXEMPLO LTDA', 'BOLETO 7788', 'FORNECEDORES', '27/05/2026', '10/06/2026', '1.174,50', '', 'PG'], ['COMPANHIA DE ENERGIA', 'CONTA DE LUZ', 'DESPESAS FIXAS', '01/06/2026', '15/06/2026', '542,67', '', '']],
 fornecedores:[['1', 'DISTRIBUIDORA EXEMPLO LTDA', '11222333000181', '123456789', '8532320000', '', 'compras@exemplo.com', '60000000', 'AV. BRASIL', '1000', '', 'CENTRO', 'FORTALEZA', 'CE']]
};
function migBaixarModelo(tipo) {
 const def = MIG_TIPOS[tipo], cab = def.campos.map(c => c[1].replace(/\s*\(.*\)/, '').toUpperCase());
 const lin = [cab, ...MIG_EXEMPLOS[tipo]].map(l => l.map(v => /[;"\n]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v).join(';'));
 baixarArquivo(lin.join('\r\n') + '\r\n', `modelo-importacao-${tipo}.csv`);
}

// ---------- tela ----------
function telaMigracao() {
 const e = migEstado, def = MIG_TIPOS[e.tipo];
 const opt = (v, t, s) => `<option value="${esc(v)}" ${s ? 'selected' : ''}>${esc(t)}</option>`;
 let html = cabecalho(ic.config, [['Configurações', '#configuracoes'], ['Migração de dados']]) + `
 <p class="muted">Traga os cadastros do sistema antigo (KStore ou outro) por planilha. No sistema antigo, exporte a lista para Excel/CSV. Aqui, escolha o arquivo: as colunas já vêm ligadas pelo nome, você confere a prévia e importa. Faça um backup antes (Configurações › Backup).</p>
 <div class="linha" style="gap:8px;margin-bottom:12px">${[['planilha', 'Planilha (Excel/CSV)'], ['kstore', 'Banco do KStore (.FDB)'], ['rp', 'Backup do RP Food']].map(([v, t]) => `<button type="button" class="botao ${e.fonte === v ? 'primario' : ''}" data-fonte="${v}">${t}</button>`).join('')}</div>`;
 if (e.fonte === 'kstore' || e.fonte === 'rp') { tela.innerHTML = html + telaKstoreHtml(); ligarFonte(); ligarTelaKstore(); return; }
 html += `<div class="campos"><label>O que importar<select id="mgTipo">${Object.entries(MIG_TIPOS).map(([k, d]) => opt(k, d.nome, k === e.tipo)).join('')}</select></label>
 <label>Arquivo (.xlsx, .xlsm, .csv ou .txt)<input type="file" id="mgArq" accept=".xlsx,.xlsm,.csv,.txt,.tsv,.xls,.xlsb,.ods,.pdf"></label>
 <div class="acoes"><button type="button" class="botao" id="mgModelo">Baixar planilha modelo de ${esc(def.nome.toLowerCase())}</button></div></div>
 <details class="svc-sec"><summary>Quais arquivos servem e para que serve cada um</summary><ul class="muted">
  <li><b>.xlsx / .xlsm</b> (Excel): o melhor. Use a primeira linha para os títulos das colunas. Formate código de barras e CPF como <i>Texto</i> para não perder zeros nem virar 7,89E+12.</li>
  <li><b>.csv / .txt</b>: exportação mais comum de sistemas antigos. Separador ; , tab ou | e acentuação (UTF-8 ou Windows) são detectados sozinhos.</li>
  <li><b>.xls, .xlsb, .ods, .xltx</b>: abra no Excel/LibreOffice e salve como .xlsx ou CSV.</li>
  <li><b>.pdf</b>: não serve para importar (não guarda colunas). Peça ao sistema antigo a exportação em Excel/CSV.</li>
  <li>Valores: aceita 1.234,56 e 1234.56. Estoque com vírgula (12,350 kg). Datas 15/03/1985.</li></ul></details>`;
 if (e.linhas.length || e.cab.length) {
  const cols = e.cab.map((h, i) => [i, `${String.fromCharCode(65 + (i % 26))}${i >= 26 ? Math.floor(i / 26) : ''} · ${h || '(sem título)'}`]);
  html += `<h3>${esc(e.arquivo)} · ${e.linhas.length} linha(s)</h3>${e.planilhas.length > 1 ? `<label>Aba da planilha<select id="mgAba">${e.planilhas.map((p, i) => opt(i, `${p.nome} (${p.linhas.length} linhas)`, i === e.planilha)).join('')}</select></label>` : ''}
  <h4>Colunas</h4><div class="campos">${def.campos.map(([c, r, , ob]) => `<label>${esc(r)}${ob ? ' *' : ''}<select data-mapa="${c}">${opt('', '(não importar)', e.mapa[c] === undefined)}${cols.map(([i, t]) => opt(i, t, e.mapa[c] === i)).join('')}</select></label>`).join('')}</div>
  ${MIG_TIPOS[e.tipo].titulos ? `<h4>Opções</h4><p class="muted">Cada linha vira um título. O valor já pago entra como baixa ("Migração"). Títulos iguais (mesma pessoa, documento, vencimento e valor) não são duplicados se importar de novo. O cliente/fornecedor é ligado ao cadastro pelo CPF/CNPJ ou pelo nome.</p>` : `<h4>Opções</h4><div class="campos"><label>Se o registro já existir (mesmo ${e.tipo === 'produtos' ? 'código ou código de barras' : 'CPF/CNPJ ou código'})<select id="mgModo">${opt('atualizar', 'Atualizar com os dados da planilha', e.modo === 'atualizar')}${opt('pular', 'Pular (não mexer)', e.modo === 'pular')}</select></label>
  ${e.tipo === 'produtos' ? `<label class="chave"><input type="checkbox" id="mgAux" ${e.criarAux ? 'checked' : ''}><span class="trilho"></span> Criar categorias, marcas e unidades que não existirem</label><label class="chave"><input type="checkbox" id="mgEst" ${e.estoqueNovo ? 'checked' : ''}><span class="trilho"></span> Importar o estoque dos produtos novos (gera movimento "saldo inicial")</label>` : ''}</div>`}`;
  const amostra = e.linhas.slice(0, 15).map((l, i) => ({i, ...migConverter(e.tipo, l, e.mapa)}));
  const todos = e.linhas.map(l => migConverter(e.tipo, l, e.mapa)), nErr = todos.filter(x => x.erros.length).length, nAv = todos.reduce((s, x) => s + x.avisos.length, 0);
  const visiveis = def.campos.filter(([c]) => e.mapa[c] !== undefined).map(([c, r]) => [c, r]);
  const mostra = (c, v) => v === undefined ? '' : ['precoVarejo', 'custo', 'precoAtacado', 'limiteCredito', 'valor', 'pago', 'precoOferta', 'preco3'].includes(c) ? brl(v) : typeof v === 'number' ? fmtNum(v, 3).replace(/,?0+$/, '') : typeof v === 'boolean' ? (v ? 'Sim' : 'Não') : String(v);
  html += `<h4>Prévia (15 primeiras) · <span class="${nErr ? 'erro' : ''}">${nErr} linha(s) com erro</span> · ${nAv} aviso(s)</h4>
  <div class="tabela-area"><table><thead><tr><th>Linha</th><th>Situação</th>${visiveis.map(([, r]) => `<th>${esc(r)}</th>`).join('')}</tr></thead><tbody>${amostra.map(x => `<tr><td>${x.i + 2 + (e.linhaCab || 0)}</td><td style="color:${x.erros.length ? '#f87171' : x.avisos.length ? '#fbbf24' : '#34d399'};font-weight:600">${x.erros.length ? '✖ ' : x.avisos.length ? '⚠ ' : '✔ '}${esc(x.erros.join('; ') || x.avisos.join('; ') || 'OK')}</td>${visiveis.map(([c]) => `<td>${esc(mostra(c, x.reg[c] ?? x.reg[c + 'Id']))}</td>`).join('')}</tr>`).join('')}</tbody></table></div>
  <div class="acoes"><button type="button" class="botao primario" id="mgImportar">Importar ${e.linhas.length - nErr} ${esc(def.nome.toLowerCase())}</button> <button type="button" class="botao" id="mgLimpar">Trocar arquivo</button></div>`;
 }
 if (e.resultado) {
  const r = e.resultado;
  html += `<div class="svc-sec" style="padding:12px;margin-top:12px" id="mgRes"><h3>Importação concluída</h3><p><b>${r.criados}</b> novo(s) · <b>${r.atualizados}</b> atualizado(s) · <b>${r.pulados}</b> pulado(s) · <b class="${r.erros.length ? 'erro' : ''}">${r.erros.length}</b> com erro${r.novosAux ? ` · criados: ${r.novosAux.categorias || 0} categoria(s), ${r.novosAux.marcas || 0} marca(s), ${r.novosAux.unidades || 0} unidade(s), ${r.novosAux.setores || 0} setor(es)` : ''}</p>${r.barrasRepetidas?.length ? `<p class="muted">⚠ ${r.barrasRepetidas.length} produto(s) com código de barras repetido entraram sem o código de barras (há uma observação no cadastro): ${esc(r.barrasRepetidas.slice(0, 20).join(', '))}${r.barrasRepetidas.length > 20 ? '…' : ''}.</p>` : ''}${r.erros.length ? '<button type="button" class="botao" id="mgErros">Baixar as linhas com erro (CSV)</button>' : ''}</div>`;
 }
 tela.innerHTML = html; ligarFonte();
 el('mgTipo').onchange = ev => { e.tipo = ev.target.value; if (e.planilhas.length) migUsarAba(); else e.mapa = {}; e.resultado = null; telaMigracao(); };
 el('mgModelo').onclick = () => migBaixarModelo(e.tipo);
 el('mgArq').onchange = async ev => {
  const f = ev.target.files[0]; if (!f) return;
  try {
   e.planilhas = await migLerArquivo(f); e.arquivo = f.name; e.planilha = Math.max(0, e.planilhas.findIndex(p => p.linhas.length > 1));
   migUsarAba(); e.resultado = null; telaMigracao();
  } catch (err) { aviso(textoOperacao(err), true); if (!ehOperacional(err)) logErros.gravar('migracao', err.message, err.stack); }
 };
 el('mgAba')?.addEventListener('change', ev => { e.planilha = Number(ev.target.value); migUsarAba(); telaMigracao(); });
 for (const s of tela.querySelectorAll('[data-mapa]')) s.onchange = () => { if (s.value === '') delete e.mapa[s.dataset.mapa]; else e.mapa[s.dataset.mapa] = Number(s.value); telaMigracao(); };
 el('mgModo')?.addEventListener('change', ev => { e.modo = ev.target.value; });
 el('mgAux')?.addEventListener('change', ev => { e.criarAux = ev.target.checked; });
 el('mgEst')?.addEventListener('change', ev => { e.estoqueNovo = ev.target.checked; });
 el('mgLimpar')?.addEventListener('click', () => { Object.assign(e, {arquivo:'', planilhas:[], linhas:[], cab:[], mapa:{}, resultado:null}); telaMigracao(); });
 el('mgImportar')?.addEventListener('click', async () => {
  if (!await confirmar(`Importar ${def.nome.toLowerCase()} de "${e.arquivo}"? ${e.modo === 'atualizar' ? 'Os que já existem serão ATUALIZADOS com os dados da planilha.' : 'Os que já existem serão pulados.'}`, {titulo:'Migração de dados', ok:'Importar'})) return;
  try { e.resultado = migImportar(); e.linhas = []; e.cab = []; telaMigracao(); aviso(`${e.resultado.criados + e.resultado.atualizados} registro(s) importado(s).`); el('mgRes')?.scrollIntoView(); }
  catch (err) { aviso(textoOperacao(err), true); if (!ehOperacional(err)) logErros.gravar('migracao', err.message, err.stack); }
 });
 el('mgErros')?.addEventListener('click', () => baixarArquivo(['LINHA;MOTIVO;DADOS', ...e.resultado.erros.map(x => [x.linha, x.motivo, x.dados].map(v => `"${String(v).replace(/"/g, '""')}"`).join(';'))].join('\r\n'), 'linhas-com-erro.csv'));
}
function ligarFonte() { for (const b of tela.querySelectorAll('[data-fonte]')) b.onclick = () => { if (migEstado.fonte !== b.dataset.fonte) Object.assign(ksEstado, {dados:null, resultado:null, conferencia:null}); migEstado.fonte = b.dataset.fonte; telaMigracao(); }; }
// Acha a linha dos títulos das colunas (relatórios exportados costumam ter título, período e linhas em branco antes).
function migLinhaCabecalho(tipo, l) {
 let melhor = 0, pontos = -1;
 for (let i = 0; i < Math.min(25, l.length); i++) { const n = Object.keys(migAutoMapa(tipo, (l[i] ?? []).map(x => String(x ?? '').trim()))).length, cheias = (l[i] ?? []).filter(x => String(x ?? '').trim()).length; const p = n * 10 + Math.min(cheias, 9); if (n >= 2 && p > pontos) { pontos = p; melhor = i; } }
 return melhor;
}
function migUsarAba() {
 const e = migEstado, l = e.planilhas[e.planilha]?.linhas ?? [], c = migLinhaCabecalho(e.tipo, l);
 e.linhaCab = c; e.cab = (l[c] ?? []).map(x => String(x ?? '').trim());
 e.linhas = l.slice(c + 1).filter(r => !(/\btotal\b|registros?:|cadastrad[oa]s:/i.test(r.join(' ')) && r.filter(x => String(x ?? '').trim()).length <= 3)); // rodapé de relatório ("TOTAL DE PRODUTOS: 169")
 e.mapa = migAutoMapa(e.tipo, e.cab);
}
rota('configuracoes/migracao', {nome:'Migração de dados (planilhas)', icone:'config', tipo:'custom', pai:'configuracoes', tela:telaMigracao});
if (rotas.configuracoes && !rotas.configuracoes.itens.includes('configuracoes/migracao')) rotas.configuracoes.itens.push('configuracoes/migracao');
