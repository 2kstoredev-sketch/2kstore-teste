'use strict';
// Migração direta do banco do KStore (arquivo .FDB do Firebird 3), sem precisar do Firebird instalado:
// o próprio navegador lê as páginas do arquivo, os metadados (tabelas, colunas e formatos de registro) e os registros.
// Traz produtos (com unidade, seção/grupo, marca, código de barras e estoque), clientes e fornecedores para a 2kStore,
// passando pela mesma importação das planilhas (atualizar/pular, conferências e auditoria).
// Use uma CÓPIA do banco feita com o KStore e o serviço do Firebird parados (ou restaurada de um backup).

const KS_TABELAS = ['PRODUTO', 'ESTOQUE', 'UNIDADE_MEDIDA', 'SECAO', 'GRUPO', 'SUBGRUPO', 'MARCA', 'CODIGO_BARRA', 'CLIENTE', 'FORNECEDOR', 'LOJA', 'SETOR',
 'CONTA_RECEBER', 'CONTA_RECEBER_PARCELA', 'CONTA_RECEBER_PAGAMENTO', 'CONTA_PAGAR', 'CONTA_PAGAR_PARCELA', 'CONTA_PAGAR_PAGAMENTO', 'TIPO_CONTA_PAGAR',
 'PEDIDO_VENDA', 'PEDIDO_VENDA_ITEM'];

// ---------- KStore → 2kStore ----------
const ksTxt = v => (v === null || v === undefined ? '' : String(v).trim());
function ksMontar(fdb) {
 const t = n => fdb.tabela(n), porId = l => new Map(l.map(x => [x.ID, x]));
 const un = porId(t('UNIDADE_MEDIDA')), sec = porId(t('SECAO')), gru = porId(t('GRUPO')), mar = porId(t('MARCA'));
 const est = new Map(); for (const e of t('ESTOQUE')) est.set(e.PRODUTO_ID, (est.get(e.PRODUTO_ID) ?? 0) + (Number(e.QUANTIDADE) || 0));
 const bar = new Map(); for (const c of t('CODIGO_BARRA')) if (c.CODIGO_BARRA && !bar.has(c.PRODUTO_ID)) bar.set(c.PRODUTO_ID, ksTxt(c.CODIGO_BARRA));
 const sn = v => (v ? 'S' : 'N');
 const produtos = t('PRODUTO').filter(p => ksTxt(p.DESCRICAO)).map(p => ({
  codigo:ksTxt(p.ID), descricao:ksTxt(p.DESCRICAO), descAlt:ksTxt(p.DESCRICAO_REDUZIDA), barras:bar.get(p.ID) ?? '', referencia:ksTxt(p.COD_AUXILIAR_1),
  precoVarejo:p.PRECO_VAREJO ?? 0, precoOferta:p.PRECO_OFERTA || '', custo:p.CUSTO ?? 0, precoAtacado:p.PRECO2 || '', qtdAtacado:p.QUANTIDADE_MIN_PRECO2 || '', preco3:p.PRECO3 || '', qtd3:p.QUANTIDADE_MIN_PRECO3 || '',
  estoque:est.get(p.ID) ?? 0, minimo:p.ESTOQUE_MINIMO || '', maximo:p.ESTOQUE_MAXIMO || '', validadeDias:p.DIAS_VALIDADE || '',
  unidade:ksTxt(un.get(p.UNIDADE_MEDIDA_ID)?.SIGLA) || 'UN', categoria:ksTxt(gru.get(p.GRUPO_ID)?.DESCRICAO) || ksTxt(sec.get(p.SECAO_ID)?.DESCRICAO), marca:ksTxt(mar.get(p.MARCA_ID)?.NOME),
  ncm:ksTxt(p.NCM), cest:ksTxt(p.CEST), origem:ksTxt(p.ORIGEM ?? ''), ativo:sn(p.STATUS !== false), balanca:sn(p.ENVIA_BALANCA), precoVariavel:sn(p.PRECO_VARIAVEL)}));
 const pessoa = (c, cli) => {
  const doc = ksTxt(c.CPF_CNPJ), pj = !!c.PESSOA_JURIDICA || doc.replace(/\D/g, '').length === 14, ierg = ksTxt(c.RG_INSCRICAO_ESTADUAL);
  return {codigo:ksTxt(c.ID), nome:ksTxt(c.NOME_RAZAO_SOCIAL), fantasia:ksTxt(c.NOME_FANTASIA), cpf:doc, ...(cli ? {rg:pj ? '' : ierg, ie:pj ? ierg : '', nascimento:ksTxt(c.NASCIMENTO), tel1:ksTxt(c.WHATSAPP) || ksTxt(c.TELEFONE), telefone:ksTxt(c.TELEFONE2) || (c.WHATSAPP ? ksTxt(c.TELEFONE) : ''), limiteCredito:c.LIMITE || '', obs:ksTxt(c.OBSERVACAO)} : {rg:ierg, contato1:ksTxt(c.TELEFONE) || ksTxt(c.WHATSAPP), contato2:ksTxt(c.TELEFONE2)}),
   email:ksTxt(c.EMAIL), cep:ksTxt(c.CEP), endereco:ksTxt(c.LOGRADOURO), numero:ksTxt(c.NUMERO), complemento:ksTxt(c.COMPLEMENTO), bairro:ksTxt(c.BAIRRO), cidade:ksTxt(c.LOCALIDADE), uf:ksTxt(c.UF), ...(cli ? {ibge:ksTxt(c.CODIGO_MUNICIPIO)} : {})};
 };
 const clientes = t('CLIENTE').filter(c => ksTxt(c.NOME_RAZAO_SOCIAL) && !(/^consumidor( final)?$/i.test(ksTxt(c.NOME_RAZAO_SOCIAL)) && !ksTxt(c.CPF_CNPJ))).map(c => pessoa(c, true));
 const fornecedores = t('FORNECEDOR').filter(c => ksTxt(c.NOME_RAZAO_SOCIAL)).map(c => pessoa(c, false));
 const clis = porId(t('CLIENTE')), fors = porId(t('FORNECEDOR')), tiposCP = porId(t('TIPO_CONTA_PAGAR'));
 const pagoCR = new Map(); for (const g of t('CONTA_RECEBER_PAGAMENTO')) pagoCR.set(g.PARCELA_ID, (pagoCR.get(g.PARCELA_ID) ?? 0) + (Number(g.VALOR_PAGO) || 0));
 const contasCR = porId(t('CONTA_RECEBER'));
 const receber = t('CONTA_RECEBER_PARCELA').filter(pa => pa.STATUS === 1 && contasCR.get(pa.CONTA_RECEBER_ID)?.STATUS !== 3).map(pa => {
  const c = contasCR.get(pa.CONTA_RECEBER_ID) ?? {}, cl = clis.get(c.CLIENTE_ID) ?? {}, pago = Math.min(Number(pa.VALOR) || 0, Math.round((pagoCR.get(pa.ID) ?? 0) * 100) / 100);
  return {cliente:ksTxt(cl.NOME_RAZAO_SOCIAL) || `Cliente ${c.CLIENTE_ID ?? ''}`, clienteDoc:ksTxt(cl.CPF_CNPJ), titulo:`KStore conta ${c.ID ?? pa.CONTA_RECEBER_ID}${c.SEQUENCIAL ? ' (venda ' + c.SEQUENCIAL + ')' : ''} · parcela ${pa.NUMERO_PARCELA ?? 1}`, emissao:ksTxt(c.DATA), vencimento:ksTxt(pa.VENCIMENTO), valor:Number(pa.VALOR) || 0, pago:pago || ''};
 }).filter(r => r.valor > 0 && r.vencimento);
 const pagoCP = new Map(); for (const g of t('CONTA_PAGAR_PAGAMENTO')) pagoCP.set(g.PARCELA_ID, (pagoCP.get(g.PARCELA_ID) ?? 0) + (Number(g.TOTAL) || 0));
 const contasCP = porId(t('CONTA_PAGAR'));
 const pagar = t('CONTA_PAGAR_PARCELA').filter(pa => pa.STATUS === 1 && contasCP.get(pa.CONTA_PAGAR_ID)?.STATUS !== 3).map(pa => {
  const c = contasCP.get(pa.CONTA_PAGAR_ID) ?? {}, fo = fors.get(c.FORNECEDOR_ID) ?? {}, pago = Math.min(Number(pa.VALOR) || 0, Math.round((pagoCP.get(pa.ID) ?? 0) * 100) / 100);
  return {fornecedor:ksTxt(fo.NOME_FANTASIA) || ksTxt(fo.NOME_RAZAO_SOCIAL) || ksTxt(c.DESCRICAO) || `Fornecedor ${c.FORNECEDOR_ID ?? ''}`, titulo:[ksTxt(pa.NUMERO_DOCUMENTO) || ksTxt(c.DESCRICAO) || `KStore conta ${c.ID ?? pa.CONTA_PAGAR_ID}`, `parcela ${pa.NUMERO_PARCELA ?? 1}`].join(' · '), tipo:ksTxt(tiposCP.get(c.TIPO_CONTA_PAGAR_ID)?.DESCRICAO), emissao:ksTxt(c.DATA), vencimento:ksTxt(pa.VENCIMENTO), valor:Number(pa.VALOR) || 0, pago:pago || ''};
 }).filter(r => r.valor > 0 && r.vencimento);
 // Comandas e mesas ainda abertas no KStore (status 1 = aberta, 2 = em atendimento): muitas lojas usam comanda como "conta" do
 // motoboy ou do cliente da casa e deixam aberta por semanas. Elas voltam ABERTAS no salão da 2kStore, com os mesmos itens.
 const itensPed = new Map(); for (const i of t('PEDIDO_VENDA_ITEM')) { const l = itensPed.get(i.PEDIDO_VENDA_ID) ?? []; l.push(i); itensPed.set(i.PEDIDO_VENDA_ID, l); }
 const abertas = t('PEDIDO_VENDA').filter(x => [1, 2].includes(x.STATUS_PEDIDO) && (x.COMANDA != null || x.MESA != null)).map(x => {
  const itens = (itensPed.get(x.ID) ?? []).filter(i => Number(i.QUANTIDADE) > 0).map(i => ({codigo:ksTxt(i.PRODUTO_ID), qtd:Number(i.QUANTIDADE), preco:Number(i.PRECO) || 0, obs:ksTxt(i.OBSERVACAO), em:ksTxt(i.DATA_LANCAMENTO)}));
  return {tipo:x.COMANDA != null ? 'comanda' : 'mesa', numero:String(x.COMANDA ?? x.MESA), nome:ksTxt(x.IDENTIFICADOR), abertaEm:ksTxt(x.DATA_CRIACAO) || `${ksTxt(x.DATA)} ${ksTxt(x.HORA)}`.trim(), itens, semTaxa:!(Number(x.TAXA_SERVICO) > 0),
   total:Math.round(itens.reduce((s, i) => s + Math.round(i.qtd * i.preco * 100), 0)) / 100};
 }).filter(c => c.itens.length).sort((a, b) => a.tipo.localeCompare(b.tipo) || Number(a.numero) - Number(b.numero));
 const loja = t('LOJA')[0] ?? {};
 return {produtos, clientes, fornecedores, receber, pagar, abertas, loja:{nome:ksTxt(loja.NOME_RAZAO_SOCIAL), fantasia:ksTxt(loja.NOME_FANTASIA), cnpj:ksTxt(loja.CPF_CNPJ), cidade:ksTxt(loja.LOCALIDADE), uf:ksTxt(loja.UF)}, unidades:un.size, secoes:sec.size};
}
// Transforma os registros montados em "planilha" (cabeçalho = nome do campo) para a mesma importação das planilhas.
function ksComoPlanilha(tipo, regs) {
 const cab = MIG_TIPOS[tipo].campos.map(c => c[0]);
 return {cab, linhas:regs.map(r => cab.map(c => r[c] ?? '')), mapa:Object.fromEntries(cab.map((c, i) => [c, i]))};
}
const KS_ORDEM = ['produtos', 'clientes', 'fornecedores', 'receber', 'pagar']; // cadastros antes dos títulos, para ligar cliente/fornecedor
const ksEstado = {sistema:'KStore', dados:null, arquivo:'', marcar:{produtos:true, clientes:true, fornecedores:true, receber:true, pagar:true, abertas:true}, lendo:0, resultado:null, conferencia:null, zerarNegativo:false};
async function ksLerArquivo(arq) {
 ksEstado.lendo = 0.01; ksEstado.resultado = null; telaMigracao();
 const barra = () => { const b = el('ksBarra'); if (b) b.style.width = Math.round(ksEstado.lendo * 100) + '%'; };
 try {
  const ini = new Uint8Array(await arq.slice(0, 512).arrayBuffer()), txt = (a, b) => new TextDecoder('latin1').decode(ini.subarray(a, b));
  const ehPg = txt(0, 2) === 'PK' || txt(0, 5) === 'PGDMP' || txt(257, 262) === 'ustar', prog = p => { ksEstado.lendo = p; barra(); };
  if (ehPg) { ksEstado.dados = rpMontar(await new LeitorPgDump(arq, prog, RP_TABELAS).abrir()); ksEstado.sistema = 'RP Food'; }
  else { ksEstado.dados = ksMontar(await new LeitorFdb(arq, prog, {tabelas:KS_TABELAS}).abrir()); ksEstado.sistema = 'KStore'; }
  ksEstado.arquivo = arq.name; ksEstado.arqObj = arq; ksEstado.hist = null;
 } finally { ksEstado.lendo = 0; }
}
function ksImportarTudo() {
 const e = migEstado, res = {};
 const antes = {tipo:e.tipo, linhas:e.linhas, cab:e.cab, mapa:e.mapa, arquivo:e.arquivo};
 try {
  for (const tipo of KS_ORDEM) {
   if (!ksEstado.marcar[tipo] || !ksEstado.dados[tipo].length) continue;
   const regs = tipo === 'produtos' && ksEstado.zerarNegativo ? ksEstado.dados.produtos.map(x => ({...x, estoque:Math.max(0, Number(x.estoque) || 0)})) : ksEstado.dados[tipo];
   const p = ksComoPlanilha(tipo, regs);
   Object.assign(e, {tipo, cab:p.cab, linhas:p.linhas, mapa:p.mapa, arquivo:`${ksEstado.sistema} ${ksEstado.arquivo}`});
   res[tipo] = migImportar();
  }
 } finally { Object.assign(e, antes, {resultado:null}); }
 if (ksEstado.marcar.abertas && ksEstado.dados.abertas?.length) res.abertas = ksImportarAbertas();
 if (ksEstado.marcar.produtos && ksEstado.dados.extrasProduto?.size) ksAplicarExtrasProduto();
 ksEstado.conferencia = ksConferir();
 return res;
}
// Tamanhos, happy hour e dias de venda vindos do sistema antigo: gravados direto no produto (a planilha intermediária não tem essas colunas).
function ksAplicarExtrasProduto() {
 const t = tabela('produtos'), l = t.todos(), ex = ksEstado.dados.extrasProduto, agora = new Date().toISOString(); let n = 0;
 for (const p of l) { const e = ex.get(String(p.codigo)); if (!e) continue; Object.assign(p, e, {atualizadoEm:agora}); n++; } // o preço de varejo fica o do sistema antigo (a conferência compara com ele)
 if (n) t.substituir(l);
 return n;
}
// Recria as comandas/mesas abertas no salão. Número já aberto na 2kStore não é mexido (a conta de hoje vale mais que a migrada).
function ksImportarAbertas() {
 const tag = `${ksEstado.sistema} ${ksEstado.arquivo}`, r = {criados:0, atualizados:0, pulados:0, erros:[], avisos:0};
 const prods = new Map(todosProdutos().map(p => [String(p.codigo), p])), contas = tabela('contas').todos(), itens = tabela('contaItens').todos(), agora = new Date().toISOString();
 const abertasJa = new Set(contas.filter(c => c.status === 'aberta').map(c => `${c.tipo}|${c.numero}`)), migradas = new Set(contas.filter(c => c.origemMigracao === tag).map(c => `${c.tipo}|${c.numero}`));
 const iso = s => { const d = new Date(String(s).replace(' ', 'T')); return Number.isNaN(+d) ? agora : d.toISOString(); };
 for (const c of ksEstado.dados.abertas) {
  const k = `${c.tipo}|${c.numero}`;
  if (abertasJa.has(k) || migradas.has(k)) { r.pulados++; if (!migradas.has(k)) r.avisos++; continue; }
  const id = `${c.tipo}-${c.numero}-mig${novoId().slice(0, 6)}`;
  contas.push({id, tipo:c.tipo, numero:c.numero, nome:c.nome, status:'aberta', abertaEm:iso(c.abertaEm), atendente:'Migração', origem:'caixa', preFechada:false, parciais:[], origemMigracao:tag, ...(c.semTaxa ? {semTaxaServico:true} : {}), criadoEm:agora, atualizadoEm:agora, versao:1});
  for (const i of c.itens) {
   const p = prods.get(i.codigo);
   itens.push({id:`${id}-${novoId().slice(0, 8)}`, contaId:id, produtoId:p?.id ?? '', codigo:p?.codigo ?? i.codigo, descricao:p?.descricao ?? `Produto ${i.codigo} (${ksEstado.sistema})`, categoriaId:p?.categoriaId ?? '',
    qtd:i.qtd, preco:Math.round(i.preco * 100), obs:i.obs, atendente:'Migração', em:iso(i.em || c.abertaEm), cancelado:false, origem:'caixa', criadoEm:agora, atualizadoEm:agora, versao:1});
   if (!p) r.avisos++;
  }
  abertasJa.add(k); r.criados++;
 }
 tabela('contas').substituir(contas); tabela('contaItens').substituir(itens);
 return r;
}
// Conferência KStore × 2kStore depois da importação: o técnico vê na hora se tudo bateu.
function ksConferir() {
 const ksEst = p => (ksEstado.zerarNegativo ? Math.max(0, Number(p.estoque) || 0) : Number(p.estoque) || 0);
 const d = ksEstado.dados, cent = v => Math.round((Number(v) || 0) * 100), tag = `${ksEstado.sistema} ${ksEstado.arquivo}`;
 const prods = new Map(todosProdutos().map(p => [String(p.codigo), p])), ok = [];
 const pk = d.produtos.filter(p => prods.has(p.codigo));
 const docs = new Set(tabela('pessoas').todos().map(c => soDigitos(c.cpf || '')).filter(Boolean)), nomes = new Set(tabela('pessoas').todos().map(c => migNorm(c.nome)));
 const clientesOk = d.clientes.filter(c => (soDigitos(c.cpf) && docs.has(soDigitos(c.cpf).padStart(soDigitos(c.cpf).length > 11 ? 14 : 11, '0'))) || nomes.has(migNorm(c.nome))).length;
 const saldo = (tab, o) => tabela(tab).todos().filter(x => x.origemMigracao === tag).reduce((s, x) => s + saldoTitulo(x), 0);
 const linha = (nome, ks, k2, fmt = x => String(x)) => ({nome, ks:fmt(ks), k2:fmt(k2), bate:Math.abs(ks - k2) < 1});
 return [
  linha('Produtos', d.produtos.length, pk.length),
  linha('Estoque (unidades somadas)', Math.round(d.produtos.reduce((s, p) => s + ksEst(p), 0) * 1000), Math.round(pk.reduce((s, p) => s + (Number(prods.get(p.codigo).estoque) || 0), 0) * 1000), x => fmtNum(x / 1000, 3)),
  linha('Valor do estoque a preço de venda', d.produtos.reduce((s, p) => s + cent(p.precoVarejo) * ksEst(p), 0), pk.reduce((s, p) => s + (prods.get(p.codigo).precoVarejo || 0) * (Number(prods.get(p.codigo).estoque) || 0), 0), x => brl(Math.round(x))),
  linha('Clientes', d.clientes.length, clientesOk),
  linha('Fiado em aberto (saldo)', d.receber.reduce((s, r) => s + cent(r.valor) - cent(r.pago), 0), saldo('contasReceber'), brl),
  linha('Contas a pagar em aberto (saldo)', d.pagar.reduce((s, r) => s + cent(r.valor) - cent(r.pago), 0), saldo('contasPagar'), brl),
  ...(d.abertas?.length ? [(() => { const ids = new Set(tabela('contas').todos().filter(c => c.origemMigracao === tag && c.status === 'aberta').map(c => c.id));
   return linha('Comandas e mesas abertas (itens)', d.abertas.reduce((s, c) => s + cent(c.total), 0), tabela('contaItens').todos().filter(i => ids.has(i.contaId) && !i.cancelado).reduce((s, i) => s + Math.round(i.qtd * i.preco), 0), brl); })()] : [])
 ].filter(l => ksEstado.marcar[{Produtos:'produtos', Clientes:'clientes'}[l.nome] ?? (/Fiado/.test(l.nome) ? 'receber' : /pagar/.test(l.nome) ? 'pagar' : /Comandas/.test(l.nome) ? 'abertas' : 'produtos')]);
}
const ksNomeTipo = t => MIG_TIPOS[t]?.nome ?? 'Comandas e mesas abertas';
function telaKstoreHtml() {
 const k = ksEstado, d = k.dados, rp = migEstado.fonte === 'rp', S = esc(k.sistema);
 let h = rp ? `<h3>Backup do RP Food (PostgreSQL)</h3><p class="muted">Lê o <b>backup do RP Food</b> direto do arquivo, <b>sem precisar do PostgreSQL</b>. Use o .zip que o RP gera (ex.: BKP_12_01_2026_13_10.zip) ou o arquivo .backup de dentro dele. Traz produtos (com categoria, unidade, estoque e os tamanhos de pizza), clientes, fornecedores e contas em aberto.</p>
 <div class="campos"><label>Arquivo do backup (.zip ou .backup)<input type="file" id="ksArq" accept=".zip,.backup,.bkp,.dump,.tar,.sql"></label></div>`
  : `<h3>Banco do KStore (.FDB)</h3><p class="muted">Lê o banco do KStore direto do arquivo, <b>sem precisar do Firebird</b>. Use uma <b>cópia</b> do banco feita com o KStore e o serviço do Firebird parados (ou restaurada de um backup). Traz produtos (com unidade, seção/grupo, marca, código de barras e estoque), clientes e fornecedores.</p>
 <div class="campos"><label>Arquivo do banco (.FDB)<input type="file" id="ksArq" accept=".fdb,.FDB,.gdb"></label></div>`;
 if (k.lendo) h += `<p>Lendo o banco… <span class="muted">(bancos grandes, com anos de vendas, podem levar alguns minutos)</span></p><div style="height:10px;border-radius:6px;background:#ffffff22;overflow:hidden"><div id="ksBarra" style="height:100%;width:${Math.round(k.lendo * 100)}%;background:var(--roxo-claro,#8b5cf6)"></div></div>`;
 if (d) {
  const qtd = (tipo, n) => `<label class="chave"><input type="checkbox" data-ks="${tipo}" ${k.marcar[tipo] && n ? 'checked' : ''} ${n ? '' : 'disabled'}><span class="trilho"></span> ${ksNomeTipo(tipo)}: <b>${n}</b></label>`;
  const e = migEstado, opt = (v, t, s) => `<option value="${v}" ${s ? 'selected' : ''}>${t}</option>`;
  const sald = l => brl(l.reduce((s, r) => s + Math.round(r.valor * 100) - Math.round((r.pago || 0) * 100), 0));
  h += `<div class="svc-sec" style="padding:12px"><p><b>${esc(k.arquivo)}</b> · loja: <b>${esc(d.loja.fantasia && d.loja.fantasia !== 'A DEFINIR' ? d.loja.fantasia : d.loja.nome)}</b> ${d.loja.cnpj ? '· ' + esc(d.loja.cnpj) : ''} ${d.loja.cidade ? '· ' + esc(d.loja.cidade) + '/' + esc(d.loja.uf) : ''}</p>
  <div class="campos">${qtd('produtos', d.produtos.length)}${qtd('clientes', d.clientes.length)}${qtd('fornecedores', d.fornecedores.length)}${qtd('receber', d.receber.length)}${d.receber.length ? `<span class="muted">saldo ${sald(d.receber)}</span>` : ''}${qtd('pagar', d.pagar.length)}${d.pagar.length ? `<span class="muted">saldo ${sald(d.pagar)}</span>` : ''}${d.abertas ? qtd('abertas', d.abertas.length) + (d.abertas.length ? `<span class="muted">${brl(d.abertas.reduce((s, c) => s + Math.round(c.total * 100), 0))} em itens · voltam abertas no salão</span>` : '') : ''}
  <label>Se já existir na 2kStore<select id="ksModo">${opt('atualizar', `Atualizar com os dados do ${S}`, e.modo === 'atualizar')}${opt('pular', 'Pular (não mexer)', e.modo === 'pular')}</select></label>
  <label class="chave"><input type="checkbox" id="ksEst" ${e.estoqueNovo ? 'checked' : ''}><span class="trilho"></span> Trazer o estoque dos produtos novos (saldo inicial)</label>${d.produtos.some(p => p.estoque < 0) ? `<label class="chave"><input type="checkbox" id="ksNeg" ${k.zerarNegativo ? 'checked' : ''}><span class="trilho"></span> Estoque negativo entra como zero (${d.produtos.filter(p => p.estoque < 0).length} produto(s) negativos no ${S})</label>` : ''}</div>
  <h4>Prévia dos produtos</h4><div class="tabela-area"><table><thead><tr><th>Código</th><th>Descrição</th><th>Barras</th><th>Un.</th><th>Seção/grupo</th><th>Preço</th><th>Custo</th><th>Estoque</th><th>NCM</th></tr></thead><tbody>${d.produtos.slice(0, 12).map(p => `<tr><td>${esc(p.codigo)}</td><td>${esc(p.descricao)}</td><td>${esc(p.barras)}</td><td>${esc(p.unidade)}</td><td>${esc(p.categoria)}</td><td>${brl(Math.round((p.precoVarejo || 0) * 100))}</td><td>${brl(Math.round((p.custo || 0) * 100))}</td><td>${fmtNum(p.estoque, 3).replace(/,?0+$/, '')}</td><td>${esc(p.ncm)}</td></tr>`).join('')}</tbody></table></div>
  <div class="acoes"><button type="button" class="botao primario" id="ksImportar">Importar do ${S}</button></div></div>`;
 }
 if (d) { // histórico de vendas: vai para o servidor da loja (2K Service), não para este computador
  const e = k.hist;
  h += `<div class="svc-sec" style="padding:12px;margin-top:12px" id="ksHist"><h3>Histórico de vendas</h3><p class="muted">As vendas antigas (com itens, cliente e pagamento) vão para o <b>servidor da loja</b>, não para cada caixa. Depois, veja em Vendas › Histórico do sistema antigo. Pode demorar alguns minutos em banco grande; os caixas seguem vendendo.</p>
   ${e?.fase ? `<p>${esc(e.fase)}${e.rodando || e.pct < 100 ? ` · ${e.pct || 0}%` : ''}</p><div style="height:10px;border-radius:6px;background:#ffffff22;overflow:hidden"><div style="height:100%;width:${e.pct || 0}%;background:var(--roxo-claro,#8b5cf6)"></div></div>` : ''}
   ${e?.resumo ? `<p>✔ <b>${fmtNum(e.resumo.vendas, 0)}</b> vendas (${dataBr(e.resumo.de)} a ${dataBr(e.resumo.ate)}) · faturamento <b>${brl(e.resumo.faturamento)}</b> · ${fmtNum(e.resumo.canceladas, 0)} cancelada(s). <a href="#vendas/historico">Abrir o histórico</a></p>` : ''}
   ${e?.erro ? `<p class="erro">${esc(e.erro)}</p>` : ''}
   <div class="acoes"><button type="button" class="botao" id="ksHistEnviar" ${e?.enviando ? 'disabled' : ''}>Enviar histórico de vendas ao servidor</button></div></div>`;
 }
 if (k.resultado) h += `<div class="svc-sec" style="padding:12px;margin-top:12px" id="ksRes"><h3>Importação do ${S} concluída</h3>${Object.entries(k.resultado).map(([tipo, r]) => `<p><b>${ksNomeTipo(tipo)}:</b> ${r.criados} novo(s) · ${r.atualizados} atualizado(s) · ${r.pulados} pulado(s) · <span class="${r.erros.length ? 'erro' : ''}">${r.erros.length} com erro</span> · ${r.avisos} aviso(s)</p>${r.barrasRepetidas?.length ? `<p class="muted">⚠ ${r.barrasRepetidas.length} produto(s) tinham o mesmo código de barras de outro produto no ${S}. Entraram <b>sem</b> o código de barras, com uma observação no cadastro, para não juntar produtos diferentes: ${esc(r.barrasRepetidas.slice(0, 20).join(', '))}${r.barrasRepetidas.length > 20 ? '…' : ''}.</p>` : ''}`).join('')}${k.conferencia ? `<h4>Conferência ${S} × 2kStore</h4><div class="tabela-area"><table><thead><tr><th>Item</th><th>No ${S}</th><th>Na 2kStore</th><th></th></tr></thead><tbody>${k.conferencia.map(l => `<tr><td>${esc(l.nome)}</td><td>${esc(l.ks)}</td><td>${esc(l.k2)}</td><td style="font-weight:700;color:${l.bate ? '#34d399' : '#f87171'}">${l.bate ? '✔ bate' : '✖ diferente'}</td></tr>`).join('')}</tbody></table></div><p class="muted">Clientes com o mesmo CPF/CNPJ no ${S} viram um só na 2kStore; por isso a contagem de clientes pode ser menor, sem perda.</p>` : ''}</div>`;
 return h;
}
function ligarTelaKstore() {
 el('ksArq')?.addEventListener('change', async ev => {
  const f = ev.target.files[0]; if (!f) return;
  try { await ksLerArquivo(f); } catch (err) { aviso(textoOperacao(err), true); if (!ehOperacional(err)) logErros.gravar('migracao-kstore', err.message, err.stack); }
  telaMigracao();
 });
 for (const c of tela.querySelectorAll('[data-ks]')) c.onchange = () => { ksEstado.marcar[c.dataset.ks] = c.checked; };
 el('ksModo')?.addEventListener('change', ev => { migEstado.modo = ev.target.value; });
 el('ksEst')?.addEventListener('change', ev => { migEstado.estoqueNovo = ev.target.checked; });
 el('ksNeg')?.addEventListener('change', ev => { ksEstado.zerarNegativo = ev.target.checked; });
 el('ksHistEnviar')?.addEventListener('click', async () => {
  const k = ksEstado; if (!k.arqObj) return;
  k.hist = {enviando:true, fase:'Enviando o arquivo ao servidor', pct:0}; telaMigracao();
  const mostrar = e => { k.hist = {...k.hist, ...e}; const box = el('ksHist'); if (box) { telaMigracao(); el('ksHist')?.scrollIntoView({block:'nearest'}); } };
  try {
   await histEnviar(k.arqObj, mostrar);
   const o = (await svcChamar('/historico/origens')).origens, r = o.find(x => x.origem === k.hist.origem) ?? o[0];
   k.hist = {fase:'Concluído', pct:100, resumo:r}; hist.origens = null; aviso('Histórico de vendas importado no servidor.');
  } catch (err) { k.hist = {erro:textoOperacao(err)}; if (!ehOperacional(err)) logErros.gravar('historico', err.message, err.stack); }
  telaMigracao();
 });
 el('ksImportar')?.addEventListener('click', async () => {
  const d = ksEstado.dados, partes = [...KS_ORDEM, 'abertas'].filter(t => ksEstado.marcar[t] && d[t]?.length).map(t => `${d[t].length} ${ksNomeTipo(t).toLowerCase()}`);
  if (!partes.length) { aviso('Marque o que deseja importar.', true); return; }
  if (!await confirmar(`Importar do ${ksEstado.sistema}: ${partes.join(', ')}? ${migEstado.modo === 'atualizar' ? 'O que já existir será ATUALIZADO.' : 'O que já existir será pulado.'}`, {titulo:`Migração do ${ksEstado.sistema}`, ok:'Importar'})) return;
  try { ksEstado.resultado = ksImportarTudo(); telaMigracao(); el('ksRes')?.scrollIntoView(); aviso(`Importação do ${ksEstado.sistema} concluída.`); }
  catch (err) { aviso(textoOperacao(err), true); if (!ehOperacional(err)) logErros.gravar('migracao-kstore', err.message, err.stack); }
 });
}
