'use strict';
// Módulo Produção (vem do KFood): estoque da cozinha, entrada de insumos, preparo e porcionamento com rendimento,
// fichas técnicas e produção por receita, saída de prontos, lotes, etiquetas, alertas, venda por peso (açaí), equipe e ponto, backup.
// Os insumos são produtos do tipo Insumo: o estoque e o custo médio são os mesmos usados pelas vendas e pelos relatórios.

// ---------- formulário genérico ----------
document.body.insertAdjacentHTML('beforeend', `<dialog id="dlgForm"><form id="formGen" novalidate><h2 id="fgTitulo"></h2><p class="muted" id="fgAviso" hidden></p><div class="campos" id="fgCampos"></div>
 <p class="muted" id="fgPrevia" role="status"></p><p class="erro" id="fgErro" role="alert"></p><div class="rodape-dlg"><button type="button" id="fgCancelar">Cancelar</button><button class="primario" type="submit" id="fgOk">Salvar</button></div></form></dialog>`);
let formGen = null;
function lerForm(def, f, comErro = true) {
 const v = {}, erros = {};
 for (const c of def.campos) {
  const bruto = c.t === 'chk' ? f[c.n].checked : String(f[c.n].value ?? '').trim();
  if (c.t === 'produto') { const p = acharProduto(bruto, c.lista); v[c.n] = p ? porIdProduto(p.id) : null; if (!p && (c.obrig !== false || bruto)) erros[c.n] = 'Escolha um produto da lista.'; }
  else if (c.t === 'num') { v[c.n] = bruto === '' ? (c.obrig === false ? 0 : NaN) : numero(bruto); if (!Number.isFinite(v[c.n]) || v[c.n] < (c.min ?? 0) || (c.positivo && !(v[c.n] > 0))) erros[c.n] = c.positivo ? 'Informe um número maior que zero.' : 'Informe um número válido.'; }
  else if (c.t === 'din') { v[c.n] = bruto === '' ? (c.obrig === false ? 0 : NaN) : centavos(bruto); if (!Number.isFinite(v[c.n]) || v[c.n] < 0) erros[c.n] = 'Informe o valor, como 150,00.'; }
  else { v[c.n] = bruto; if (c.obrig !== false && c.t !== 'chk' && !bruto && c.t !== 'sel') erros[c.n] = 'Preencha este campo.'; }
 }
 return {v, erros:comErro ? erros : {}};
}
function abrirForm(def) {
 formGen = def;
 el('fgTitulo').textContent = def.titulo; el('fgAviso').hidden = !def.aviso; el('fgAviso').textContent = def.aviso ?? ''; el('fgErro').textContent = ''; el('fgPrevia').textContent = ''; el('fgOk').textContent = def.ok ?? 'Salvar';
 el('fgCampos').innerHTML = def.campos.map(c => {
  const v = c.padrao ?? '', lista = c.t === 'produto' ? `<datalist id="fgL-${c.n}">${c.lista.map(p => `<option value="${esc(rotuloProduto(p))}"></option>`).join('')}</datalist>` : '';
  const corpo = c.t === 'sel' ? `<select name="${c.n}">${c.op.map(o => { const [k, r] = Array.isArray(o) ? o : [o, o]; return `<option value="${esc(k)}" ${k === v ? 'selected' : ''}>${esc(r)}</option>`; }).join('')}</select>`
   : c.t === 'data' ? `<input type="date" name="${c.n}" value="${esc(v)}">` : c.t === 'area' ? `<textarea name="${c.n}" rows="3" maxlength="300">${esc(v)}</textarea>`
   : c.t === 'chk' ? `<input type="checkbox" name="${c.n}" ${v ? 'checked' : ''}>` : `<input name="${c.n}" ${c.t === 'produto' ? `list="fgL-${c.n}"` : ''} inputmode="${c.t === 'num' || c.t === 'din' ? 'decimal' : 'text'}" maxlength="${c.max ?? 120}" autocomplete="off" value="${esc(v)}">`;
  return `<label class="${c.larga || c.t === 'produto' ? 'larga' : ''}">${esc(c.r)}${corpo}${lista}<small class="erro" data-e="${c.n}"></small></label>`;
 }).join('');
 const f = el('formGen').elements, previa = () => { if (def.previa) { try { el('fgPrevia').textContent = def.previa(lerForm(def, f, false).v) ?? ''; } catch { el('fgPrevia').textContent = ''; } } };
 el('formGen').oninput = previa; el('formGen').onchange = previa; previa();
 abrirDialogo(el('dlgForm')); el('fgCampos').querySelector('input,select')?.focus();
 return el('dlgForm');
}
el('fgCancelar').onclick = () => el('dlgForm').close();
enterAvanca(el('dlgForm'));
el('formGen').onsubmit = e => {
 e.preventDefault();
 seguro('formulario', async () => {
  const def = formGen, f = el('formGen').elements, {v, erros} = lerForm(def, f);
  document.querySelectorAll('#fgCampos [data-e]').forEach(s => s.textContent = erros[s.dataset.e] ?? '');
  const primeiro = Object.keys(erros)[0];
  if (primeiro) { f[primeiro].focus(); el('fgErro').textContent = 'Corrija os campos destacados.'; return; }
  let msg;
  try { msg = await def.salvar(v); } catch (err) { if (ehOperacional(err)) el('fgErro').textContent = textoOperacao(err); else { el('fgErro').textContent = 'Erro do sistema: ' + err.message + ' (copie em Ctrl+Shift+E e envie ao suporte)'; tratarErro('formulario', err); } return; }
  el('dlgForm').close(); aviso(msg || 'Salvo.'); def.depois?.(v);
 });
};

// ---------- tela de lista com ações ----------
function telaTab(def) {
 let escolhido = '', texto = '';
 tela.innerHTML = cabecalho(ic[def.icone] ?? ic.cubo, def.trilha) + (def.aviso ? `<p class="muted">${esc(def.aviso)}</p>` : '') +
  `<div class="barra-ferramentas">${(def.botoes ?? []).map(b => `<button class="btn-barra ${b.primario ? 'primario' : ''}" id="tb-${b.id}" type="button" ${b.selecao ? 'disabled' : ''}>${bi[b.icone] ?? ''}<span>${esc(b.rotulo)}</span></button>`).join('')}
  <label class="busca-local"><span class="so-leitor">Pesquisar</span><input id="tbBusca" type="search" placeholder="Pesquisar" autocomplete="off"></label></div><div id="tbResumo" class="muted"></div>
  <div class="tabela-area"><table><thead><tr>${def.cabec.map(c => `<th>${esc(c)}</th>`).join('')}</tr></thead><tbody id="tbLinhas"></tbody></table><p class="vazio" id="tbVazio" hidden></p></div>`;
 const desenhar = () => {
  const todas = def.linhas(), l = todas.filter(r => norm(r.cells.join(' ').replace(/<[^>]*>/g, '')).includes(norm(texto.trim())));
  el('tbLinhas').innerHTML = l.map(r => `<tr data-id="${esc(r.id ?? '')}" class="${r.id && r.id === escolhido ? 'escolhida' : ''} ${r.alerta ? 'abaixo' : ''}">${r.cells.map(c => `<td>${c}</td>`).join('')}</tr>`).join('');
  el('tbVazio').hidden = l.length > 0; el('tbVazio').textContent = todas.length ? 'Nada encontrado.' : (def.vazio ?? 'Nada por aqui ainda.');
  el('tbResumo').textContent = def.resumo?.(l) ?? '';
  for (const b of def.botoes ?? []) if (b.selecao) el('tb-' + b.id).disabled = !todas.some(r => r.id === escolhido);
 };
 for (const b of def.botoes ?? []) el('tb-' + b.id).onclick = () => seguro('producao', () => b.fn(escolhido, desenhar));
 el('tbBusca').oninput = e => { texto = e.target.value; desenhar(); };
 el('tbLinhas').onclick = e => { const tr = e.target.closest('tr'); if (tr?.dataset.id) { escolhido = tr.dataset.id; desenhar(); } };
 definirBusca('Procurando algo?', () => {});
 desenhar();
}
function telaInline(icone, trilha, gerar, extra = '') {
 const desenhar = () => {
  const r = gerar();
  tela.innerHTML = cabecalho(ic[icone] ?? ic.listagem, trilha) + extra + `<div class="barra-ferramentas"><label class="busca-local">De<input type="date" id="inDe" value="${periodoRel.de}"></label><label class="busca-local">Até<input type="date" id="inAte" value="${periodoRel.ate}"></label>
   <button class="btn-barra primario" id="inAbrir" type="button">${bi.imprimir}<span>Imprimir / PDF / Excel / enviar</span></button></div><div class="relatorio-inline"><style>${cssRelatorio}</style>${relatorioHtml(r)}</div>`;
  const aplicar = () => { if (el('inDe').value && el('inAte').value && el('inDe').value <= el('inAte').value) { periodoRel.de = el('inDe').value; periodoRel.ate = el('inAte').value; desenhar(); } };
  el('inDe').onchange = el('inAte').onchange = aplicar; el('inAbrir').onclick = () => abrirRelatorio(gerar());
  definirBusca('Procurando algo?', () => {});
 };
 desenhar();
}
const opsOperador = () => [nomeUsuario(), ...tabela('operadoresProducao').todos().filter(o => o.ativo !== false).map(o => o.nome)].filter((x, i, a) => x && a.indexOf(x) === i);
const trilhaProd = nome => [['Produção', '#producao'], [nome]];
const insumosLista = () => listaProdutosOpcoes(p => ['insumo', 'componente'].includes(p.tipo));

// ---------- estoque da cozinha ----------
const alertaMin = p => p.minimo > 0 && p.estoque < p.minimo;
function telaEstoqueCozinha() {
 telaTab({icone:'estoque', trilha:trilhaProd('Estoque da cozinha'), aviso:'Insumos e preparados (produtos dos tipos Insumo e Componente). Linhas em destaque estão abaixo do estoque mínimo.',
  cabec:['Código', 'Descrição', 'Un.', 'Estoque', 'Mínimo', 'Custo médio', 'Valor em estoque'], vazio:'Nenhum insumo cadastrado. Use “Novo insumo” ou importe uma NF-e de compra.',
  linhas:() => todosProdutos().filter(p => p.ativo && ['insumo', 'componente'].includes(p.tipo)).sort((a, b) => a.descricao.localeCompare(b.descricao, 'pt-BR')).map(p => ({id:p.id, alerta:alertaMin(p), cells:[esc(p.codigo), esc(p.descricao), esc(siglaUn(p)), fmtNum(p.estoque, 3), p.minimo ? fmtNum(p.minimo, 3) : '', brl(p.custo), brl(Math.round(p.estoque * p.custo))]})),
  resumo:l => `${l.length} item(ns) · valor total em estoque ${brl(somar(todosProdutos().filter(p => p.ativo && ['insumo', 'componente'].includes(p.tipo)), p => Math.round(p.estoque * p.custo)))}`,
  botoes:[{id:'novo', rotulo:'Novo insumo', icone:'novo', primario:true, fn:(id, rec) => abrirProduto(null, {novo:true, tipo:'insumo', aoMudar:rec})}, {id:'ajuste', rotulo:'Ajustar estoque', icone:'estoque', selecao:true, fn:(id, rec) => { abrirAjusteGeral(porIdProduto(id), rec); el('dlgAjuste').addEventListener('close', rec, {once:true}); }},
   {id:'abrir', rotulo:'Abrir cadastro', icone:'alterar', selecao:true, fn:(id, rec) => abrirProduto(id, {aoMudar:rec})}]});
}

// ---------- entrada de insumos ----------
function abrirEntradaInsumo(depois) {
 const lista = listaProdutosOpcoes();
 abrirForm({titulo:'Entrada de insumos (compra)', aviso:'Para nota fiscal com vários itens, use “Importar XML de NF-e”.', ok:'Lançar entrada',
  campos:[{n:'fornecedor', r:'Fornecedor', t:'texto', max:80}, {n:'produto', r:'Produto (código ou nome)', t:'produto', lista}, {n:'qtd', r:'Quantidade comprada', t:'num', positivo:true}, {n:'total', r:'Valor total pago (R$)', t:'din'},
   {n:'data', r:'Data da compra', t:'data', padrao:hoje()}, {n:'conta', r:'Lançar em contas a pagar?', t:'sel', op:[['nao', 'Não, já foi pago'], ['sim', 'Sim, a pagar']], padrao:'nao'}, {n:'venc', r:'Vencimento (se a pagar)', t:'data', obrig:false, padrao:somaDias(hoje(), 30)}],
  previa:v => v.produto && v.qtd > 0 && v.total >= 0 ? `Custo desta compra: ${brl(Math.round(v.total / v.qtd))} por ${siglaUn(v.produto)} · custo médio passa de ${brl(v.produto.custo)} para ${brl(custoMedio(v.produto.estoque, v.produto.custo, v.qtd, Math.round(v.total / v.qtd)))}` : '',
  salvar(v) {
   if (!unidadeFracionavel(v.produto.unidadeId) && !Number.isInteger(v.qtd)) throw new Error('Esta unidade não aceita quantidade fracionada.');
   if (v.conta === 'sim' && !v.venc) throw new Error('Informe o vencimento.');
   const custoUn = Math.round(v.total / v.qtd);
   movimentar(v.produto, 'entrada', v.qtd, 'Compra · ' + v.fornecedor, {custo:custoMedio(v.produto.estoque, v.produto.custo, v.qtd, custoUn)});
   tabela('compras').salvar({data:v.data + 'T12:00:00', fornecedor:v.fornecedor, produtoId:v.produto.id, descricao:v.produto.descricao, qtd:v.qtd, custo:custoUn});
   if (v.conta === 'sim' && v.total > 0) tabela('contasPagar').salvar({fornecedor:v.fornecedor, titulo:'Compra de ' + v.produto.descricao, tipo:'', emissao:v.data, vencimento:v.venc, valor:v.total});
   return 'Entrada lançada.';
  }, depois});
}
function telaEntradaInsumos() {
 telaTab({icone:'cubo', trilha:trilhaProd('Entrada de insumos'), aviso:'Compras de insumos atualizam o estoque e o custo médio. Para vários itens de uma nota, use “Importar XML de NF-e”.', cabec:['Data', 'Fornecedor', 'Produto', 'Quantidade', 'Custo unitário', 'Total'], vazio:'Nenhuma compra lançada ainda.',
  linhas:() => tabela('compras').todos().sort((a, b) => String(b.data).localeCompare(String(a.data))).slice(0, 500).map(c => ({cells:[dataBr(c.data), esc(c.fornecedor), esc(c.descricao), fmtNum(c.qtd, 3), brl(c.custo), brl(Math.round(c.qtd * c.custo))]})),
  botoes:[{id:'nova', rotulo:'Nova entrada', icone:'novo', primario:true, fn:(id, rec) => abrirEntradaInsumo(rec)}, {id:'xml', rotulo:'Importar XML de NF-e', icone:'exportar', fn:(id, rec) => abrirEntradaXml().addEventListener('close', rec, {once:true})}]});
}

// ---------- preparar e porcionar ----------
function processarLote({bruto, preparado, entrada, saida, porcao = 0, operador = ''}) {
 if (bruto.id === preparado.id) throw new Error('Escolha dois produtos diferentes: o bruto e o preparado.');
 if (!(entrada > 0) || !(saida > 0)) throw new Error('Informe o peso de entrada e o de saída.');
 if (entrada > bruto.estoque) throw new Error(`Saldo insuficiente de ${bruto.descricao}: há ${fmtNum(bruto.estoque, 3)} ${siglaUn(bruto)}.`);
 const custoTotal = Math.round(entrada * bruto.custo), porUn = custoTotal / saida, un = siglaUn(preparado);
 let pacotes = 0, sobra = saida;
 if (porcao > 0) { pacotes = Math.floor(Math.round(saida * 1000) / Math.round(porcao * 1000)); sobra = Math.round((saida - pacotes * porcao) * 1000) / 1000; }
 movimentar(bruto, 'producao', -entrada, 'Preparo de ' + preparado.descricao);
 if (sobra > 0) movimentar(preparado, 'producao', sobra, 'Preparo a partir de ' + bruto.descricao, {custo:custoMedio(preparado.estoque, preparado.custo, sobra, Math.round(porUn))});
 if (pacotes > 0) {
  let pac = todosProdutos().find(p => p.pacoteDe === preparado.id && p.porcao === porcao);
  if (!pac) pac = normalizarProduto(tabProdutos.salvar({...produtoPadrao(), codigo:proximoCodigo(), tipo:'insumo', descricao:`${preparado.descricao} · pacote de ${fmtNum(porcao, 3)} ${un}`.slice(0, 120), unidadeId:'u-un', pacoteDe:preparado.id, porcao, custo:0, estoque:0}));
  movimentar(pac, 'producao', pacotes, 'Porcionamento de ' + preparado.descricao, {custo:custoMedio(pac.estoque, pac.custo, pacotes, Math.round(porUn * porcao))});
 }
 return tabela('lotes').salvar({data:new Date().toISOString(), operador, brutoId:bruto.id, bruto:bruto.descricao, preparadoId:preparado.id, preparado:preparado.descricao, unidade:un, entrada, saida, custo:custoTotal, custoUn:Math.round(porUn), rendimento:saida * 100 / entrada, porcao, pacotes, sobra});
}
function abrirPreparo(depois) {
 const todos = listaProdutosOpcoes(), brutos = todos.filter(p => p.estoque > 0);
 abrirForm({titulo:'Preparar e porcionar', aviso:'Informe o peso que entrou e o que saiu do preparo. A 2kStore calcula o rendimento, dá baixa no bruto, soma ao preparado e, se quiser, separa em pacotes.', ok:'Registrar lote',
  campos:[{n:'bruto', r:'Produto bruto (sai do estoque)', t:'produto', lista:brutos}, {n:'preparado', r:'Produto preparado (entra no estoque)', t:'produto', lista:todos}, {n:'entrada', r:'Peso de entrada', t:'num', positivo:true}, {n:'saida', r:'Peso de saída (aproveitado)', t:'num', positivo:true},
   {n:'porcao', r:'Tamanho do pacote (opcional)', t:'num', obrig:false}, {n:'operador', r:'Operador', t:'sel', op:opsOperador(), padrao:nomeUsuario()}],
  previa:v => v.entrada > 0 && v.saida > 0 ? `Rendimento ${fmtNum(v.saida * 100 / v.entrada, 1)}% · perda ${fmtNum(v.entrada - v.saida, 3)}${v.bruto ? ` · custo ${brl(Math.round(v.entrada * v.bruto.custo / v.saida))} por unidade preparada` : ''}${v.porcao > 0 ? ` · ${Math.floor(Math.round(v.saida * 1000) / Math.round(v.porcao * 1000))} pacote(s) e sobra de ${fmtNum(v.saida - Math.floor(Math.round(v.saida * 1000) / Math.round(v.porcao * 1000)) * v.porcao, 3)}` : ''}` : '',
  salvar(v) { const l = processarLote(v); return `Lote registrado: rendimento de ${fmtNum(l.rendimento, 1)}%.`; }, depois});
}
const classeRend = r => r >= 70 ? '' : 'erro';
function telaPreparar() {
 telaTab({icone:'fracionar', trilha:trilhaProd('Preparar e porcionar'), aviso:'Cada lote baixa o bruto e soma o preparado com o custo calculado. Rendimento abaixo de 70% aparece em vermelho.', cabec:['Data', 'Operador', 'Bruto', 'Preparado', 'Entrada', 'Saída', 'Rendimento', 'Custo por unidade', 'Pacotes'], vazio:'Nenhum lote registrado.',
  linhas:() => tabela('lotes').todos().sort((a, b) => b.data.localeCompare(a.data)).slice(0, 500).map(l => ({cells:[dataHoraBr(l.data), esc(l.operador), esc(l.bruto), esc(l.preparado), fmtNum(l.entrada, 3), fmtNum(l.saida, 3), `<b class="${classeRend(l.rendimento)}">${fmtNum(l.rendimento, 1)}%</b>`, brl(l.custoUn), l.pacotes ? `${l.pacotes} de ${fmtNum(l.porcao, 3)}` : '']})),
  botoes:[{id:'novo', rotulo:'Novo lote', icone:'novo', primario:true, fn:(id, rec) => abrirPreparo(rec)}]});
}

// ---------- fichas técnicas e produção por receita ----------
const custoReceita = p => Math.round(somar(p.componentes, c => (porIdProduto(c.produtoId)?.custo ?? 0) * c.qtd));
function abrirProduzirReceita(depois, preselecionado) {
 const pratos = listaProdutosOpcoes(p => p.componentes.length > 0);
 abrirForm({titulo:'Produção por receita', aviso:'Dá baixa nos ingredientes da ficha técnica e soma o prato pronto ao estoque, com o custo da receita.', ok:'Produzir',
  campos:[{n:'prato', r:'Prato ou preparado (com ficha técnica)', t:'produto', lista:pratos, padrao:preselecionado ? rotuloProduto(preselecionado) : ''}, {n:'qtd', r:'Quantidade a produzir', t:'num', positivo:true, padrao:'1'}, {n:'operador', r:'Operador', t:'sel', op:opsOperador(), padrao:nomeUsuario()}],
  previa:v => v.prato && v.qtd > 0 ? `Custo da receita: ${brl(custoReceita(v.prato))} por unidade · ${brl(Math.round(custoReceita(v.prato) * v.qtd))} no total. Ingredientes: ${v.prato.componentes.map(c => `${porIdProduto(c.produtoId)?.descricao ?? '?'} ${fmtNum(c.qtd * v.qtd, 3)}`).join(', ')}` : '',
  salvar(v) {
   const faltas = v.prato.componentes.map(c => ({p:porIdProduto(c.produtoId), q:Math.round(c.qtd * v.qtd * 1000) / 1000})).filter(x => !x.p || x.p.estoque < x.q);
   if (faltas.length) throw new Error('Falta estoque de: ' + faltas.map(x => x.p ? `${x.p.descricao} (há ${fmtNum(x.p.estoque, 3)}, precisa de ${fmtNum(x.q, 3)})` : 'ingrediente removido').join('; '));
   const custoUn = custoReceita(v.prato);
   for (const c of v.prato.componentes) movimentar(c.produtoId, 'producao', -Math.round(c.qtd * v.qtd * 1000) / 1000, 'Produção de ' + v.prato.descricao);
   const atual = porIdProduto(v.prato.id);
   movimentar(atual, 'producao', v.qtd, 'Produção por receita', {custo:custoMedio(atual.estoque, atual.custo, v.qtd, custoUn)});
   tabela('producoes').salvar({data:new Date().toISOString(), produtoId:v.prato.id, nome:v.prato.descricao, qtd:v.qtd, custo:Math.round(custoUn * v.qtd), operador:v.operador});
   return `${fmtNum(v.qtd, 3)} de ${v.prato.descricao} produzido(s).`;
  }, depois});
}
function abrirSimulacao() {
 abrirForm({titulo:'Simulação: e se o insumo subir?', aviso:'Mostra o efeito no custo e na margem dos pratos que usam o insumo. Nada é alterado.', ok:'Simular',
  campos:[{n:'insumo', r:'Insumo', t:'produto', lista:insumosLista()}, {n:'pct', r:'Variação do preço (%)', t:'num', min:-100, padrao:'10'}],
  salvar(v) {
   const pratos = todosProdutos().filter(p => p.componentes.some(c => c.produtoId === v.insumo.id));
   if (!pratos.length) throw new Error('Nenhum prato usa este insumo.');
   abrirRelatorio({titulo:`Simulação: ${v.insumo.descricao} ${v.pct >= 0 ? '+' : ''}${fmtNum(v.pct, 1)}%`, arquivo:'simulacao-de-custo', subtitulo:'Estimativa pelo custo médio atual', colunas:[C('Prato'), C('Custo atual', 'moeda'), C('Custo novo', 'moeda'), C('Venda', 'moeda'), C('Margem atual', 'pct'), C('Margem nova', 'pct')],
    linhas:pratos.map(p => { const atual = custoReceita(p), novo = Math.round(atual + somar(p.componentes.filter(c => c.produtoId === v.insumo.id), c => c.qtd * v.insumo.custo * v.pct / 100)); return [p.descricao, atual, novo, p.precoVarejo, p.precoVarejo ? (p.precoVarejo - atual) * 100 / p.precoVarejo : 0, p.precoVarejo ? (p.precoVarejo - novo) * 100 / p.precoVarejo : 0]; }), resumo:[]});
   return 'Simulação pronta.';
  }});
}
function telaFichas() {
 telaTab({icone:'componentes', trilha:trilhaProd('Fichas técnicas'), aviso:'A ficha técnica é a aba Componentes do cadastro do produto. Aqui você vê o custo e a margem de cada prato, produz por receita e simula aumento de insumo.', cabec:['Código', 'Prato', 'Ingredientes', 'Custo da receita', 'Preço de venda', 'Margem', 'Estoque'], vazio:'Nenhum produto com ficha técnica. Abra um produto e preencha a aba Componentes.',
  linhas:() => todosProdutos().filter(p => p.ativo && p.componentes.length).sort((a, b) => a.descricao.localeCompare(b.descricao, 'pt-BR')).map(p => { const c = custoReceita(p), m = p.precoVarejo ? (p.precoVarejo - c) * 100 / p.precoVarejo : 0; return {id:p.id, alerta:p.precoVarejo > 0 && m < 30, cells:[esc(p.codigo), esc(p.descricao), String(p.componentes.length), brl(c), brl(p.precoVarejo), `${fmtNum(m, 1)}%`, fmtNum(p.estoque, 3)]}; }),
  resumo:() => 'Destaque: margem abaixo de 30%.',
  botoes:[{id:'novo', rotulo:'Nova ficha', icone:'novo', primario:true, fn:(id, rec) => abrirProduto(null, {novo:true, tipo:'venda', aoMudar:rec})}, {id:'abrir', rotulo:'Abrir ficha', icone:'alterar', selecao:true, fn:(id, rec) => abrirProduto(id, {aoMudar:rec})},
   {id:'produzir', rotulo:'Produzir', icone:'salvar', selecao:true, fn:(id, rec) => abrirProduzirReceita(rec, porIdProduto(id))}, {id:'sim', rotulo:'Simular aumento', icone:'duplicar', fn:() => abrirSimulacao()}]});
}

// ---------- saída de produtos prontos ----------
function abrirSaidaProntos(depois) {
 const lista = listaProdutosOpcoes(p => p.estoque > 0);
 abrirForm({titulo:'Saída de produtos prontos', ok:'Registrar saída', campos:[{n:'produto', r:'Produto', t:'produto', lista}, {n:'qtd', r:'Quantidade', t:'num', positivo:true}, {n:'motivo', r:'Motivo', t:'sel', op:['Loja', 'Delivery', 'Perda ou descarte', 'Consumo interno', 'Outro']}, {n:'obs', r:'Observação', t:'texto', obrig:false}],
  previa:v => v.produto ? `Estoque atual: ${fmtNum(v.produto.estoque, 3)} ${siglaUn(v.produto)}` : '',
  salvar(v) {
   if (!unidadeFracionavel(v.produto.unidadeId) && !Number.isInteger(v.qtd)) throw new Error('Esta unidade não aceita quantidade fracionada.');
   movimentar(v.produto, v.motivo.startsWith('Perda') ? 'perda' : 'saida', -v.qtd, v.motivo + (v.obs ? ' · ' + v.obs : ''));
   return 'Saída registrada.';
  }, depois});
}
function telaSaidaProntos() {
 telaTab({icone:'vendas', trilha:trilhaProd('Saída de produtos prontos'), aviso:'Baixa de produtos prontos para loja, delivery, perda ou consumo. O motivo fica no histórico (Estoque › Movimentação).', cabec:['Data', 'Produto', 'Quantidade', 'Tipo', 'Motivo', 'Usuário'], vazio:'Nenhuma saída registrada.',
  linhas:() => tabela('movEstoque').todos().filter(m => ['saida', 'perda'].includes(m.tipo)).sort((a, b) => b.data.localeCompare(a.data)).slice(0, 500).map(m => ({cells:[dataHoraBr(m.data), esc(m.descricao), fmtNum(Math.abs(m.qtd), 3), m.tipo === 'perda' ? 'Perda' : 'Saída', esc(m.motivo), esc(m.usuario)]})),
  botoes:[{id:'nova', rotulo:'Nova saída', icone:'novo', primario:true, fn:(id, rec) => abrirSaidaProntos(rec)}]});
}

// ---------- relatórios de produção ----------
relatoriosCatalogo.push(
 {id:'lotes-producao', grupo:'Produção', nome:'Comparativo de lotes', desc:'Rendimento, perda e custo por unidade de cada lote.', icone:'fracionar', gerar() {
  const l = tabela('lotes').todos().filter(x => noPeriodo(x.data)).sort((a, b) => a.data.localeCompare(b.data)), ent = somar(l, x => x.entrada), sai = somar(l, x => x.saida);
  return {titulo:'Comparativo de lotes', arquivo:'comparativo-de-lotes', subtitulo:periodoTxt() + (l.length ? '' : SEM), colunas:[C('Data'), C('Operador'), C('Bruto'), C('Preparado'), C('Entrada', 'num'), C('Saída', 'num'), C('Perda', 'num'), C('Rendimento', 'pct'), C('Custo por unidade', 'moeda'), C('Pacotes', 'int')],
   linhas:l.map(x => [dataHoraBr(x.data), x.operador, x.bruto, x.preparado, x.entrada, x.saida, x.entrada - x.saida, x.rendimento, x.custoUn, x.pacotes ?? 0]),
   resumo:[['Lotes', String(l.length)], ['Entrada', fmtNum(ent, 3)], ['Saída', fmtNum(sai, 3)], ['Rendimento médio', fmtNum(ent ? sai * 100 / ent : 0, 1) + '%'], ['Custo dos lotes', brl(somar(l, x => x.custo))]]};
 }},
 {id:'producoes-finalizadas', grupo:'Produção', nome:'Produções finalizadas', desc:'Preparos e produções por receita concluídos.', icone:'notas', gerar() {
  const a = tabela('lotes').todos().filter(x => noPeriodo(x.data)).map(x => [x.data, 'Preparo', x.preparado, x.saida, x.custo, x.operador]), b = tabela('producoes').todos().filter(x => noPeriodo(x.data)).map(x => [x.data, 'Receita', x.nome, x.qtd, x.custo, x.operador]);
  const l = [...a, ...b].sort((x, y) => y[0].localeCompare(x[0]));
  return {titulo:'Produções finalizadas', arquivo:'producoes-finalizadas', subtitulo:periodoTxt() + (l.length ? '' : SEM), colunas:[C('Data'), C('Tipo'), C('Produto'), C('Quantidade', 'num'), C('Custo', 'moeda'), C('Operador')], linhas:l.map(x => [dataHoraBr(x[0]), ...x.slice(1)]), resumo:[['Custo total', brl(somar(l, x => x[4]))]]};
 }},
 {id:'alertas-preparo', grupo:'Produção', nome:'Alertas de preparo', desc:'O que repor, preparar ou usar antes de vencer.', icone:'config', gerar() {
  const hj = hoje(), mais2 = somaDias(hj, 2);
  const falta = todosProdutos().filter(p => p.ativo && alertaMin(p)).map(p => ['Abaixo do mínimo', p.descricao, fmtNum(p.estoque, 3), `Preparar ou comprar ${fmtNum(p.minimo - p.estoque, 3)} ${siglaUn(p)}`]);
  const cob = alertasProdAtivos().filter(a => a.motivo === 'cobertura').map(a => ['Cobertura baixa', a.produto.descricao, fmtNum(a.produto.estoque, 3), a.acao]);
  const vence = tabela('etiquetasProducao').todos().filter(e => e.validade <= mais2).sort((a, b) => a.validade.localeCompare(b.validade)).map(e => [e.validade < hj ? 'Vencido' : 'Vence em breve', e.nome, e.lote, `Validade ${dataBr(e.validade)} · usar primeiro`]);
  return {titulo:'Alertas de preparo', arquivo:'alertas-de-preparo', subtitulo:'Posição em ' + dataBr(hj), colunas:[C('Alerta'), C('Item'), C('Estoque ou lote'), C('Ação')], linhas:[...vence, ...falta, ...cob], resumo:[['Alertas', String(vence.length + falta.length)]]};
 }},
 {id:'venda-por-peso', grupo:'Produção', nome:'Venda por peso (açaí)', desc:'Envio à frente de loja, vendido estimado e perdas.', icone:'balanca', gerar() {
  const l = tabela('pesagens').todos().filter(x => noPeriodo(x.data)).sort((a, b) => a.data.localeCompare(b.data));
  const env = somar(l.filter(x => x.tipo === 'envio'), x => x.kg), ven = somar(l.filter(x => x.tipo === 'fecho'), x => x.vendido), per = somar(l.filter(x => x.tipo === 'fecho'), x => x.perda), val = somar(l.filter(x => x.tipo === 'fecho'), x => x.valor || 0);
  return {titulo:'Venda por peso', arquivo:'venda-por-peso', subtitulo:periodoTxt() + (l.length ? '' : SEM), colunas:[C('Data'), C('Produto'), C('Evento'), C('Peso (kg)', 'num'), C('Peso final', 'num'), C('Perdas', 'num'), C('Vendido estimado', 'num'), C('Valor estimado', 'moeda'), C('Operador')],
   linhas:l.map(x => [dataHoraBr(x.data), x.produto, x.tipo === 'envio' ? 'Envio à frente' : 'Fechamento', x.kg ?? 0, x.final ?? 0, x.perda ?? 0, x.vendido ?? 0, x.valor ?? 0, x.operador]),
   resumo:[['Enviado à frente', fmtNum(env, 3) + ' kg'], ['Vendido estimado', fmtNum(ven, 3) + ' kg'], ['Perdas', fmtNum(per, 3) + ' kg (' + fmtNum(ven + per ? per * 100 / (ven + per) : 0, 1) + '%)'], ['Valor estimado', brl(val)]]};
 }}
);

// ---------- etiquetas de produção ----------
function abrirEtiquetaProducao(depois) {
 const lista = listaProdutosOpcoes();
 abrirForm({titulo:'Etiquetas de produção', aviso:'Imprime etiquetas com produto, lote, fabricação, validade e responsável.', ok:'Imprimir etiquetas',
  campos:[{n:'produto', r:'Produto', t:'produto', lista}, {n:'qtd', r:'Quantidade de etiquetas', t:'num', positivo:true, padrao:'6'}, {n:'fab', r:'Fabricação', t:'data', padrao:hoje()}, {n:'dias', r:'Validade (dias após a fabricação)', t:'num', positivo:true, padrao:'3'}, {n:'resp', r:'Responsável', t:'sel', op:opsOperador(), padrao:nomeUsuario()}],
  previa:v => v.produto && v.fab ? `Validade: ${dataBr(somaDias(v.fab, Math.round(v.dias || 0)))}${v.produto.validadeDias ? ` · cadastro do produto: ${v.produto.validadeDias} dia(s)` : ''}` : '',
  salvar(v) {
   if (!v.fab) throw new Error('Informe a data de fabricação.');
   const n = Math.round(v.qtd); if (n < 1 || n > 200) throw new Error('Imprima de 1 a 200 etiquetas por vez.');
   const val = somaDias(v.fab, Math.round(v.dias)), lote = 'L' + v.fab.replace(/-/g, '').slice(2) + '-' + String(tabela('etiquetasProducao').todos().filter(e => e.fabricacao === v.fab).length + 1);
   tabela('etiquetasProducao').salvar({data:new Date().toISOString(), produtoId:v.produto.id, nome:v.produto.descricao, fabricacao:v.fab, validade:val, qtd:n, responsavel:v.resp, lote});
   const um = `<div class="et"><b>${esc(v.produto.descricao)}</b><span>Lote ${esc(lote)}</span><span>Fab.: ${dataBr(v.fab)}</span><span><b>Val.: ${dataBr(val)}</b></span><small>${esc(v.resp)}</small></div>`;
   imprimirHtml(`<div class="folha">${um.repeat(n)}</div>`, 'Etiquetas de produção', '.folha{display:grid;grid-template-columns:repeat(2,60mm);gap:2mm}.et{border:1px solid #000;padding:2mm;height:36mm;display:flex;flex-direction:column;gap:1mm;font:11px Arial;break-inside:avoid}.et b{font-size:12px}');
   return `${n} etiqueta(s) enviada(s) para impressão. Lote ${lote}.`;
  }, depois});
}
function telaEtiquetasProducao() {
 telaTab({icone:'etiquetas', trilha:trilhaProd('Etiquetas de produção'), aviso:'Cada impressão cria um lote com validade. Os alertas de preparo avisam o que está perto de vencer.', cabec:['Data', 'Produto', 'Lote', 'Fabricação', 'Validade', 'Etiquetas', 'Responsável'], vazio:'Nenhuma etiqueta impressa.',
  linhas:() => tabela('etiquetasProducao').todos().sort((a, b) => b.data.localeCompare(a.data)).slice(0, 500).map(e => ({alerta:e.validade < hoje(), cells:[dataHoraBr(e.data), esc(e.nome), esc(e.lote), dataBr(e.fabricacao), dataBr(e.validade), String(e.qtd), esc(e.responsavel)]})),
  botoes:[{id:'nova', rotulo:'Imprimir etiquetas', icone:'imprimir', primario:true, fn:(id, rec) => abrirEtiquetaProducao(rec)}]});
}

// ---------- venda por peso (açaí) ----------
const pesavel = p => p.flags.balanca || /^(KG|G)$/.test(siglaUn(p));
function frentePeso(produtoId) { let f = 0; for (const e of tabela('pesagens').todos().filter(x => x.produtoId === produtoId).sort((a, b) => a.data.localeCompare(b.data))) f = e.tipo === 'envio' ? f + e.kg : e.final; return Math.round(f * 1000) / 1000; }
function contaFecho(frente, final, perda) {
 if (![frente, final, perda].every(Number.isFinite) || Math.min(frente, final, perda) < 0 || final + perda > frente + 1e-6) throw new Error('O peso final mais as perdas é maior que o saldo da frente de loja. Confira os pesos.');
 return Math.round((frente - final - perda) * 1000) / 1000;
}
const PERDA_ALERTA = 5;
function telaPeso() {
 const produtos = listaProdutosOpcoes(pesavel);
 telaTab({icone:'financeiro', trilha:trilhaProd('Venda por peso (açaí)'), aviso:`Produtos pesáveis (marcados com Balança ou vendidos em kg). Envie à frente de loja e, no fechamento, informe o peso final e as perdas: o vendido é estimado pela diferença e conferido com os kg lançados nas vendas do PDV no período (colunas PDV e Diferença). Perda acima de ${PERDA_ALERTA}% é destacada.`,
  cabec:['Código', 'Produto', 'Estoque (atrás)', 'Frente de loja', 'Último fechamento', 'Vendido (período)', 'Perdas (período)', 'PDV (período)', 'Diferença'], vazio:'Nenhum produto pesável. Marque “Balança” no cadastro do produto ou use unidade KG.',
  linhas:() => produtos.map(p => { const ev = tabela('pesagens').todos().filter(x => x.produtoId === p.id), per = ev.filter(x => x.tipo === 'fecho' && noPeriodo(x.data)), v = somar(per, x => x.vendido), pe = somar(per, x => x.perda), ult = ev.filter(x => x.tipo === 'fecho').sort((a, b) => b.data.localeCompare(a.data))[0]; const pdv = typeof periodoRel !== 'undefined' ? vendidoPdvKg(p.id, periodoRel.de, periodoRel.ate) : 0;
   return {id:p.id, alerta:(v + pe > 0 && pe * 100 / (v + pe) > PERDA_ALERTA) || (v > 0 && pdv > 0 && Math.abs(pdv - v) > 0.1 * Math.max(pdv, v)), cells:[esc(p.codigo), esc(p.descricao), fmtNum(porIdProduto(p.id).estoque, 3), fmtNum(frentePeso(p.id), 3), ult ? dataHoraBr(ult.data) : '', fmtNum(v, 3), fmtNum(pe, 3), fmtNum(pdv, 3), fmtNum(pdv - v, 3)]}; }),
  botoes:[{id:'envio', rotulo:'Enviar à frente', icone:'novo', primario:true, selecao:true, fn:(id, rec) => abrirEnvioPeso(porIdProduto(id), rec)}, {id:'fecho', rotulo:'Fechamento / pesagem final', icone:'salvar', selecao:true, fn:(id, rec) => abrirFechoPeso(porIdProduto(id), rec)},
   {id:'rel', rotulo:'Relatório do período', icone:'imprimir', fn:() => abrirRelatorio(relatoriosCatalogo.find(r => r.id === 'venda-por-peso').gerar())}]});
}
function abrirEnvioPeso(p, depois) {
 abrirForm({titulo:'Enviar à frente de loja · ' + p.descricao, aviso:`Estoque atrás: ${fmtNum(p.estoque, 3)} ${siglaUn(p)} · frente atual: ${fmtNum(frentePeso(p.id), 3)}.`, ok:'Enviar', campos:[{n:'kg', r:'Peso enviado (kg)', t:'num', positivo:true}, {n:'operador', r:'Operador', t:'sel', op:opsOperador(), padrao:nomeUsuario()}],
  salvar(v) { movimentar(p.id, 'transferencia', -v.kg, 'Envio à frente de loja'); tabela('pesagens').salvar({data:new Date().toISOString(), produtoId:p.id, produto:p.descricao, tipo:'envio', kg:v.kg, operador:v.operador}); return 'Envio registrado.'; }, depois});
}
function abrirFechoPeso(p, depois) {
 const frente = frentePeso(p.id);
 abrirForm({titulo:'Fechamento · ' + p.descricao, aviso:`Saldo esperado na frente de loja: ${fmtNum(frente, 3)} kg.`, ok:'Fechar pesagem', campos:[{n:'final', r:'Peso final na frente (kg)', t:'num'}, {n:'perda', r:'Perdas e outras saídas (kg)', t:'num', obrig:false}, {n:'operador', r:'Operador', t:'sel', op:opsOperador(), padrao:nomeUsuario()}],
  previa:v => Number.isFinite(v.final) && Number.isFinite(v.perda) && v.final + v.perda <= frente ? `Vendido estimado: ${fmtNum(frente - v.final - v.perda, 3)} kg · ${brl(Math.round((frente - v.final - v.perda) * p.precoVarejo))} · PDV hoje: ${fmtNum(vendidoPdvKg(p.id, hoje(), hoje()), 3)} kg` : '',
  salvar(v) {
   const vendido = contaFecho(frente, v.final, v.perda), valor = Math.round(vendido * p.precoVarejo);
   tabela('pesagens').salvar({data:new Date().toISOString(), produtoId:p.id, produto:p.descricao, tipo:'fecho', frente, final:v.final, perda:v.perda, vendido, valor, pdvKg:vendidoPdvKg(p.id, hoje(), hoje()), operador:v.operador});
   const pc = vendido + v.perda ? v.perda * 100 / (vendido + v.perda) : 0;
   const pdvH = vendidoPdvKg(p.id, hoje(), hoje());
   return `Fechamento registrado: vendido estimado ${fmtNum(vendido, 3)} kg.${pc > PERDA_ALERTA ? ' Atenção: perda de ' + fmtNum(pc, 1) + '%, acima do normal.' : ''}${pdvH > 0 ? ` PDV hoje: ${fmtNum(pdvH, 3)} kg (diferença ${fmtNum(Math.round((pdvH - vendido) * 1000) / 1000, 3)} kg).` : ''}`;
  }, depois});
}

// ---------- backup e restauração ----------
const hashTexto = t => { let h = 0x811c9dc5; for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } return h.toString(16).padStart(8, '0'); };
function gerarBackup() {
 const itens = {}; for (const k of armazem.chaves()) if (k.startsWith('2kstore.')) itens[k] = armazem.lerTexto(k);
 return {app:'2kstore', versao, geradoEm:new Date().toISOString(), itens, hash:hashTexto(JSON.stringify(itens))};
}
function validarBackup(o) {
 if (!o || o.app !== '2kstore' || typeof o.itens !== 'object' || o.itens === null) throw new Error('Este arquivo não é um backup da 2kStore.');
 if (hashTexto(JSON.stringify(o.itens)) !== o.hash) throw new Error('O backup está danificado ou foi alterado: a conferência falhou. Nada foi restaurado.');
 if (!Object.keys(o.itens).every(k => k.startsWith('2kstore.') && typeof o.itens[k] === 'string')) throw new Error('O backup tem itens inválidos.');
 return o;
}
function restaurarBackup(o) { const manter = new Set(['2kstore.abertura']); for (const k of armazem.chaves().filter(k => k.startsWith('2kstore.') && !manter.has(k))) armazem.remover(k); for (const [k, v] of Object.entries(o.itens)) armazem.gravarTexto(k, v); }
function telaBackup(pai = 'producao') {
 const trilha = pai === 'producao' ? trilhaProd('Backup e restauração') : [['Configurações', '#configuracoes'], ['Backup e restauração']];
 tela.innerHTML = cabecalho(ic.config, trilha) + `<p class="muted">O backup guarda todos os dados deste computador (cadastros, estoque, financeiro, extratos, configurações) em um arquivo com conferência de integridade. As fotos da galeria dos produtos ficam em outro armazenamento e não entram neste arquivo.</p>
  <div class="barra-ferramentas"><button class="btn-barra primario" id="bkGerar" type="button">${bi.exportar}<span>Baixar backup</span></button><button class="btn-barra" id="bkRestaurar" type="button">${bi.salvar}<span>Restaurar de um arquivo</span></button><input type="file" id="bkArquivo" accept=".json,application/json" hidden></div><p class="muted" id="bkInfo"></p>`;
 el('bkInfo').textContent = `Dados atuais: ${armazem.chaves().filter(k => k.startsWith('2kstore.')).length} grupos de dados.`;
 el('bkGerar').onclick = () => seguro('backup', () => { const b = gerarBackup(); baixarArquivo(JSON.stringify(b), `backup-2kstore-${hoje()}.json`, 'application/json'); aviso(`Backup gerado com ${Object.keys(b.itens).length} grupos de dados.`); });
 el('bkRestaurar').onclick = () => el('bkArquivo').click();
 el('bkArquivo').onchange = e => seguro('restaurar', async () => {
  const f = e.target.files[0]; e.target.value = ''; if (!f) return;
  let o; try { o = validarBackup(JSON.parse(await f.text())); } catch (err) { aviso(err instanceof SyntaxError ? 'O arquivo não é um JSON válido.' : err.message, true); return; }
  if (!(await confirmar(`Restaurar o backup de ${dataHoraBr(o.geradoEm)}? Os dados atuais serão substituídos. Baixe um backup antes se quiser guardar a situação de agora.`, {titulo:'Restaurar backup', ok:'Restaurar', perigo:true}))) return;
  restaurarBackup(o); aviso('Backup restaurado. Recarregando…'); setTimeout(() => location.reload(), 900);
 });
 definirBusca('Procurando algo?', () => {});
}

// ---------- passo a passo ----------
function telaPassoAPasso() {
 const passos = [['Cadastre os insumos', 'Produtos do tipo Insumo, com unidade (kg, un) e estoque mínimo.', () => todosProdutos().some(p => p.tipo === 'insumo'), '#producao/estoque-cozinha'], ['Lance as compras', 'Entrada manual ou importação do XML da NF-e: atualiza estoque, custo e contas a pagar.', () => tabela('compras').todos().length > 0, '#producao/entrada-insumos'],
  ['Prepare e porcione', 'Registre o peso de entrada e saída: a 2kStore calcula rendimento e custo por unidade.', () => tabela('lotes').todos().length > 0, '#producao/preparar-porcionar'], ['Monte as fichas técnicas', 'Na aba Componentes do produto, informe os ingredientes de cada prato.', () => todosProdutos().some(p => p.componentes.length), '#producao/fichas-tecnicas'],
  ['Produza por receita', 'Baixa os ingredientes e soma o prato pronto ao estoque.', () => tabela('producoes').todos().length > 0, '#producao/fichas-tecnicas'], ['Etiquete e confira os alertas', 'Etiquetas com lote e validade; alertas mostram o que repor ou vence logo.', () => tabela('etiquetasProducao').todos().length > 0, '#producao/etiquetas-producao'],
  ['Registre o ponto da equipe', 'Batidas, espelho mensal e prévia de pagamento.', () => tabela('pontoBatidas').todos().length > 0, '#producao/equipe-ponto'], ['Faça o backup', 'Baixe uma cópia dos dados com frequência.', () => false, '#producao/backup']];
 tela.innerHTML = cabecalho(ic.listagem, trilhaProd('Passo a passo')) + `<p class="muted">A ordem que funciona melhor. Os itens marcados já têm movimento.</p><ol class="passos">${passos.map(([t, d, ok, h]) => `<li><a href="${h}"><b>${ok() ? '✔ ' : ''}${esc(t)}</b></a><br><small>${esc(d)}</small></li>`).join('')}</ol>`;
 definirBusca('Procurando algo?', () => {});
}

// ---------- operadores ----------
Object.assign(cadastros, {
 operadoresProducao:{slug:'operadores-de-producao', titulo:'Operadores de produção', singular:'operador', icone:'usuario', modulo:'producao', pai:[['Produção', '#producao']],
  campos:[{n:'nome', r:'Nome', t:'texto', obrig:true, unico:true, max:60}, {n:'funcao', r:'Função', t:'sel', op:['Cozinha', 'Estoque', 'Atendimento', 'Gerência'].map(x => [x, x]), padrao:'Cozinha'}, {n:'ativo', r:'Ativo', t:'chk', padrao:true}], colunas:['nome', 'funcao', 'ativo'],
  antesExcluir:o => tabela('lotes').todos().some(l => l.operador === o.nome) ? 'Este operador tem lotes registrados. Inative em vez de excluir.' : ''}
});

// ---------- sincronização com o KFood (dez/2026) ----------
// O que só o KFood avulso tinha e a 2kStore passa a ter: exportação da produção finalizada em XML não
// fiscal (mesmo formato do KFood), alertas de preparo configuráveis por insumo (mínimo + antecedência em
// dias, com aviso ao abrir a Produção), painel de indicadores, estoque de industrializados separado do da
// cozinha, pesagem de cubas e conferência do vendido por peso contra o PDV.

// ----- XML não fiscal da produção finalizada (mesmo esquema do KFood) -----
const prodXmlTxt = s => esc(String(s ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, ''));
function prodDocDe(pr) {
 const prato = porIdProduto(pr.produtoId);
 const inputs = (prato?.componentes ?? []).map(c => { const cp = porIdProduto(c.produtoId); return {code:cp?.codigo || '', name:cp?.descricao || '', unit:cp ? siglaUn(cp) : '', qty:c.qtd * pr.qtd, price:(cp?.custo ?? 0) / 100}; });
 const outputs = [{code:prato?.codigo || '', name:pr.nome, unit:prato ? siglaUn(prato) : '', qty:pr.qtd, price:pr.qtd ? (pr.custo / pr.qtd) / 100 : 0}];
 return {id:'PRD-' + String(pr.id).slice(-6).toUpperCase(), date:pr.data, title:pr.nome, operator:pr.operador || '', inputs, outputs};
}
function prodTransferXml(doc, grupo) {
 const rows = doc[grupo];
 return '<?xml version="1.0" encoding="UTF-8"?>\n<producaoKFood versao="1.0" natureza="nao-fiscal"><identificacao><codigo>' + prodXmlTxt(doc.id) + '</codigo><data>' + prodXmlTxt(doc.date) + '</data><descricao>' + prodXmlTxt(doc.title) + '</descricao><grupo>' + grupo + '</grupo></identificacao>\n' + rows.map((x, i) => '<det nItem="' + (i + 1) + '"><prod><cProd>' + prodXmlTxt(x.code) + '</cProd><xProd>' + prodXmlTxt(x.name) + '</xProd><uCom>' + prodXmlTxt(x.unit) + '</uCom><qCom>' + Number(x.qty || 0).toFixed(6) + '</qCom><vUnCom>' + Number(x.price || 0).toFixed(10) + '</vUnCom><vProd>' + (x.qty * x.price).toFixed(2) + '</vProd></prod></det>').join('\n') + '\n</producaoKFood>';
}
function baixarXmlProducao(pr, grupo) {
 if (!pr) return;
 const doc = prodDocDe(pr);
 baixarBlob(new Blob([prodTransferXml(doc, grupo)], {type:'application/xml'}), doc.id + '-' + (grupo === 'outputs' ? 'produzidos' : 'consumidos') + '.xml');
 aviso('XML não fiscal gerado: ' + doc.id + '.');
}
function telaXmlProducao() {
 telaTab({icone:'notas', trilha:trilhaProd('XML não fiscal da produção'), aviso:'Exporta cada produção por receita no mesmo XML não fiscal do KFood (serve para contabilidade e conferência; não é documento fiscal).', cabec:['Data', 'Produto', 'Quantidade', 'Custo', 'Operador'], vazio:'Nenhuma produção por receita registrada.',
  linhas:() => tabela('producoes').todos().sort((a, b) => b.data.localeCompare(a.data)).slice(0, 500).map(pr => ({id:pr.id, cells:[dataHoraBr(pr.data), esc(pr.nome), fmtNum(pr.qtd, 3), brl(pr.custo), esc(pr.operador || '')]})),
  botoes:[{id:'xml-out', rotulo:'XML · produtos obtidos', icone:'exportar', selecao:true, fn:(id) => baixarXmlProducao(tabela('producoes').porId(id), 'outputs')}, {id:'xml-in', rotulo:'XML · insumos consumidos', icone:'exportar', selecao:true, fn:(id) => baixarXmlProducao(tabela('producoes').porId(id), 'inputs')}]});
}

// ----- alertas configuráveis por insumo (mínimo + antecedência em dias) -----
const cfgAlertaProd = id => tabela('alertasProducao').todos().find(a => a.produtoId === id);
const minimoEfetivoProd = p => { const c = cfgAlertaProd(p.id); return c && c.minimo != null ? c.minimo : (p.minimo || 0); };
function consumoDiarioProd(p, dias = 7) {
 const desde = somaDias(hoje(), -dias);
 let total = 0;
 for (const l of tabela('lotes').todos()) if (l.brutoId === p.id && String(l.data).slice(0, 10) >= desde) total += l.entrada || 0;
 for (const pr of tabela('producoes').todos()) { if (String(pr.data).slice(0, 10) < desde) continue; const prato = porIdProduto(pr.produtoId); for (const c of prato?.componentes ?? []) if (c.produtoId === p.id) total += (c.qtd || 0) * (pr.qtd || 0); }
 return total / dias;
}
function alertasProdAtivos() {
 const out = [];
 for (const p of todosProdutos().filter(p => p.ativo && ['insumo', 'componente'].includes(p.tipo))) {
  const cfg = cfgAlertaProd(p.id), min = minimoEfetivoProd(p), dias = cfg?.dias || 0;
  if (min > 0 && p.estoque <= min) { out.push({produto:p, motivo:'minimo', acao:`Preparar ou comprar ${fmtNum(min - p.estoque, 3)} ${siglaUn(p)}`}); continue; }
  if (dias > 0) { const cons = consumoDiarioProd(p); if (cons > 0 && p.estoque / cons <= dias) out.push({produto:p, motivo:'cobertura', acao:`Cobertura de ${fmtNum(p.estoque / cons, 1)} dia(s) no ritmo atual — programe o preparo`}); }
 }
 return out;
}
function abrirCfgAlertaProd(p, depois) {
 const cfg = cfgAlertaProd(p.id);
 abrirForm({titulo:'Alerta · ' + p.descricao, aviso:'Deixe os dois campos em zero para voltar ao padrão (mínimo do cadastro do produto, sem antecedência).', ok:'Salvar alerta', campos:[{n:'minimo', r:'Estoque mínimo', t:'num', obrig:false, padrao:cfg?.minimo ?? p.minimo ?? 0}, {n:'dias', r:'Antecedência (dias de consumo)', t:'num', obrig:false, padrao:cfg?.dias ?? 0}],
  salvar(v) {
   const t = tabela('alertasProducao'), atual = cfgAlertaProd(p.id);
   if (!(v.minimo > 0) && !(v.dias > 0)) { if (atual) t.remover(atual.id); return 'Alerta personalizado removido.'; }
   t.salvar({id:atual?.id, produtoId:p.id, minimo:v.minimo || 0, dias:Math.round(v.dias || 0)});
   return 'Alerta salvo.';
  }, depois});
}
function telaAlertasProd() {
 telaTab({icone:'config', trilha:trilhaProd('Alertas configuráveis'), aviso:'Defina por insumo o estoque mínimo e a antecedência (em dias de consumo) para preparar ou repor. Sem configuração, vale o mínimo do cadastro do produto. Os alertas aparecem aqui, no relatório Alertas de preparo, no Painel da produção e num aviso ao abrir a Produção.', cabec:['Produto', 'Estoque', 'Mínimo', 'Consumo/dia', 'Cobertura', 'Antecedência'], vazio:'Nenhum insumo ou componente cadastrado.',
  linhas:() => { const ativos = alertasProdAtivos(); return todosProdutos().filter(p => p.ativo && ['insumo', 'componente'].includes(p.tipo)).sort((a, b) => a.descricao.localeCompare(b.descricao, 'pt-BR')).map(p => { const cfg = cfgAlertaProd(p.id), cons = consumoDiarioProd(p), cob = cons > 0 ? p.estoque / cons : null; return {id:p.id, alerta:ativos.some(a => a.produto.id === p.id), cells:[esc(p.descricao), fmtNum(p.estoque, 3), fmtNum(minimoEfetivoProd(p), 3), cons ? fmtNum(cons, 3) : '—', cob === null ? '—' : fmtNum(cob, 1) + ' dia(s)', cfg ? fmtNum(cfg.dias || 0, 0) + ' dia(s)' : '—']}; }); },
  botoes:[{id:'cfg', rotulo:'Configurar alerta', icone:'config', primario:true, selecao:true, fn:(id, rec) => abrirCfgAlertaProd(porIdProduto(id), rec)}, {id:'ativos', rotulo:'Ver alertas ativos', icone:'listagem', fn:() => { const a = alertasProdAtivos(); abrirRelatorio({titulo:'Alertas de produção', arquivo:'alertas-de-producao', subtitulo:'Posição em ' + dataBr(hoje()), colunas:[C('Alerta'), C('Item'), C('Estoque', 'num'), C('Ação')], linhas:a.map(x => [x.motivo === 'minimo' ? 'Abaixo do mínimo' : 'Cobertura baixa', x.produto.descricao, x.produto.estoque, x.acao]), resumo:[['Alertas', String(a.length)]]}); }}]});
}

// ----- painel da produção (indicadores) -----
function telaPainelProducao() {
 const hj = hoje();
 const noPer = (x, dias) => String(x.data).slice(0, 10) >= somaDias(hj, -dias);
 const lotes = tabela('lotes').todos(), prods = tabela('producoes').todos(), ets = tabela('etiquetasProducao').todos(), pes = tabela('pesagens').todos();
 const custo7 = somar(lotes.filter(l => noPer(l, 7)), l => l.custo) + somar(prods.filter(p => noPer(p, 7)), p => p.custo);
 const alertas = alertasProdAtivos();
 const vencendo = ets.filter(e => e.validade >= hj && e.validade <= somaDias(hj, 3)), vencidas = ets.filter(e => e.validade < hj);
 const fechos = pes.filter(x => x.tipo === 'fecho' && noPer(x, 30));
 const valorCozinha = somar(todosProdutos().filter(p => p.ativo && ['insumo', 'componente'].includes(p.tipo)), p => Math.round(p.estoque * p.custo));
 const cartao = (rot, val, sub) => `<div class="cartao" style="cursor:default"><span class="cartao-nome">${rot}</span><strong style="font-size:1.4em;display:block;margin:4px 0">${val}</strong><small class="muted">${sub}</small></div>`;
 tela.innerHTML = cabecalho(ic.estoque, trilhaProd('Painel da produção')) +
  `<div class="grade sub">${cartao('Lotes hoje', String(lotes.filter(l => String(l.data).slice(0, 10) === hj).length), 'preparos e porcionamentos')}
  ${cartao('Custo de produção (7 dias)', brl(custo7), 'lotes + receitas')}
  ${cartao('Alertas ativos', String(alertas.length), alertas.length ? esc(alertas[0].produto.descricao) + (alertas.length > 1 ? ' e outros' : '') : 'nada pendente')}
  ${cartao('Etiquetas vencendo', String(vencendo.length + vencidas.length), vencidas.length + ' vencida(s) · ' + vencendo.length + ' em até 3 dias')}
  ${cartao('Vendido por peso (30 dias)', fmtNum(somar(fechos, x => x.vendido), 1) + ' kg', brl(somar(fechos, x => x.valor || 0)) + ' estimados')}
  ${cartao('Valor do estoque da cozinha', brl(valorCozinha), 'insumos e componentes')}</div>` +
  (alertas.length ? `<h3>Preparar ou repor</h3><div class="tabela-area"><table><tbody>${alertas.map(a => `<tr><td>${esc(a.produto.descricao)}</td><td>${fmtNum(a.produto.estoque, 3)} ${esc(siglaUn(a.produto))}</td><td>${esc(a.acao)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Nenhum alerta ativo. Configure mínimos e antecedências em Alertas configuráveis.</p>');
}

// ----- estoque de industrializados (separado do da cozinha) -----
const ehIndustrializado = p => p.ativo && !['insumo', 'componente'].includes(p.tipo) && !(p.componentes ?? []).length;
function telaEstoqueIndustrializados() {
 telaTab({icone:'estoque', trilha:trilhaProd('Estoque de industrializados'), aviso:'Produtos prontos comprados para revenda (não são insumo nem preparo da cozinha): ficam separados do estoque da cozinha, como no KFood.', cabec:['Código', 'Descrição', 'Un.', 'Estoque', 'Mínimo', 'Custo médio', 'Valor em estoque'], vazio:'Nenhum industrializado cadastrado.',
  linhas:() => todosProdutos().filter(ehIndustrializado).sort((a, b) => a.descricao.localeCompare(b.descricao, 'pt-BR')).map(p => ({id:p.id, alerta:alertaMin(p), cells:[esc(p.codigo), esc(p.descricao), esc(siglaUn(p)), fmtNum(p.estoque, 3), p.minimo ? fmtNum(p.minimo, 3) : '', brl(p.custo), brl(Math.round(p.estoque * p.custo))]})),
  resumo:() => `${todosProdutos().filter(ehIndustrializado).length} item(ns) · valor total ${brl(somar(todosProdutos().filter(ehIndustrializado), p => Math.round(p.estoque * p.custo)))}`,
  botoes:[{id:'abrir', rotulo:'Abrir cadastro', icone:'alterar', selecao:true, fn:(id, rec) => abrirProduto(id, {aoMudar:rec})}, {id:'ajuste', rotulo:'Ajustar estoque', icone:'estoque', selecao:true, fn:(id, rec) => { abrirAjusteGeral(porIdProduto(id), rec); el('dlgAjuste').addEventListener('close', rec, {once:true}); }}]});
}

// ----- conferência com o PDV e pesagem de cubas (do KFood App) -----
function vendidoPdvKg(produtoId, diaIni, diaFim) {
 let total = 0;
 for (const v of tabela('vendas').todos()) { if (v.status === 'cancelada') continue; const br = dataBr(v.data); if (!br) continue; const d = br.split('/').reverse().join('-'); if (d < diaIni || d > diaFim) continue; for (const it of v.itens ?? []) if ((it.produtoId ?? it.id) === produtoId) total += Number(it.qtd ?? it.quantidade ?? 0); }
 return Math.round(total * 1000) / 1000;
}
function telaCubasPeso() {
 telaTab({icone:'balanca', trilha:trilhaProd('Pesagem de cubas'), aviso:'Controle das cubas da frente (açaí, mix e afins), como no KFood App: pese no início, nas reposições e no fim do turno. Consumo = início + reposição − sobra − perda; a sobra é o peso bruto menos a tara da cuba. A coluna PDV soma os kg lançados nas vendas do dia para conferir.', cabec:['Data', 'Turno', 'Produto', 'Grupo', 'Início (kg)', 'Reposição (kg)', 'Sobra (kg)', 'Perda (kg)', 'Consumo (kg)', 'PDV no dia (kg)', 'Diferença'], vazio:'Nenhuma pesagem de cuba registrada.',
  linhas:() => tabela('cubasPeso').todos().sort((a, b) => b.data.localeCompare(a.data)).slice(0, 500).map(c => { const pdv = vendidoPdvKg(c.produtoId, c.data, c.data); return {id:c.id, cells:[dataBr(c.data), esc(c.turno), esc(c.produto), esc(c.grupo), fmtNum(c.inicio, 3), fmtNum(c.reposicao, 3), fmtNum(c.sobra, 3), fmtNum(c.perda, 3), fmtNum(c.consumo, 3), fmtNum(pdv, 3), fmtNum(pdv - c.consumo, 3)]}; }),
  botoes:[{id:'nova', rotulo:'Pesar cuba', icone:'novo', primario:true, fn:(id, rec) => abrirCubaPeso(rec)}, {id:'apagar', rotulo:'Excluir pesagem', icone:'excluir', selecao:true, fn:(id, rec) => { tabela('cubasPeso').remover(id); rec(); }}]});
}
function abrirCubaPeso(depois) {
 abrirForm({titulo:'Pesagem de cuba', ok:'Salvar pesagem', campos:[{n:'produtoId', r:'Produto', t:'sel', op:listaProdutosOpcoes(pesavel)}, {n:'turno', r:'Turno', t:'txt', obrig:false, padrao:'Manhã'}, {n:'grupo', r:'Grupo', t:'sel', op:[['Açaí', 'Açaí'], ['Mix', 'Mix'], ['Outro', 'Outro']]}, {n:'inicio', r:'Peso no início (kg)', t:'num'}, {n:'reposicao', r:'Reposição (kg)', t:'num', obrig:false}, {n:'bruto', r:'Peso bruto no fim (kg, com a cuba)', t:'num'}, {n:'tara', r:'Tara da cuba (kg)', t:'num'}, {n:'perda', r:'Perda (kg)', t:'num', obrig:false}],
  previa:v => { const sobra = v.bruto - v.tara, cons = v.inicio + (v.reposicao || 0) - sobra - (v.perda || 0); return [v.inicio, v.bruto, v.tara].every(Number.isFinite) ? `Sobra: ${fmtNum(sobra, 3)} kg · consumo do turno: ${fmtNum(cons, 3)} kg` : ''; },
  salvar(v) {
   const sobra = Math.round((v.bruto - v.tara) * 1000) / 1000, consumo = Math.round((v.inicio + (v.reposicao || 0) - sobra - (v.perda || 0)) * 1000) / 1000;
   if (!(sobra >= 0) || consumo < 0) throw new Error('Confira os pesos: a sobra ou o consumo ficou negativo.');
   const p = porIdProduto(v.produtoId);
   tabela('cubasPeso').salvar({data:hoje(), turno:v.turno || '—', produtoId:v.produtoId, produto:p?.descricao || '', grupo:v.grupo, inicio:v.inicio, reposicao:v.reposicao || 0, bruto:v.bruto, tara:v.tara, sobra, perda:v.perda || 0, consumo, operador:nomeUsuario()});
   return `Cuba registrada: consumo de ${fmtNum(consumo, 3)} kg no turno.`;
  }, depois});
}

// ---------- menu do módulo ----------
const producaoTelas = [
 {slug:'estoque-cozinha', nome:'Estoque da cozinha', icone:'estoque', abrir:telaEstoqueCozinha},
 {slug:'entrada-insumos', nome:'Entrada de insumos', icone:'cubo', abrir:telaEntradaInsumos},
 {slug:'fornecedores', nome:'Fornecedores', icone:'pessoas', abrir:() => { cadastros.fornecedores.pai = [['Produção', '#producao']]; telaCadastro('fornecedores'); }},
 {slug:'xml-nfe', nome:'Importar XML de NF-e', icone:'notas', abrir:() => { telaEntradaInsumos(); abrirEntradaXml(); }},
 {slug:'preparar-porcionar', nome:'Preparar e porcionar', icone:'fracionar', abrir:telaPreparar},
 {slug:'fichas-tecnicas', nome:'Fichas técnicas', icone:'componentes', abrir:telaFichas},
 {slug:'saida-prontos', nome:'Saída de produtos prontos', icone:'vendas', abrir:telaSaidaProntos},
 {slug:'comparativo-lotes', nome:'Comparativo de lotes', icone:'listagem', abrir:() => telaInline('listagem', trilhaProd('Comparativo de lotes'), () => relatoriosCatalogo.find(r => r.id === 'lotes-producao').gerar())},
 {slug:'etiquetas-producao', nome:'Etiquetas de produção', icone:'etiquetas', abrir:telaEtiquetasProducao},
 {slug:'alertas-preparo', nome:'Alertas de preparo', icone:'config', abrir:() => telaInline('config', trilhaProd('Alertas de preparo'), () => relatoriosCatalogo.find(r => r.id === 'alertas-preparo').gerar(), '<p class="muted">Abaixo do mínimo e etiquetas perto da validade (FEFO: use primeiro o que vence antes).</p>')},
 {slug:'operadores', nome:'Operadores de produção', icone:'usuario', abrir:() => telaCadastro('operadoresProducao')},
 {slug:'producoes-finalizadas', nome:'Produções finalizadas', icone:'notas', abrir:() => telaInline('notas', trilhaProd('Produções finalizadas'), () => relatoriosCatalogo.find(r => r.id === 'producoes-finalizadas').gerar())},
 {slug:'venda-por-peso', nome:'Venda por peso (açaí)', icone:'financeiro', abrir:telaPeso},
 {slug:'equipe-ponto', nome:'Equipe e ponto', icone:'pessoas', abrir:() => telaPonto('producao')},
 {slug:'backup', nome:'Backup e restauração', icone:'config', abrir:() => telaBackup('producao')},
 {slug:'passo-a-passo', nome:'Passo a passo', icone:'listagem', abrir:telaPassoAPasso}
];
function telaHubProducao() {
 tela.innerHTML = cabecalho(ic.estoque, [['Produção']]) + `<div class="grade sub" id="grade">${producaoTelas.map((t, i) => `<a class="cartao" href="#producao/${t.slug}" style="${estiloBloco(i)}" data-n="${esc(norm(t.nome))}"><span class="cartao-nome">${esc(t.nome)}</span>${ic[t.icone] ?? ic.cubo}</a>`).join('')}</div><p class="vazio" id="vazio" hidden>Nenhuma opção com esse nome.</p>`;
 definirBusca('Procurando algo?', q => { let n = 0; for (const c of tela.querySelectorAll('.cartao')) { const ok = c.dataset.n.includes(norm(q.trim())); c.hidden = !ok; n += ok; } el('vazio').hidden = n > 0; });
}
// Novas telas no hub da Produção e aviso de alertas ao abrir o módulo (uma vez por conjunto de alertas/dia).
// (Este bloco fica DEPOIS da declaração de producaoTelas e de telaHubProducao: antes ele rodava
// antes da declaração e o módulo inteiro caía com "Cannot access 'producaoTelas' before initialization".)
producaoTelas.push(
 {slug:'painel-producao', nome:'Painel da produção', icone:'financeiro', abrir:telaPainelProducao},
 {slug:'alertas-config', nome:'Alertas configuráveis', icone:'config', abrir:telaAlertasProd},
 {slug:'xml-producao', nome:'XML não fiscal', icone:'notas', abrir:telaXmlProducao},
 {slug:'estoque-industrializados', nome:'Industrializados', icone:'estoque', abrir:telaEstoqueIndustrializados},
 {slug:'cubas-peso', nome:'Pesagem de cubas', icone:'balanca', abrir:telaCubasPeso}
);
const telaHubProducaoOriginal = telaHubProducao;
telaHubProducao = function() {
 telaHubProducaoOriginal();
 try { const a = alertasProdAtivos(); if (a.length) { const chave = '2kstore.cfg.producao', cfgp = armazem.ler(chave, {}), ass = hoje() + ':' + a.map(x => x.produto.id).join(','); if (cfgp.alertaAss !== ass) { armazem.gravar(chave, {...cfgp, alertaAss:ass}); aviso(`Produção: ${a.length} alerta(s) ativo(s) — ${a[0].produto.descricao}${a.length > 1 ? ' e outros' : ''}. Veja em Produção › Painel da produção.`); } } } catch (e) {}
};
function telaProducao(slug) {
 const t = producaoTelas.find(x => x.slug === slug); if (!t) return telaHubProducao();
 t.abrir();
}
rota('configuracoes/backup', {nome:'Backup e restauração', icone:'config', tipo:'custom', pai:'configuracoes', tela:() => telaBackup('configuracoes')});
if (!rotas.configuracoes.itens.includes('configuracoes/backup')) rotas.configuracoes.itens.push('configuracoes/backup');
