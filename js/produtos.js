'use strict';
// Produtos: modelo de dados, menu do módulo, lista, ajuste de estoque, duplicar, excluir e listagem para impressão.

const tabProdutos = tabela('produtos');
const produtoPadrao = () => ({
 ativo:true, tipo:'venda', descricao:'', barras:'', referencia:'', descAlt:'', unidadeId:'u-un', categoriaId:'', localizacaoId:'', marcaId:'', similarId:'',
 precoVarejo:0, precoOferta:0, ofertaIni:'', ofertaFim:'', markup:0, precoAtacado:0, qtdAtacado:0, preco3:0, qtd3:0, custo:0,
 flags:{precoVariavel:false, fracionado:false, balanca:false, estoqueComposto:false, pesagemAuto:false, soBalanca:false, comissao:false, descVariavel:false, tara:false, variacoes:false, loja2k:false},
 fracionamentoId:'', balancaCodigo:'', minimo:0, maximo:0, comissaoPct:0, validadeDias:0, peso:0, altura:0, largura:0, profundidade:0,
 estadualId:'', pisId:'', cofinsId:'', reformaId:'', ncm:'', ncmDesc:'', cest:'', agregacao:0, origem:'0', cfop:'',
 setores:[], fornecedores:[], observacoes:'', custos:[], componentes:[], estoque:0,
 canais:{salao:true, delivery:true, totem:true}, cardapioDesc:'', preparoMin:0, destaque:false, historico:[],
 // restaurante/bar (recursos opcionais da Implantação): tamanhos, happy hour e dias de venda
 tamanhos:{}, tamanhoPadrao:'', hh:{ativo:false, modo:'pct', pct:0, preco:0, ini:'17:00', fim:'20:00', d0:false, d1:false, d2:false, d3:false, d4:false, d5:false, d6:false, pdv:true, mesa:true, comanda:true, delivery:true},
 diasVenda:{d0:true, d1:true, d2:true, d3:true, d4:true, d5:true, d6:true}
});
function normalizarProduto(p) {
 const base = produtoPadrao();
 const r = {...base, ...p, flags:{...base.flags, ...p.flags}, canais:{...base.canais, ...p.canais}, hh:{...base.hh, ...p.hh}, diasVenda:{...base.diasVenda, ...p.diasVenda}, tamanhos:{...(p.tamanhos && typeof p.tamanhos === 'object' && !Array.isArray(p.tamanhos) ? p.tamanhos : {})}};
 // Produtos gravados pela primeira versão desta tela usavam outros nomes de campo.
 if (p.venda !== undefined && p.precoVarejo === undefined) r.precoVarejo = p.venda;
 if (typeof p.unidade === 'string' && !p.unidadeId) r.unidadeId = 'u-' + p.unidade.toLowerCase();
 for (const k of ['setores', 'fornecedores', 'custos', 'componentes', 'historico']) if (!Array.isArray(r[k])) r[k] = [];
 return r;
}
const todosProdutos = () => tabProdutos.todos().map(normalizarProduto);
const porIdProduto = id => { const p = id ? tabProdutos.porId(id) : null; return p ? normalizarProduto(p) : null; };
function proximoCodigo() { return String(tabProdutos.todos().reduce((m, p) => Math.max(m, /^\d+$/.test(p.codigo) ? Number(p.codigo) : 0), 0) + 1); }
const margemLucro = p => p.precoVarejo > 0 ? ((p.precoVarejo - p.custo) / p.precoVarejo) * 100 : 0;
function ofertaVigente(p) {
 if (!(p.precoOferta > 0)) return false;
 const h = hoje();
 return (!p.ofertaIni || p.ofertaIni <= h) && (!p.ofertaFim || p.ofertaFim >= h);
}
const precoAtual = p => ofertaVigente(p) ? p.precoOferta : p.precoVarejo;
const nomeUsuario = () => sessaoAtual()?.nome ?? 'SISTEMA';
function anotar(p, texto) {
 p.historico = [{em:new Date().toISOString(), usuario:nomeUsuario(), texto}, ...(p.historico ?? [])].slice(0, 200);
}
const tipoRotulo = t => (tipoProduto.find(x => x[0] === t) ?? [, t])[1];
const unidadeFracionavel = id => !!tabela('unidades').porId(id)?.fracionavel;

// ---------- menu do módulo ----------
function telaHubProdutos() {
 const itens = [['Produtos', 'cubo', '#produtos/produtos'], ...Object.keys(cadastros).filter(k => !cadastros[k].oculto && (cadastros[k].modulo ?? 'produtos') === 'produtos').sort((a, b) => cadastros[a].ordem - cadastros[b].ordem)
  .map(k => [cadastros[k].titulo, cadastros[k].icone, '#produtos/' + cadastros[k].slug])];
 itens.splice(8, 0, ['Listagem de produtos', 'listagem', '#produtos/listagem']);
 itens.splice(itens.length - 3, 0, ['Componentes', 'componentes', '#produtos/componentes']);
 tela.innerHTML = cabecalho(ic.cubo, [['Produtos']]) + `<div class="grade sub" id="grade">${itens.map(([nome, icone, href], i) =>
  `<a class="cartao" href="${href}" style="${estiloBloco(i)}" data-n="${esc(norm(nome))}"><span class="cartao-nome">${esc(nome)}</span>${ic[icone] ?? ic.cubo}</a>`).join('')}</div>
  <p class="vazio" id="vazio" hidden>Nenhuma opção com esse nome.</p>`;
 definirBusca('Procurando algo?', t => {
  let achou = 0;
  for (const c of tela.querySelectorAll('.cartao')) { const ok = c.dataset.n.includes(norm(t.trim())); c.hidden = !ok; achou += ok; }
  el('vazio').hidden = achou > 0;
 });
}

// ---------- excluir e duplicar ----------
async function excluirProduto(id) {
 const p = porIdProduto(id); if (!p) return false;
 const usam = todosProdutos().filter(x => x.id !== id && x.componentes.some(c => c.produtoId === id));
 if (usam.length) { aviso(`Não dá para excluir: este produto é componente de ${usam.slice(0, 3).map(x => x.descricao).join(', ')}${usam.length > 3 ? ' e mais ' + (usam.length - 3) : ''}. Inative-o se não for mais vender.`, true); return false; }
 if (!(await confirmar(`Excluir o produto ${p.codigo} · ${p.descricao}? Esta ação não pode ser desfeita. Se você só quer parar de vender, inative o produto.`, {titulo:'Excluir produto', ok:'Excluir', perigo:true}))) return false;
 tabProdutos.remover(id);
 try { await bancoImagens.apagarDoProduto(id); } catch (err) { logErros.gravar('galeria', err.message, err.stack); }
 aviso('Produto excluído.');
 return true;
}
async function duplicarProduto(id) {
 const p = porIdProduto(id); if (!p) return null;
 const novo = clonar(p);
 novo.id = novoId(); novo.codigo = proximoCodigo(); novo.barras = ''; novo.descricao = (p.descricao + ' (cópia)').slice(0, 120);
 novo.estoque = 0; novo.fornecedores = []; novo.custos = []; novo.historico = [];
 delete novo.criadoEm; delete novo.atualizadoEm; delete novo.versao;
 anotar(novo, `Criado como cópia do produto ${p.codigo}.`);
 const salvo = tabProdutos.salvar(novo);
 try { for (const im of await bancoImagens.porProduto(id)) await bancoImagens.gravar({...im, id:novoId(), produtoId:salvo.id}); } catch (err) { logErros.gravar('galeria', err.message, err.stack); }
 return salvo;
}

// ---------- ajuste de estoque ----------
document.body.insertAdjacentHTML('beforeend', `<dialog id="dlgEstoque" class="pequeno"><form id="formEstoque" novalidate><h2>Ajustar estoque</h2><p id="estProduto" class="muted"></p>
 <div class="campos"><label>Tipo de ajuste<select name="modo"><option value="definir">Definir a quantidade contada (inventário)</option><option value="entrada">Dar entrada</option><option value="saida">Dar saída</option></select></label>
 <label>Quantidade<input name="qtd" inputmode="decimal" autocomplete="off"><small class="erro" data-e="qtd"></small></label>
 <label>Motivo<select name="motivo"><option>Inventário</option><option>Perda ou avaria</option><option>Devolução</option><option>Correção de cadastro</option><option>Outro</option></select></label>
 <label>Observação (opcional)<input name="obs" maxlength="120" autocomplete="off"></label></div>
 <p id="estResultado" class="muted"></p><p class="erro" id="estErro" role="alert"></p>
 <div class="rodape-dlg"><button type="button" id="estCancelar">Cancelar <kbd>Esc</kbd></button><button class="primario" type="submit">Aplicar ajuste <kbd>F10</kbd></button></div></form></dialog>`);
const dlgEst = el('dlgEstoque'), formEst = el('formEstoque');
let ajusteAtual = null;
function abrirAjusteEstoque(id, depois) {
 const p = porIdProduto(id); if (!p) return;
 ajusteAtual = {id, depois};
 formEst.reset(); el('estErro').textContent = ''; formEst.querySelector('[data-e]').textContent = '';
 const un = rotuloRef('unidades', p.unidadeId, 'sigla');
 el('estProduto').textContent = `${p.codigo} · ${p.descricao} · estoque atual: ${fmtNum(p.estoque, 3)} ${un}`;
 atualizarResultadoEstoque();
 abrirDialogo(dlgEst); formEst.elements.qtd.focus();
}
function novoEstoque() {
 const p = porIdProduto(ajusteAtual.id), q = numero(formEst.elements.qtd.value), m = formEst.elements.modo.value;
 if (!Number.isFinite(q) || q < 0 || formEst.elements.qtd.value.trim() === '') return null;
 return Math.round((m === 'definir' ? q : m === 'entrada' ? p.estoque + q : p.estoque - q) * 1000) / 1000;
}
function atualizarResultadoEstoque() {
 const n = novoEstoque();
 el('estResultado').textContent = n === null ? '' : `Estoque depois do ajuste: ${fmtNum(n, 3)}`;
}
formEst.addEventListener('input', atualizarResultadoEstoque);
el('estCancelar').onclick = () => dlgEst.close();
dlgEst.onF10 = () => formEst.requestSubmit();
enterAvanca(dlgEst);
formEst.onsubmit = e => {
 e.preventDefault();
 seguro('estoque', () => {
  const p = porIdProduto(ajusteAtual.id), n = novoEstoque(), f = formEst.elements;
  if (n === null) { formEst.querySelector('[data-e]').textContent = 'Informe a quantidade (número igual ou maior que zero).'; f.qtd.focus(); return; }
  if (n < 0) { el('estErro').textContent = 'A saída é maior que o estoque disponível.'; return; }
  if (!unidadeFracionavel(p.unidadeId) && !Number.isInteger(n)) { el('estErro').textContent = 'Esta unidade não aceita quantidade fracionada.'; return; }
  const antes = p.estoque; p.estoque = n;
  anotar(p, `Estoque ajustado de ${fmtNum(antes, 3)} para ${fmtNum(n, 3)} · ${f.motivo.value}${f.obs.value.trim() ? ' · ' + f.obs.value.trim() : ''}.`);
  tabProdutos.salvar(p);
  dlgEst.close(); aviso('Estoque ajustado.');
  ajusteAtual.depois?.(p);
 });
};

// ---------- lista de produtos ----------
const filtroLista = {status:'ativos', por:'tudo', tipo:'todos', texto:'', ordem:'descricao', dir:1};
const colunasLista = [['codigo', 'Código'], ['descricao', 'Descrição'], ['categoria', 'Categoria'], ['setor', 'Setor'], ['precoVarejo', '$ Varejo', 'num'], ['custo', 'Custo', 'num'], ['lucro', 'Lucro', 'num'], ['estoque', 'Estoque', 'num']];
function linhasProdutos(tipoFixo, produtos, filtro = filtroLista) {
 const cat = new Map(tabela('categorias').todos().map(c => [c.id, c.nome])), set = new Map(tabela('setores').todos().map(c => [c.id, c.nome])), un = new Map(tabela('unidades').todos().map(c => [c.id, c.sigla]));
 const f = {...filtro, tipo:tipoFixo ?? filtro.tipo}, t = norm(f.texto.trim());
 const busca = p => {
  const campos = {tudo:[p.codigo, p.descricao, p.barras], codigo:[p.codigo], nome:[p.descricao], barras:[p.barras], referencia:[p.referencia], categoria:[cat.get(p.categoriaId)]}[f.por];
  return norm(campos.map(x => x ?? '').join(' ')).includes(t);
 };
 const lista = produtos.filter(p => (f.status === 'todos' || (f.status === 'ativos') === p.ativo) && (f.tipo === 'todos' || p.tipo === f.tipo) && busca(p))
  .map(p => ({...p, categoria:cat.get(p.categoriaId) ?? '', setor:p.setores.map(s => set.get(s)).filter(Boolean).join(', '), lucro:margemLucro(p), un:un.get(p.unidadeId) ?? ''}));
 const chave = f.ordem;
 lista.sort((a, b) => {
  const x = a[chave], y = b[chave];
  const r = typeof x === 'number' && typeof y === 'number' ? x - y : String(x ?? '').localeCompare(String(y ?? ''), 'pt-BR', {numeric:true});
  return r * f.dir;
 });
 return lista;
}
function exportarProdutosCsv(lista, nome = 'produtos') {
 const cab = ['Código', 'Descrição', 'Tipo', 'Categoria', 'Setor', 'Unidade', 'Código de barras', 'Referência', 'Preço de varejo', 'Preço de atacado', 'Preço de oferta', 'Custo', 'Lucro (%)', 'Estoque', 'Estoque mínimo', 'NCM', 'Situação'];
 const linhas = lista.map(p => [p.codigo, p.descricao, tipoRotulo(p.tipo), p.categoria, p.setor, p.un, p.barras, p.referencia, reais(p.precoVarejo), reais(p.precoAtacado), reais(p.precoOferta), reais(p.custo), fmtNum(p.lucro), fmtNum(p.estoque, 3), fmtNum(p.minimo, 3), p.ncm, p.ativo ? 'Ativo' : 'Inativo']);
 baixarArquivo([cab, ...linhas].map(l => l.map(celulaCsv).join(';')).join('\r\n'), `${nome}-${hoje()}.csv`);
 aviso(`${lista.length} produto(s) exportado(s) em CSV. Abra no Excel.`);
}

function telaListaProdutos({tipo:tipoFixo = null} = {}) {
 const titulo = tipoFixo === 'componente' ? 'Componentes' : 'Produtos';
 const botao = (id, icone, texto, extra = '', atalho = '') => `<button class="btn-barra ${extra}" id="${id}" type="button">${bi[icone]}<span>${texto}</span>${atalho ? `<kbd>${atalho}</kbd>` : ''}</button>`;
 tela.innerHTML = cabecalho(ic.cubo, [['Produtos', '#produtos'], [titulo]]) +
  `<div class="barra-ferramentas">${botao('lNovo', 'novo', 'Novo', 'primario', 'F2')}${botao('lAlterar', 'alterar', 'Alterar')}${botao('lExcluir', 'excluir', 'Excluir', '', 'Del')}${botao('lDuplicar', 'duplicar', 'Duplicar')}${botao('lEtiqueta', 'etiqueta', 'Etiqueta')}${botao('lCartaz', 'cartaz', 'Cartaz')}${botao('lExportar', 'exportar', 'Exportar')}</div>
  <div class="filtros"><label>Situação<select id="fStatus"><option value="ativos">Ativos</option><option value="inativos">Inativos</option><option value="todos">Todos</option></select></label>
   <label>Pesquisar em<select id="fPor"><option value="tudo">Código, nome ou código de barras</option><option value="codigo">Código</option><option value="nome">Nome</option><option value="barras">Código de barras</option><option value="referencia">Referência</option><option value="categoria">Categoria</option></select></label>
   <label>Tipo de produto<select id="fTipo" ${tipoFixo ? 'disabled' : ''}><option value="todos">Todos</option>${tipoProduto.map(([v, r]) => `<option value="${v}">${esc(r)}</option>`).join('')}</select></label>
   <label class="grande">Pesquisar<input id="fTexto" type="search" placeholder="Digite e a lista filtra" autocomplete="off"></label>
   <button class="btn-barra" id="lEstoque" type="button" disabled>${bi.estoque}<span>Ajustar estoque</span></button></div>
  <div class="tabela-area alta"><table id="tabelaProdutos"><thead><tr>${colunasLista.map(([k, r, t]) => `<th class="${t ?? ''}"><button type="button" class="ordena" data-ordem="${k}" aria-label="Ordenar por ${r}">${esc(r)}<span class="seta"></span></button></th>`).join('')}</tr></thead><tbody id="lLinhas"></tbody></table></div>
  <p class="vazio" id="lVazio" hidden></p>
  <div class="rodape-lista"><span class="legenda"><i class="dot azul"></i> Componente <i class="dot verde"></i> Consumo <i class="dot vermelho"></i> Estoque abaixo do mínimo</span><span id="lTotal"></span></div>`;
 let todos = [], escolhido = '', linhas = [];
 const f = filtroLista, LIMITE = 500;
 el('fStatus').value = f.status; el('fPor').value = f.por; el('fTipo').value = tipoFixo ?? f.tipo; el('fTexto').value = f.texto;
 const desenhar = () => {
  linhas = linhasProdutos(tipoFixo, todos);
  const mostrar = linhas.slice(0, LIMITE);
  el('lLinhas').innerHTML = mostrar.map(p => `<tr data-id="${esc(p.id)}" class="${p.id === escolhido ? 'escolhida' : ''} ${p.minimo > 0 && p.estoque < p.minimo ? 'abaixo' : ''}" aria-selected="${p.id === escolhido}"><td>${p.tipo === 'componente' ? '<i class="dot azul" title="Componente"></i>' : p.tipo === 'consumo' ? '<i class="dot verde" title="Consumo"></i>' : ''}${esc(p.codigo)}</td><td class="forte">${esc(p.descricao)}${p.ativo ? '' : ' <span class="sel off">Inativo</span>'}</td><td>${esc(p.categoria)}</td><td>${esc(p.setor)}</td><td class="num">${brl(p.precoVarejo)}</td><td class="num">${brl(p.custo)}</td><td class="num">${fmtNum(p.lucro, 1)} %</td><td class="num">${fmtNum(p.estoque, unidadeFracionavel(p.unidadeId) ? 3 : 0)} ${esc(p.un)}</td></tr>`).join('');
  for (const b of tela.querySelectorAll('.ordena')) b.querySelector('.seta').textContent = b.dataset.ordem === f.ordem ? (f.dir === 1 ? '▲' : '▼') : '';
  el('lVazio').hidden = linhas.length > 0;
  el('lVazio').textContent = todos.length ? 'Nenhum produto encontrado com esses filtros.' : 'Nenhum produto cadastrado. Use “Novo” (F2) para cadastrar o primeiro.';
  el('lTotal').textContent = `${linhas.length} produto(s)${linhas.length > LIMITE ? ` · mostrando os ${LIMITE} primeiros, refine a pesquisa` : ''}`;
  const tem = linhas.some(p => p.id === escolhido);
  for (const id of ['lAlterar', 'lExcluir', 'lDuplicar', 'lEtiqueta', 'lCartaz', 'lEstoque']) el(id).disabled = !tem;
  el('lExportar').disabled = linhas.length === 0;
 };
 const carregar = () => seguro('produtos', () => { todos = todosProdutos(); desenhar(); });
 const abrir = (id, novo = false) => abrirProduto(id, {novo, tipo:tipoFixo ?? (f.tipo !== 'todos' ? f.tipo : 'venda'), aoMudar:r => { if (r) escolhido = r; carregar(); }});
 const alterar = () => escolhido && abrir(escolhido);
 const excluir = () => seguro('produtos', async () => { if (escolhido && await excluirProduto(escolhido)) { escolhido = ''; carregar(); } });
 atalhoNovo = () => abrir(null, true);
 atalhoBusca = () => el('fTexto').focus();
 el('lNovo').onclick = atalhoNovo; el('lAlterar').onclick = alterar; el('lExcluir').onclick = excluir;
 el('lDuplicar').onclick = () => seguro('produtos', async () => { const c = await duplicarProduto(escolhido); if (c) { escolhido = c.id; carregar(); aviso('Produto duplicado. Ajuste os dados da cópia.'); abrir(c.id); } });
 el('lEtiqueta').onclick = () => seguro('etiqueta', () => abrirEtiquetas(porIdProduto(escolhido)));
 el('lCartaz').onclick = () => seguro('cartaz', () => abrirCartaz(porIdProduto(escolhido)));
 el('lExportar').onclick = () => seguro('exportar', () => exportarProdutosCsv(linhas, tipoFixo === 'componente' ? 'componentes' : 'produtos'));
 el('lEstoque').onclick = () => abrirAjusteEstoque(escolhido, carregar);
 for (const [id, chave] of [['fStatus', 'status'], ['fPor', 'por'], ['fTipo', 'tipo']]) el(id).onchange = e => { f[chave] = e.target.value; desenhar(); };
 el('fTexto').oninput = e => { f.texto = e.target.value; desenhar(); };
 el('tabelaProdutos').querySelector('thead').onclick = e => { const b = e.target.closest('[data-ordem]'); if (!b) return; if (f.ordem === b.dataset.ordem) f.dir *= -1; else { f.ordem = b.dataset.ordem; f.dir = 1; } desenhar(); };
 el('lLinhas').onclick = e => { const tr = e.target.closest('tr'); if (tr) { escolhido = tr.dataset.id; desenhar(); } };
 el('lLinhas').ondblclick = e => { if (e.target.closest('tr')) alterar(); };
 teclasTela = e => {
  if (e.target.matches('input,select,textarea,button')) return;
  const i = linhas.findIndex(p => p.id === escolhido);
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const p = linhas[Math.max(0, Math.min(Math.min(linhas.length, LIMITE) - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]; if (p) { escolhido = p.id; desenhar(); el('lLinhas').querySelector('.escolhida')?.scrollIntoView({block:'nearest'}); } }
  else if (e.key === 'Enter' && escolhido) { e.preventDefault(); alterar(); }
  else if (e.key === 'Delete' && escolhido) { e.preventDefault(); excluir(); }
 };
 definirBusca('Procurando algo?', () => {});
 carregar();
}

// ---------- listagem de produtos (relatório) ----------
function telaListagemProdutos() {
 const cats = tabela('categorias').todos().sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'));
 tela.innerHTML = cabecalho(ic.listagem, [['Produtos', '#produtos'], ['Listagem de produtos']]) +
  `<p class="muted">Relatório para conferência ou impressão. Escolha os filtros e use Imprimir ou Exportar.</p>
  <div class="filtros"><label>Categoria<select id="rCat"><option value="">Todas</option>${cats.map(c => `<option value="${esc(c.id)}">${esc(c.nome)}</option>`).join('')}</select></label>
   <label>Situação<select id="rStatus"><option value="ativos">Ativos</option><option value="inativos">Inativos</option><option value="todos">Todos</option></select></label>
   <label>Tipo<select id="rTipo"><option value="todos">Todos</option>${tipoProduto.map(([v, r]) => `<option value="${v}">${esc(r)}</option>`).join('')}</select></label>
   <label>Ordenar por<select id="rOrdem"><option value="descricao">Descrição</option><option value="codigo">Código</option><option value="categoria">Categoria</option><option value="precoVarejo">Preço de varejo</option></select></label>
   <button class="btn-barra" id="rImprimir" type="button">${bi.imprimir}<span>Relatório</span></button><button class="btn-barra" id="rExportar" type="button">${bi.exportar}<span>Exportar</span></button></div>
  <div class="tabela-area alta"><table><thead><tr><th>Código</th><th>Descrição</th><th>Categoria</th><th>Un.</th><th class="num">$ Varejo</th><th class="num">Custo</th><th class="num">Estoque</th></tr></thead><tbody id="rLinhas"></tbody></table></div>
  <p class="vazio" id="rVazio" hidden>Nenhum produto com esses filtros.</p><div class="rodape-lista"><span id="rTotal"></span></div>`;
 let linhas = [];
 const desenhar = () => seguro('listagem', () => {
  const st = el('rStatus').value, ti = el('rTipo').value, cat = el('rCat').value;
  const base = linhasProdutos(null, todosProdutos().filter(p => (st === 'todos' || (st === 'ativos') === p.ativo) && (ti === 'todos' || p.tipo === ti) && (!cat || p.categoriaId === cat)), {status:'todos', por:'tudo', tipo:'todos', texto:'', ordem:'descricao', dir:1});
  const o = el('rOrdem').value; linhas = [...base].sort((a, b) => (typeof a[o] === 'number' ? a[o] - b[o] : String(a[o]).localeCompare(String(b[o]), 'pt-BR', {numeric:true})));
  el('rLinhas').innerHTML = linhas.slice(0, 1000).map(p => `<tr><td>${esc(p.codigo)}</td><td class="forte">${esc(p.descricao)}</td><td>${esc(p.categoria)}</td><td>${esc(p.un)}</td><td class="num">${brl(p.precoVarejo)}</td><td class="num">${brl(p.custo)}</td><td class="num">${fmtNum(p.estoque, 3)}</td></tr>`).join('');
  el('rVazio').hidden = linhas.length > 0; el('rTotal').textContent = `${linhas.length} produto(s)${linhas.length > 1000 ? ' · a tela mostra 1000, a impressão e o CSV levam todos' : ''}`;
 });
 for (const id of ['rCat', 'rStatus', 'rTipo', 'rOrdem']) el(id).onchange = desenhar;
 el('rExportar').onclick = () => seguro('exportar', () => exportarProdutosCsv(linhas, 'listagem-de-produtos'));
 el('rImprimir').onclick = () => seguro('relatorio', () => abrirRelatorio({titulo:'Listagem de produtos', arquivo:'listagem-de-produtos', filtros:[['Situação', el('rStatus').selectedOptions[0].text], ['Tipo', el('rTipo').selectedOptions[0].text], ['Categoria', el('rCat').selectedOptions[0].text], ['Ordem', el('rOrdem').selectedOptions[0].text]],
  colunas:[{t:'Código'}, {t:'Descrição'}, {t:'Categoria'}, {t:'Un.'}, {t:'Varejo', tipo:'moeda'}, {t:'Custo', tipo:'moeda'}, {t:'Estoque', tipo:'num'}], linhas:linhas.map(p => [p.codigo, p.descricao, p.categoria, p.un, p.precoVarejo, p.custo, p.estoque])}));
 definirBusca('Procurando algo?', () => {});
 desenhar();
}
