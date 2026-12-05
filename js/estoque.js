'use strict';
// Controle de estoque: movimentação com histórico (kardex), ajuste, entrada de nota fiscal por XML (do KFood e do KPix)
// e as telas de consulta do módulo Estoque. O estoque é por produto; cada movimento grava saldo, usuário e motivo em movEstoque.

function movimentar(produto, tipo, qtd, motivo = '', {custo, permiteNegativo = false, extra = {}} = {}) {
 const p = typeof produto === 'string' ? porIdProduto(produto) : produto;
 if (!p) throw new Error('Produto não encontrado.');
 if (!Number.isFinite(qtd)) throw new Error('Quantidade inválida.');
 const saldo = Math.round((p.estoque + qtd) * 1000) / 1000;
 if (saldo < 0 && !permiteNegativo) throw new Error(`Estoque insuficiente de ${p.descricao}: há ${fmtNum(p.estoque, 3)} e a operação precisa de ${fmtNum(-qtd, 3)}.`);
 tabProdutos.salvar({id:p.id, estoque:saldo, ...(custo !== undefined ? {custo} : {})});
 tabela('movEstoque').salvar({data:new Date().toISOString(), produtoId:p.id, descricao:p.descricao, tipo, qtd, saldo, usuario:nomeUsuario(), motivo, ...extra});
 return saldo;
}
// Custo médio ponderado, em centavos por unidade de estoque.
const custoMedio = (estoque, custo, qtdNova, custoNovo) => { const base = Math.max(0, estoque); return base + qtdNova > 0 ? Math.round((base * custo + qtdNova * custoNovo) / (base + qtdNova)) : custoNovo; };
const rotuloProduto = p => `${p.codigo} · ${p.descricao}`;
const siglaUn = p => rotuloRef('unidades', p.unidadeId, 'sigla');

// ---------- escolher produto (campo com lista de sugestões) ----------
function listaProdutosOpcoes(filtro = () => true) { return todosProdutos().filter(p => p.ativo && filtro(p)).slice(0, 3000); }
const acharProduto = (texto, lista) => { const t = norm(texto.trim()); return lista.find(p => norm(rotuloProduto(p)) === t) ?? lista.find(p => p.codigo === texto.trim() || p.barras === texto.trim()) ?? null; };

// ---------- ajuste de estoque ----------
document.body.insertAdjacentHTML('beforeend', `<dialog id="dlgAjuste" class="pequeno"><form id="formAjuste" novalidate><h2>Ajuste de estoque</h2><datalist id="dlAjProdutos"></datalist>
 <div class="campos"><label class="larga">Produto (código ou nome)<input name="produto" list="dlAjProdutos" autocomplete="off"><small class="erro" data-e="produto"></small></label>
 <label>Tipo<select name="tipo"><option value="entrada">Entrada</option><option value="saida">Saída</option><option value="perda">Perda ou descarte</option><option value="contagem">Contagem (definir saldo)</option></select></label>
 <label>Quantidade<input name="qtd" inputmode="decimal" autocomplete="off"><small class="erro" data-e="qtd"></small></label>
 <label class="larga">Motivo<select name="motivo">${['Contagem de inventário', 'Compra sem nota', 'Quebra', 'Vencimento', 'Consumo interno', 'Bonificação', 'Outro'].map(m => `<option>${m}</option>`).join('')}</select></label>
 <label class="larga">Observação<input name="obs" maxlength="120" autocomplete="off"></label></div><p class="muted" id="ajInfo"></p><p class="erro" id="ajErro" role="alert"></p>
 <div class="rodape-dlg"><button type="button" id="ajCancelar">Cancelar</button><button class="primario" type="submit">Salvar ajuste</button></div></form></dialog>`);
let ajusteLista = [];
function abrirAjusteGeral(produto, depois) {
 ajusteLista = listaProdutosOpcoes();
 el('dlAjProdutos').innerHTML = ajusteLista.map(p => `<option value="${esc(rotuloProduto(p))}"></option>`).join('');
 const f = el('formAjuste').elements; f.produto.value = produto ? rotuloProduto(produto) : ''; f.qtd.value = ''; f.obs.value = ''; f.tipo.value = 'entrada';
 el('ajErro').textContent = ''; el('ajInfo').textContent = ''; el('formAjuste').depois = depois;
 abrirDialogo(el('dlgAjuste')); (produto ? f.qtd : f.produto).focus();
}
el('formAjuste').elements.produto.oninput = () => { const p = acharProduto(el('formAjuste').elements.produto.value, ajusteLista); el('ajInfo').textContent = p ? `Estoque atual: ${fmtNum(p.estoque, 3)} ${siglaUn(p)} · custo ${brl(p.custo)}` : ''; };
el('ajCancelar').onclick = () => el('dlgAjuste').close();
enterAvanca(el('dlgAjuste'));
el('formAjuste').onsubmit = e => {
 e.preventDefault();
 seguro('ajuste-estoque', () => {
  const f = el('formAjuste').elements, p = acharProduto(f.produto.value, ajusteLista), q = numero(f.qtd.value), tipo = f.tipo.value;
  document.querySelectorAll('#formAjuste [data-e]').forEach(s => s.textContent = '');
  const erro = (n, t) => { document.querySelector(`#formAjuste [data-e=${n}]`).textContent = t; f[n].focus(); };
  if (!p) return erro('produto', 'Escolha um produto da lista.');
  if (!Number.isFinite(q) || q < 0 || (q === 0 && tipo !== 'contagem')) return erro('qtd', 'Informe a quantidade (maior que zero).');
  if (!unidadeFracionavel(p.unidadeId) && !Number.isInteger(q)) return erro('qtd', 'Esta unidade não aceita quantidade fracionada.');
  const motivo = f.motivo.value + (f.obs.value.trim() ? ' · ' + f.obs.value.trim() : '');
  try {
   if (tipo === 'contagem') {
    tabela('inventarios').salvar({data:hoje(), produtoId:p.id, contado:q, sistema:p.estoque, usuario:nomeUsuario()});
    if (q !== p.estoque) movimentar(p, 'ajuste', Math.round((q - p.estoque) * 1000) / 1000, motivo);
   } else movimentar(p, tipo === 'entrada' ? 'entrada' : tipo === 'perda' ? 'perda' : 'ajuste', tipo === 'entrada' ? q : -q, motivo);
  } catch (err) { el('ajErro').textContent = err.message; return; }
  el('dlgAjuste').close(); aviso('Estoque ajustado.'); el('formAjuste').depois?.();
 });
};

// ---------- NF-e de compra (XML) ----------
function parseNfe(xml) {
 const d = new DOMParser().parseFromString(xml, 'application/xml');
 if (d.querySelector('parsererror')) throw new Error('O arquivo não é um XML válido.');
 const inf = d.getElementsByTagNameNS('*', 'infNFe')[0], chave = (inf?.getAttribute('Id') ?? '').replace(/^NFe/, '');
 if (!/^\d{44}$/.test(chave)) throw new Error('Este XML não é de uma NF-e (chave de 44 números não encontrada).');
 const filho = (e, k) => [...(e?.children ?? [])].find(x => x.localName === k), txt = (e, k) => filho(e, k)?.textContent.trim() ?? '';
 const emit = filho(inf, 'emit'), ide = filho(inf, 'ide'), doc = txt(emit, 'CNPJ') || txt(emit, 'CPF'), nome = txt(emit, 'xNome');
 if (!doc || !nome) throw new Error('O XML não traz os dados do emitente.');
 const itens = [...inf.children].filter(x => x.localName === 'det').map(det => {
  const p = filho(det, 'prod'), gtin = txt(p, 'cEAN'), qtd = Number(txt(p, 'qCom')), total = Math.round((Number(txt(p, 'vProd')) - Number(txt(p, 'vDesc') || 0)) * 100);
  if (!txt(p, 'xProd') || !(qtd > 0) || !Number.isFinite(total) || total < 0) throw new Error('Há um item inválido no XML.');
  // Frete, seguro, outras despesas, IPI e ICMS-ST do item: podem entrar no custo (opção na tela de entrada).
  const imp = filho(det, 'imposto'), tag = (e, k) => e ? [...e.getElementsByTagNameNS('*', k)].reduce((t, x) => t + (Number(x.textContent) || 0), 0) : 0;
  const extras = Math.round((Number(txt(p, 'vFrete') || 0) + Number(txt(p, 'vSeg') || 0) + Number(txt(p, 'vOutro') || 0) + tag(filho(imp, 'IPI'), 'vIPI') + tag(filho(imp, 'ICMS'), 'vICMSST')) * 100);
  return {nome:txt(p, 'xProd'), sku:txt(p, 'cProd'), gtin:/^\d{8,14}$/.test(gtin) ? gtin : '', ncm:txt(p, 'NCM'), cfop:txt(p, 'CFOP'), unidade:txt(p, 'uCom').toUpperCase(), qtd, total, extras};
 });
 if (!itens.length) throw new Error('A NF-e não tem produtos.');
 const cobr = filho(inf, 'cobr'), dups = [...(cobr?.children ?? [])].filter(x => x.localName === 'dup').map(x => ({numero:txt(x, 'nDup'), venc:txt(x, 'dVenc'), valor:Math.round(Number(txt(x, 'vDup')) * 100)})).filter(x => x.venc && x.valor > 0);
 const tot = filho(filho(inf, 'total'), 'ICMSTot');
 return {chave, doc, nome, numero:txt(ide, 'nNF'), serie:txt(ide, 'serie'), emissao:(txt(ide, 'dhEmi') || txt(ide, 'dEmi')).slice(0, 10), total:Math.round(Number(txt(tot, 'vNF') || 0) * 100) || somar(itens, i => i.total), itens, dups};
}
// Produto já ligado a este item do fornecedor numa entrada anterior (o vínculo e o fracionamento ficam guardados).
const vinculoCompra = (doc, it) => tabela('vinculosCompra').todos().find(v => v.doc === doc && ((it.sku && v.sku === it.sku) || (it.gtin && v.gtin === it.gtin)));
function sugerirProduto(it, produtos, doc = '') {
 const v = doc ? vinculoCompra(doc, it) : null, pv = v ? produtos.find(p => p.id === v.produtoId) : null;
 return pv ?? produtos.find(p => it.gtin && p.barras === it.gtin) ?? produtos.find(p => it.sku && p.referencia === it.sku) ?? produtos.find(p => norm(p.descricao) === norm(it.nome)) ?? null;
}
function siglaDaNota(u) { const l = tabela('unidades').todos(); return (l.find(x => x.sigla === u) ?? l.find(x => x.sigla === 'UN'))?.id ?? 'u-un'; }
// ---------- cálculo da entrada ----------
// escolhas[i] = {acao:'vincular'|'novo'|'ignorar', produtoId, qtd (comprada, na unidade da nota), fator (unidades por embalagem), vUn (centavos por unidade comprada),
//  venda, atacado, qtdAtacado, pct, atualizarPreco, unidadeId, gtin:{dados da busca}, usar:{imagem, descricao, marca}}
// opcoes = {tipoNovo, contas, custo, extras (somar frete/IPI/ST ao custo), modoPreco:'markup'|'margem'}
const r3 = v => Math.round(v * 1000) / 1000;
const qtdEstoqueEnt = (it, c) => r3((c.qtd ?? it.qtd) * (c.fator > 0 ? c.fator : 1));
const totalEnt = (it, c, extras) => Math.round((c.qtd ?? it.qtd) * (c.vUn ?? it.total / it.qtd)) + (extras ? it.extras || 0 : 0);
const custoEnt = (it, c, extras) => { const q = qtdEstoqueEnt(it, c); return q > 0 ? Math.round(totalEnt(it, c, extras) / q) : 0; };
const precoPorPct = (custo, pct, modo) => !(custo > 0) || !Number.isFinite(pct) ? 0 : modo === 'margem' ? (pct < 100 ? Math.round(custo / (1 - pct / 100)) : 0) : Math.round(custo * (1 + pct / 100));
const pctPorPreco = (custo, venda, modo) => !(custo > 0) || !(venda > 0) ? null : Math.round((modo === 'margem' ? (venda - custo) / venda : (venda - custo) / custo) * 10000) / 100;
const arredondarPreco = (v, modo) => !(v > 0) || !modo || modo === 'nao' ? v : (() => { const fim = modo === '99' ? 99 : 90, r = Math.floor(v / 100) * 100 + fim; return r >= v ? r : r + 100; })();
function aplicarNfe(nota, escolhas, opcoes) {
 if (tabela('notasEntrada').todos().some(n => n.chave === nota.chave)) throw new Error('Esta nota já foi importada.');
 const fornecedores = tabela('fornecedores');
 let forn = fornecedores.todos().find(f => soDigitos(f.cpf) === nota.doc);
 if (!forn) forn = fornecedores.salvar({nome:nota.nome.slice(0, 80), juridica:nota.doc.length === 14, cpf:nota.doc, ativo:true, codigo:String(fornecedores.todos().reduce((m, x) => Math.max(m, Number(x.codigo) || 0), 0) + 1)});
 const pessoas = tabela('pessoas');
 let pes = pessoas.todos().find(x => soDigitos(x.documento) === nota.doc);
 if (!pes) pes = pessoas.salvar({nome:nota.nome.slice(0, 120), documento:nota.doc, fornecedor:true, cliente:false, ativo:true, codigo:String(pessoas.todos().reduce((m, x) => Math.max(m, Number(x.codigo) || 0), 0) + 1)});
 let lancados = 0, criados = 0; const novos = [], fotos = [], vinc = tabela('vinculosCompra'), modo = opcoes.modoPreco || 'markup';
 nota.itens.forEach((it, i) => {
  const c = escolhas[i];
  if (!c || c.acao === 'ignorar') return;
  const fator = c.fator > 0 ? c.fator : 1, qtd = qtdEstoqueEnt(it, c), custoUn = custoEnt(it, c, opcoes.extras);
  if (!(qtd > 0)) throw new Error('Quantidade inválida no item ' + it.nome);
  const usar = c.usar || {}, g = c.gtin || {}, precos = c.venda > 0 || c.atacado > 0 ? {precoVarejo:c.venda || 0, precoAtacado:c.atacado || 0, qtdAtacado:c.atacado > 0 ? c.qtdAtacado || 0 : 0, markup:pctPorPreco(custoUn, c.venda, 'markup') ?? 0} : {};
  let p;
  if (c.acao === 'novo') {
   p = tabProdutos.salvar({...produtoPadrao(), codigo:proximoCodigo(), tipo:opcoes.tipoNovo, descricao:(usar.descricao && g.descricao ? g.descricao : it.nome).slice(0, 120).toUpperCase(), barras:it.gtin, referencia:it.sku.slice(0, 60),
    unidadeId:c.unidadeId || (fator > 1 ? siglaDaNota('UN') : siglaDaNota(it.unidade)), ncm:it.ncm || (g.ncm ?? ''), cfop:it.cfop, custo:custoUn, estoque:0, ...precos, marcaId:usar.marca && g.marca ? marcaPorNome(g.marca) : '', fornecedores:[],
    historico:[{em:new Date().toISOString(), usuario:nomeUsuario(), texto:`Produto cadastrado pela entrada da NF-e ${nota.numero} (${nota.nome})${fator > 1 ? `, ${fmtNum(fator, 3)} unidades por ${it.unidade || 'embalagem'}` : ''}.`}]});
   p = normalizarProduto(p); criados++; novos.push({id:p.id, gtin:it.gtin, descricao:p.descricao, comDados:!!c.gtin});
   if (usar.imagem && g.imagem) fotos.push({produtoId:p.id, nome:p.descricao.slice(0, 80), dataUrl:g.imagem});
  } else {
   p = porIdProduto(c.produtoId);
   if (!p) throw new Error('Produto vinculado não encontrado: ' + it.nome);
   if (c.atualizarPreco && Object.keys(precos).length) {
    const h = {historico:p.historico}, mud = [['precoVarejo', 'Preço de varejo'], ['precoAtacado', 'Preço de atacado']].filter(([k]) => precos[k] !== p[k]).map(([k, r]) => `${r}: ${brl(p[k])} → ${brl(precos[k])}`);
    if (mud.length) { anotar(h, `${mud.join('; ')} (entrada da NF-e ${nota.numero}).`); tabProdutos.salvar({id:p.id, ...precos, historico:h.historico}); p = porIdProduto(p.id); }
   }
  }
  const custoAnterior = p.custo;
  movimentar(p, 'entrada', qtd, `NF-e ${nota.numero} · ${nota.nome}`, {custo:opcoes.custo ? custoMedio(p.estoque, p.custo, qtd, custoUn) : undefined});
  tabProdutos.salvar({id:p.id, fornecedores:[{id:novoId(), pessoaId:pes.id, codigo:pes.codigo, nome:pes.nome, chave:nota.chave, data:nota.emissao || hoje(), qtd, custo:custoUn, local:'', novo:false, entrada:true, custoAnterior}, ...p.fornecedores]});
  tabela('compras').salvar({data:(nota.emissao || hoje()) + 'T12:00:00', fornecedor:nota.nome, produtoId:p.id, descricao:p.descricao, qtd, custo:custoUn, chave:nota.chave});
  // Lembra o vínculo e o fracionamento deste item do fornecedor para a próxima nota.
  const ja = vinculoCompra(nota.doc, it); vinc.salvar({...(ja ? {id:ja.id} : {}), doc:nota.doc, sku:it.sku, gtin:it.gtin, produtoId:p.id, fator, unidadeNota:it.unidade});
  lancados++;
 });
 let titulos = 0;
 if (opcoes.contas) for (const dp of nota.dups) { tabela('contasPagar').salvar({fornecedor:nota.nome.slice(0, 80), titulo:`NF ${nota.numero} · parcela ${dp.numero || ++titulos}`, tipo:'', emissao:nota.emissao || hoje(), vencimento:dp.venc, valor:dp.valor, notaChave:nota.chave}); }
 titulos = opcoes.contas ? nota.dups.length : 0;
 tabela('notasEntrada').salvar({chave:nota.chave, fornecedor:nota.nome, doc:nota.doc, numero:nota.numero, serie:nota.serie, emissao:nota.emissao, total:nota.total, itens:lancados, xml:nota.xml || '', importadaEm:new Date().toISOString()});
 return {lancados, criados, titulos, novos, fotos};
}
// ---------- tela de entrada da nota ----------
document.body.insertAdjacentHTML('beforeend', `<dialog id="dlgXml" class="janela"><form id="formXml" novalidate class="ent-form"><div class="jan-topo"><h2>Entrada de nota fiscal (XML)</h2>
 <div class="jan-botoes"><button type="button" class="btn-barra" id="xmlEscolher">${bi.exportar}<span>Escolher XML</span></button><button type="button" id="xmlCancelar">Fechar <kbd>Esc</kbd></button><button class="primario" type="submit" id="xmlOk" disabled>Dar entrada <kbd>F10</kbd></button></div></div>
 <input type="file" id="xmlArquivo" accept=".xml,text/xml" multiple hidden>
 <div class="ent-corpo"><p class="muted">Confira cada item: vincule ao produto que já existe (ou crie), ajuste a quantidade e o fracionado (ex.: caixa com 12 unidades), o valor unitário e os preços de venda. A mesma nota não entra duas vezes.</p>
 <div class="campos ent-opcoes" id="xmlOpcoes" hidden>
  <label>Preço de venda calculado por<select name="modoPreco" id="entModo"><option value="markup">Markup sobre o custo (%)</option><option value="margem">Margem sobre a venda (%)</option></select></label>
  <label>Percentual para todos<span class="com-mais"><input id="entPct" inputmode="decimal" placeholder="ex.: 60" autocomplete="off"><button type="button" class="btn-mais" id="entPctAplicar" title="Aplicar a todos os itens">✓</button></span></label>
  <label>Arredondar o preço<select id="entArred"><option value="nao">Não arredondar</option><option value="90">Final ,90</option><option value="99">Final ,99</option></select></label>
  <label>Novos produtos entram como<select name="tipoNovo"><option value="venda">Venda</option><option value="insumo">Insumo (matéria-prima)</option><option value="componente">Componente</option></select></label>
  <label class="chave"><input type="checkbox" name="extras" checked><span class="trilho"></span>Somar frete, seguro, outras despesas, IPI e ICMS-ST ao custo</label>
  <label class="chave"><input type="checkbox" name="custo" checked><span class="trilho"></span>Atualizar o custo (média ponderada)</label><label class="chave"><input type="checkbox" name="contas" checked><span class="trilho"></span>Lançar as parcelas em contas a pagar</label>
  <label class="chave"><input type="checkbox" name="gtin" checked><span class="trilho"></span>Produtos novos: buscar foto, NCM e marca pelo código de barras ao dar entrada (se não buscou antes)</label>
  <div class="larga ent-massa"><button type="button" class="botao" id="entCriarTodos">Criar todos os não vinculados</button><button type="button" class="botao" id="entGtinTodos">Buscar pelo código de barras (novos)</button><span class="muted" id="entResumo"></span></div></div>
 <datalist id="dlEntProd"></datalist><div id="xmlNotas"></div><p class="erro" id="xmlErro" role="alert"></p></div></form></dialog>`);
let xmlNotas = [], entLista = [];
function abrirEntradaXml() { xmlNotas = []; el('xmlNotas').innerHTML = ''; el('xmlOpcoes').hidden = true; el('xmlOk').disabled = true; el('xmlErro').textContent = ''; abrirDialogo(el('dlgXml')); return el('dlgXml'); }
el('xmlEscolher').onclick = () => el('xmlArquivo').click();
el('xmlCancelar').onclick = () => el('dlgXml').close();
el('dlgXml').onF10 = () => el('formXml').requestSubmit();
el('xmlArquivo').onchange = e => seguro('xml-nfe', async () => {
 const arquivos = [...e.target.files]; e.target.value = '';
 carregarXmlsEntrada(await Promise.all(arquivos.map(async f => ({nome:f.name, xml:await textoDoArquivo(f)}))));
});
const modoPrecoEnt = () => el('entModo').value, extrasEnt = () => el('formXml').elements.extras.checked;
function escolhaInicial(nota, it, produtos) {
 const s = sugerirProduto(it, produtos, nota.doc), v = s ? vinculoCompra(nota.doc, it) : null, c = {acao:s ? 'vincular' : 'novo', produtoId:s?.id ?? '', qtd:it.qtd, fator:v?.fator || 1, vUn:Math.round(it.total / it.qtd * 100) / 100, venda:0, atacado:0, qtdAtacado:0, pct:null, atualizarPreco:false, unidadeId:''};
 if (s) Object.assign(c, {venda:s.precoVarejo, atacado:s.precoAtacado, qtdAtacado:s.qtdAtacado});
 return c;
}
// Recebe XMLs (do arquivo escolhido ou da Distribuição de NF-e) e monta a tela de vínculo dos itens.
function carregarXmlsEntrada(lista) {
 const erros = [], produtos = todosProdutos();
 for (const f of lista.map(x => typeof x === 'string' ? {nome:'XML da SEFAZ', xml:x} : x)) {
  try {
   const nota = parseNfe(f.xml); nota.xml = f.xml; // o XML fica guardado para a contabilidade
   if (tabela('notasEntrada').todos().some(n => n.chave === nota.chave)) throw new Error('nota já importada.');
   if (xmlNotas.some(n => n.chave === nota.chave)) throw new Error('arquivo repetido.');
   nota.escolhas = nota.itens.map(it => escolhaInicial(nota, it, produtos));
   xmlNotas.push(nota);
  } catch (err) { erros.push(`${f.nome}: ${err.message}`); }
 }
 if (erros.length) { el('xmlErro').textContent = erros.join(' · '); orientar('NF-e XML', erros, false); } else el('xmlErro').textContent = '';
 desenharXml();
}
const fmtValEnt = c => fmtNum((c || 0) / 100, 2), fmtUnEnt = c => fmtNum((c || 0) / 100, 4).replace(/(,\d\d)0{1,2}$/, '$1'), fmtQ = v => fmtNum(v, 3).replace(/,?0+$/, '');
function cardEntrada(n, ni, it, i) {
 const c = n.escolhas[i], p = c.produtoId ? porIdProduto(c.produtoId) : null, extras = extrasEnt(), custo = custoEnt(it, c, extras), q = qtdEstoqueEnt(it, c), modo = modoPrecoEnt();
 const pct = c.pct ?? pctPorPreco(custo, c.venda, modo), d = k => `data-n="${ni}" data-i="${i}" data-k="${k}"`, ign = c.acao === 'ignorar';
 const un = p ? siglaUn(p) : c.unidadeId ? rotuloRef('unidades', c.unidadeId, 'sigla') : c.fator > 1 ? 'UN' : (it.unidade || 'UN');
 return `<div class="ent-it ${ign ? 'ignorado' : ''} ${c.acao === 'vincular' && !p ? 'pendente' : ''}" data-card="${ni}-${i}">
  <div class="ent-cab"><b>${i + 1}. ${esc(it.nome)}</b><small>${[it.sku && 'cód. ' + esc(it.sku), it.gtin && 'EAN ' + esc(it.gtin), it.ncm && 'NCM ' + esc(it.ncm)].filter(Boolean).join(' · ')} · na nota: ${fmtQ(it.qtd)} ${esc(it.unidade)} × ${fmtUnEnt(it.total / it.qtd)} = ${brl(it.total)}${it.extras ? ` · frete/IPI/ST ${brl(it.extras)}` : ''}</small></div>
  <div class="ent-linha"><label>O que fazer<select ${d('acao')}><option value="vincular" ${c.acao === 'vincular' ? 'selected' : ''}>Vincular a produto cadastrado</option><option value="novo" ${c.acao === 'novo' ? 'selected' : ''}>Cadastrar produto novo</option><option value="ignorar" ${ign ? 'selected' : ''}>Não dar entrada neste item</option></select></label>
   ${c.acao === 'vincular' ? `<label class="ent-prod">Produto (código, nome ou código de barras)<input list="dlEntProd" ${d('produto')} value="${p ? esc(rotuloProduto(p)) : ''}" placeholder="Digite para procurar…" autocomplete="off"><small class="${p ? 'muted' : 'erro'}">${p ? `Estoque ${fmtQ(p.estoque)} ${esc(siglaUn(p))} · custo ${brl(p.custo)} · venda ${brl(p.precoVarejo)}` : 'Produto não reconhecido: escolha na lista ou cadastre como novo.'}</small></label>` : ''}
   ${c.acao === 'novo' ? `<label>Unidade de venda<select ${d('unidadeId')}>${tabela('unidades').todos().filter(u => u.ativo !== false).map(u => `<option value="${esc(u.id)}" ${u.id === (c.unidadeId || (c.fator > 1 ? siglaDaNota('UN') : siglaDaNota(it.unidade))) ? 'selected' : ''}>${esc(u.sigla)}</option>`).join('')}</select></label>
    ${it.gtin ? `<div class="ent-gtin">${c.gtin ? `${c.gtin.imagem ? `<img src="${esc(c.gtin.imagem)}" alt="">` : ''}<span>${esc(c.gtin.descricao || '')}${c.gtin.marca ? ' · ' + esc(c.gtin.marca) : ''}<br><label class="mini-chk"><input type="checkbox" ${d('usarImagem')} ${c.usar?.imagem ? 'checked' : ''} ${c.gtin.imagem ? '' : 'disabled'}> foto</label><label class="mini-chk"><input type="checkbox" ${d('usarDescricao')} ${c.usar?.descricao ? 'checked' : ''}> descrição</label><label class="mini-chk"><input type="checkbox" ${d('usarMarca')} ${c.usar?.marca ? 'checked' : ''} ${c.gtin.marca ? '' : 'disabled'}> marca</label></span>` : c.gtinErro ? `<span class="muted">${esc(c.gtinErro)}</span>` : ''}<button type="button" class="botao" data-gtin-ent="${ni}-${i}">🔍 ${c.gtin ? 'Buscar de novo' : 'Buscar pelo código de barras'}</button></div>` : ''}` : ''}</div>
  ${ign ? '' : `<div class="ent-valores">
   <label>Qtd. comprada (${esc(it.unidade || 'un.')})<input ${d('qtd')} value="${fmtQ(c.qtd)}" inputmode="decimal"></label>
   <label title="Fracionado: quantas unidades de venda vêm em cada unidade comprada (caixa com 12, fardo com 6, pacote com 20 maços…)">Unidades por ${esc(it.unidade || 'embalagem')}<input ${d('fator')} value="${fmtQ(c.fator)}" inputmode="decimal"></label>
   <div class="ent-calc"><span>Entra no estoque</span><b data-saida="qtd">${fmtQ(q)} ${esc(un)}</b></div>
   <label>Valor unitário (R$ por ${esc(it.unidade || 'un.')})<input ${d('vUn')} value="${fmtUnEnt(c.vUn)}" inputmode="decimal"></label>
   <div class="ent-calc"><span data-rot="custo">Custo por ${esc(un)}</span><b data-saida="custo">${brl(custo)}</b></div>
   <label>${modo === 'margem' ? 'Margem' : 'Markup'} (%)<input ${d('pct')} value="${pct == null ? '' : fmtNum(pct, 2)}" inputmode="decimal"></label>
   <label>Preço de venda (R$)<input ${d('venda')} value="${c.venda ? fmtValEnt(c.venda) : ''}" inputmode="decimal" placeholder="0,00"></label>
   <label>Preço de atacado (R$)<input ${d('atacado')} value="${c.atacado ? fmtValEnt(c.atacado) : ''}" inputmode="decimal" placeholder="0,00"></label>
   <label>Atacado a partir de<input ${d('qtdAtacado')} value="${c.qtdAtacado ? fmtQ(c.qtdAtacado) : ''}" inputmode="decimal" placeholder="qtd."></label>
   ${c.acao === 'vincular' && p ? `<label class="chave"><input type="checkbox" ${d('atualizarPreco')} ${c.atualizarPreco ? 'checked' : ''}><span class="trilho"></span>Atualizar os preços do produto</label>` : ''}</div>`}</div>`;
}
function desenharXml() {
 entLista = listaProdutosOpcoes(); el('dlEntProd').innerHTML = entLista.map(p => `<option value="${esc(rotuloProduto(p))}">${esc(p.barras || '')}</option>`).join('');
 el('xmlNotas').innerHTML = xmlNotas.map((n, ni) => `<div class="bloco"><h3>NF ${esc(n.numero)} · ${esc(n.nome)} <small>${brl(n.total)} · ${dataBr(n.emissao)}</small></h3><small>${esc(n.chave)}${n.dups.length ? ` · ${n.dups.length} parcela(s)` : ' · sem parcelas informadas'}</small>
  ${n.itens.map((it, i) => cardEntrada(n, ni, it, i)).join('')}</div>`).join('');
 el('xmlOpcoes').hidden = !xmlNotas.length; el('xmlOk').disabled = !xmlNotas.length; resumoEnt();
}
function resumoEnt() {
 const t = {vincular:0, novo:0, ignorar:0, pend:0}; for (const n of xmlNotas) n.escolhas.forEach(c => { t[c.acao]++; if (c.acao === 'vincular' && !c.produtoId) t.pend++; });
 el('entResumo').textContent = xmlNotas.length ? `${t.vincular} vinculado(s)${t.pend ? ` (${t.pend} sem produto escolhido)` : ''} · ${t.novo} novo(s) · ${t.ignorar} fora da entrada` : '';
}
// Redesenha o item fora do evento atual (o "change" chega no blur, quando o foco já vai para outro campo).
const redesenharCard = (ni, i) => setTimeout(() => { const card = el('xmlNotas').querySelector(`[data-card="${ni}-${i}"]`); if (card?.isConnected && xmlNotas[ni]) card.outerHTML = cardEntrada(xmlNotas[ni], ni, xmlNotas[ni].itens[i], i); resumoEnt(); }, 0);
// Recalcula só os números do item (sem redesenhar, para não perder o campo em edição).
function recalcularCard(ni, i, origem) {
 const n = xmlNotas[ni], it = n.itens[i], c = n.escolhas[i], card = el('xmlNotas').querySelector(`[data-card="${ni}-${i}"]`); if (!card) return;
 const custo = custoEnt(it, c, extrasEnt()), modo = modoPrecoEnt(), campo = k => card.querySelector(`[data-k="${k}"]`);
 if (origem === 'pct') { c.venda = arredondarPreco(precoPorPct(custo, c.pct, modo), el('entArred').value); if (campo('venda')) campo('venda').value = c.venda ? fmtValEnt(c.venda) : ''; }
 else if (origem === 'venda') { c.pct = pctPorPreco(custo, c.venda, modo); if (campo('pct')) campo('pct').value = c.pct == null ? '' : fmtNum(c.pct, 2); }
 else if (c.pct != null && c.acao === 'novo') { c.venda = arredondarPreco(precoPorPct(custo, c.pct, modo), el('entArred').value); if (campo('venda')) campo('venda').value = c.venda ? fmtValEnt(c.venda) : ''; }
 else if (campo('pct')) { const pc = pctPorPreco(custo, c.venda, modo); campo('pct').value = pc == null ? '' : fmtNum(pc, 2); }
 const p = c.produtoId ? porIdProduto(c.produtoId) : null, un = p ? siglaUn(p) : c.unidadeId ? rotuloRef('unidades', c.unidadeId, 'sigla') : c.fator > 1 ? 'UN' : (it.unidade || 'UN');
 card.querySelector('[data-saida=qtd]').textContent = `${fmtQ(qtdEstoqueEnt(it, c))} ${un}`; card.querySelector('[data-saida=custo]').textContent = brl(custo);
 card.querySelector('[data-rot=custo]').textContent = 'Custo por ' + un;
 const selU = campo('unidadeId'); if (selU && !c.unidadeId) selU.value = c.fator > 1 ? siglaDaNota('UN') : siglaDaNota(it.unidade);
}
el('xmlNotas').addEventListener('input', e => {
 const t = e.target, k = t.dataset.k, n = xmlNotas[t.dataset.n]; if (!n || !k) return;
 const ni = +t.dataset.n, i = +t.dataset.i, c = n.escolhas[i], v = numero(t.value);
 if (['qtd', 'fator'].includes(k)) { if (Number.isFinite(v) && v > 0) { if (k === 'qtd') { const total = Math.round(c.qtd * c.vUn * 100) / 100; c.qtd = v; c.vUn = Math.round(total / v * 100) / 100; const f = el('xmlNotas').querySelector(`[data-card="${ni}-${i}"] [data-k="vUn"]`); if (f) f.value = fmtUnEnt(c.vUn); } else c.fator = v; recalcularCard(ni, i); } }
 else if (k === 'vUn') { if (Number.isFinite(v) && v >= 0) { c.vUn = Math.round(v * 10000) / 100; recalcularCard(ni, i); } }
 else if (k === 'pct') { c.pct = t.value.trim() === '' ? null : Number.isFinite(v) ? v : c.pct; if (c.acao === 'vincular') c.atualizarPreco = true; recalcularCard(ni, i, 'pct'); marcarAtualizar(ni, i); }
 else if (['venda', 'atacado'].includes(k)) { c[k] = Number.isFinite(v) && v >= 0 ? Math.round(v * 100) : 0; if (k === 'venda') { c.pct = null; recalcularCard(ni, i, 'venda'); } if (c.acao === 'vincular') c.atualizarPreco = true; marcarAtualizar(ni, i); }
 else if (k === 'qtdAtacado') c.qtdAtacado = Number.isFinite(v) && v > 0 ? v : 0;
});
const marcarAtualizar = (ni, i) => { const x = el('xmlNotas').querySelector(`[data-card="${ni}-${i}"] [data-k="atualizarPreco"]`); if (x) x.checked = xmlNotas[ni].escolhas[i].atualizarPreco; };
el('xmlNotas').addEventListener('change', e => {
 const t = e.target, k = t.dataset.k, n = xmlNotas[t.dataset.n]; if (!n || !k || !t.isConnected) return;
 const ni = +t.dataset.n, i = +t.dataset.i, c = n.escolhas[i];
 if (k === 'acao') { c.acao = t.value; if (c.acao === 'novo') c.produtoId = ''; if (c.acao === 'vincular' && !c.produtoId) { const s = sugerirProduto(n.itens[i], todosProdutos(), n.doc); if (s) Object.assign(c, {produtoId:s.id, venda:s.precoVarejo, atacado:s.precoAtacado, qtdAtacado:s.qtdAtacado}); } redesenharCard(ni, i); }
 else if (k === 'produto') { const p = acharProduto(t.value, entLista); c.produtoId = p?.id ?? ''; if (p) Object.assign(c, {venda:p.precoVarejo, atacado:p.precoAtacado, qtdAtacado:p.qtdAtacado, pct:null, atualizarPreco:false}); redesenharCard(ni, i); }
 else if (k === 'unidadeId') { c.unidadeId = t.value; recalcularCard(ni, i); }
 else if (k === 'atualizarPreco') c.atualizarPreco = t.checked;
 else if (/^usar/.test(k)) { c.usar = {...c.usar, [k.slice(4).toLowerCase()]:t.checked}; }
 else if (['qtd', 'fator', 'qtdAtacado'].includes(k)) { if (c[k]) t.value = fmtQ(c[k]); } // só formata o número digitado (redesenhar tiraria o foco do campo seguinte)
 else if (k === 'vUn') t.value = fmtUnEnt(c.vUn);
 else if (['venda', 'atacado'].includes(k)) t.value = c[k] ? fmtValEnt(c[k]) : '';
});
el('xmlNotas').addEventListener('click', e => { const b = e.target.closest('[data-gtin-ent]'); if (!b) return; const [ni, i] = b.dataset.gtinEnt.split('-').map(Number); seguro('gtin-entrada', () => buscarGtinEnt([[ni, i]])); });
async function buscarGtinEnt(pares) {
 let achou = 0;
 for (const [ni, i] of pares) {
  const n = xmlNotas[ni], it = n.itens[i], c = n.escolhas[i]; if (!it.gtin) continue;
  try { const r = await consultarGtin(it.gtin); c.gtin = r; c.gtinErro = ''; c.usar = {imagem:!!r.imagem, descricao:false, marca:!!r.marca}; achou++; }
  catch (err) { c.gtin = null; c.gtinErro = err.message; }
  redesenharCard(ni, i);
 }
 if (pares.length > 1) aviso(achou ? `${achou} de ${pares.length} produto(s) encontrados pelo código de barras. Marque foto, descrição e marca em cada item.` : 'Nenhum produto encontrado pelo código de barras.', !achou);
}
el('entCriarTodos').onclick = () => { for (const n of xmlNotas) n.escolhas.forEach(c => { if (c.acao === 'vincular' && !c.produtoId) c.acao = 'novo'; }); desenharXml(); };
el('entGtinTodos').onclick = () => seguro('gtin-entrada', () => buscarGtinEnt(xmlNotas.flatMap((n, ni) => n.escolhas.map((c, i) => c.acao === 'novo' && n.itens[i].gtin ? [ni, i] : null).filter(Boolean))));
el('entPctAplicar').onclick = () => { const v = numero(el('entPct').value); if (!Number.isFinite(v) || v < 0 || (modoPrecoEnt() === 'margem' && v >= 100)) { aviso(modoPrecoEnt() === 'margem' ? 'Informe a margem entre 0 e 99%.' : 'Informe o percentual de markup.', true); return; }
 for (const n of xmlNotas) n.escolhas.forEach((c, i) => { if (c.acao === 'ignorar') return; c.pct = v; c.venda = arredondarPreco(precoPorPct(custoEnt(n.itens[i], c, extrasEnt()), v, modoPrecoEnt()), el('entArred').value); if (c.acao === 'vincular') c.atualizarPreco = true; }); desenharXml(); };
el('entModo').onchange = () => { for (const n of xmlNotas) n.escolhas.forEach(c => { c.pct = null; }); desenharXml(); };
el('formXml').elements.extras.onchange = () => desenharXml();
function validarEntrada() {
 const erros = [];
 xmlNotas.forEach(n => n.escolhas.forEach((c, i) => { if (c.acao === 'ignorar') return; const it = n.itens[i], nome = `NF ${n.numero}, item ${i + 1} (${it.nome.slice(0, 40)})`;
  if (c.acao === 'vincular' && !c.produtoId) erros.push(`${nome}: escolha o produto ou marque “Cadastrar produto novo”.`);
  if (!(c.qtd > 0) || !(c.fator > 0)) erros.push(`${nome}: quantidade e unidades por embalagem precisam ser maiores que zero.`);
  const p = c.produtoId ? porIdProduto(c.produtoId) : null, unid = p?.unidadeId || c.unidadeId || (c.fator > 1 ? siglaDaNota('UN') : siglaDaNota(it.unidade));
  if (c.acao !== 'novo' || c.unidadeId || c.fator > 1) { const q = qtdEstoqueEnt(it, c); if (!unidadeFracionavel(unid) && !Number.isInteger(q)) erros.push(`${nome}: dá ${fmtNum(q, 3)} na unidade ${rotuloRef('unidades', unid, 'sigla') || 'UN'}, que não aceita fração. Ajuste a quantidade ou as unidades por embalagem.`); }
  if (c.atacado > 0 && !(c.qtdAtacado > 0)) erros.push(`${nome}: informe a partir de quantas unidades vale o preço de atacado.`); }));
 return erros;
}
el('formXml').onsubmit = e => {
 e.preventDefault();
 seguro('xml-nfe', async () => {
  const f = el('formXml').elements, opc = {tipoNovo:f.tipoNovo.value, custo:f.custo.checked, contas:f.contas.checked, extras:f.extras.checked, modoPreco:modoPrecoEnt()}, resumo = []; el('xmlErro').textContent = '';
  const erros = validarEntrada(); if (erros.length) { el('xmlErro').textContent = erros.join(' '); orientar('Entrada de nota', erros, false); return; }
  const semPreco = opc.tipoNovo === 'venda' ? xmlNotas.flatMap(n => n.escolhas.filter(c => c.acao === 'novo' && !(c.venda > 0))).length : 0;
  if (semPreco && !(await confirmar(`${semPreco} produto(s) novo(s) vão ser cadastrados sem preço de venda. Dar entrada assim mesmo? (Dá para colocar o preço depois no cadastro.)`, {titulo:'Produtos sem preço', ok:'Dar entrada'}))) return;
  const restantes = [], buscarDepois = [], fotos = [];
  for (const n of xmlNotas) {
   try { const r = aplicarNfe(n, n.escolhas, opc); fotos.push(...r.fotos); if (f.gtin.checked) buscarDepois.push(...r.novos.filter(x => x.gtin && !x.comDados)); resumo.push(`NF ${n.numero}: ${r.lancados} item(ns)${r.criados ? `, ${r.criados} produto(s) cadastrado(s)` : ''}${r.titulos ? `, ${r.titulos} parcela(s)` : ''}`); }
   catch (err) { restantes.push(n); orientar('NF-e XML', `NF ${n.numero}: ${err.message}`, false); el('xmlErro').textContent += `NF ${n.numero}: ${err.message} `; }
  }
  xmlNotas = restantes; desenharXml();
  for (const x of fotos) { try { await bancoImagens.gravar({id:novoId(), ...x, ordem:0}); } catch (err) { logErros.gravar('foto-entrada', err.message, err.stack); } }
  if (resumo.length) aviso(resumo.join(' · ') + (fotos.length ? ` · ${fotos.length} foto(s)` : ''));
  if (!restantes.length) el('dlgXml').close();
  if (buscarDepois.length) completarPeloGtin(buscarDepois);
 });
};
// Produtos novos da nota que não passaram pela busca: foto, NCM e marca pelo código de barras depois da entrada.
async function completarPeloGtin(lista) {
 let fotos = 0, falhas = 0;
 for (const x of lista) {
  try {
   const r = await svcChamar('/gtin/' + encodeURIComponent(x.gtin), {tempoMs:20000}); if (!r.ok) throw new Error(r.erro);
   const p = porIdProduto(x.id); if (!p) continue;
   tabProdutos.salvar({id:p.id, ...(r.ncm && !p.ncm ? {ncm:r.ncm} : {}), ...(r.marca && !p.marcaId ? {marcaId:marcaPorNome(r.marca)} : {})});
   if (r.imagem && !(await bancoImagens.porProduto(p.id)).length) { await bancoImagens.gravar({id:novoId(), produtoId:p.id, nome:(r.descricao || p.descricao).slice(0, 80), dataUrl:r.imagem}); fotos++; }
  } catch (e) { falhas++; if (falhas === 1) aviso('Busca pelo código de barras: ' + e.message, true); }
 }
 if (fotos) aviso(`${fotos} foto(s) de produto encontrada(s) pelo código de barras.`);
}

// ---------- cadastro das notas de entrada ----------
Object.assign(cadastros, {
 notasEntrada:{slug:'notas-de-entrada', titulo:'Entrada de nota fiscal', singular:'nota de entrada', icone:'notas', modulo:'notas-fiscais', pai:PAI.nf,
  aviso:'Use “Importar XML” para lançar uma nota de compra. As notas importadas ficam aqui para consulta e não podem ser excluídas, para não duplicar o estoque.',
  campos:[{n:'fornecedor', r:'Fornecedor', t:'texto', max:80}, {n:'numero', r:'Número', t:'texto', max:12}, {n:'serie', r:'Série', t:'texto', max:4}, {n:'emissao', r:'Emissão', t:'data'}, {n:'total', r:'Valor total (R$)', t:'din'}, {n:'itens', r:'Itens lançados', t:'int'}, {n:'chave', r:'Chave de acesso', t:'texto', max:44}],
  colunas:['emissao', 'fornecedor', 'numero', 'total', 'itens', 'chave'], ordenar:(a, b) => String(b.emissao).localeCompare(String(a.emissao)),
  antesExcluir:() => 'Notas importadas não podem ser excluídas: isso permitiria importar de novo e duplicar o estoque. Para corrigir, use o ajuste de estoque.',
  acoes:[{id:'xml', rotulo:'Importar XML', icone:'exportar', sempre:true, fn:(r, rec) => abrirEntradaXml().addEventListener('close', rec, {once:true})}]}
});

// ---------- rotas do módulo Estoque ----------
const janelaRelatorio = (chave, nome, icone, pai, id) => janela(chave, nome, icone, pai, () => { abrirRelatorio(relatoriosCatalogo.find(r => r.id === id).gerar()); return el('dlgRelatorio'); });
janela('estoque/ajuste', 'Ajuste de estoque', 'estoque', 'estoque', () => { abrirAjusteGeral(); return el('dlgAjuste'); });
emBreve('estoque/transferencia', 'Transferência de estoque', 'estoque', 'estoque', 'Hoje o saldo é um só por produto. A transferência entre locais (Venda, Depósito…) entra junto com o PDV, quando o saldo passar a ser guardado por local.');
janelaRelatorio('estoque/atual', 'Estoque atual', 'estoque', 'estoque', 'posicao-estoque');
janelaRelatorio('estoque/movimentacao', 'Movimentação de estoque', 'listagem', 'estoque', 'kardex');
janelaRelatorio('estoque/lista-de-compras', 'Lista de compras', 'notas', 'estoque', 'sugestao-compras');
janelaRelatorio('estoque/relatorio', 'Relatório de estoque', 'listagem', 'estoque', 'posicao-estoque');
janelaRelatorio('estoque/inventario', 'Inventário: contagem × sistema', 'listagem', 'estoque', 'inventario');
janelaRelatorio('estoque/perdas', 'Perdas e descartes', 'estoque', 'estoque', 'perdas');
rotas.estoque.itens = [['Locais de estoque', 'estoque', '#produtos/locais-de-estoque'], 'estoque/ajuste', 'estoque/transferencia', 'estoque/atual', 'estoque/movimentacao', 'estoque/inventario', 'estoque/perdas', 'estoque/lista-de-compras', 'estoque/relatorio'];
cad('notas-fiscais/entrada', 'notasEntrada', 'notas-fiscais');
janela('notas-fiscais/assistente', 'Assistente de entrada (XML)', 'notas', 'notas-fiscais', () => abrirEntradaXml());
