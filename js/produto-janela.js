'use strict';
// Janela de cadastro do produto, com as abas Geral, Informações/Fiscal, Fornecedores, Galeria, Observações, Custos e Componentes
// (como no KStore atual) mais Delivery e Histórico.

const abasProduto = [['geral', 'Geral'], ['fiscal', 'Informações / Fiscal'], ['fornecedores', 'Fornecedores'], ['galeria', 'Galeria'], ['obs', 'Observações'], ['custos', 'Custos'], ['componentes', 'Componentes'], ['delivery', 'Delivery e cardápio'], ['cardapio', 'Tamanhos e happy hour'], ['historico', 'Histórico']];
const jp = {modo:'editar', edit:null, orig:null, dirty:false, novo:true, imgs:[], removidas:[], galeriaMudou:false, galeriaErro:'', aoMudar:null, ultimoPreco:'venda', sugestaoForn:null, sugestaoComp:null, aba:'geral'};

// ----- montagem dos campos -----
const campoTxt = (k, r, {t = 'text', max = 120, cls = '', ph = '', ro = false, modo = ''} = {}) =>
 `<label class="${cls}">${r}<input data-k="${k}" data-t="${t}" maxlength="${max}" ${modo ? `inputmode="${modo}"` : ''} ${ph ? `placeholder="${ph}"` : ''} autocomplete="off" ${ro ? 'readonly' : ''}><small class="erro" data-e="${k}"></small></label>`;
const campoMoney = (k, r, cls = '') => campoTxt(k, r, {t:'money', modo:'decimal', ph:'0,00', max:14, cls});
const campoNum = (k, r, cls = '') => campoTxt(k, r, {t:'num', modo:'decimal', ph:'0', max:12, cls});
const campoInt = (k, r, cls = '') => campoTxt(k, r, {t:'int', modo:'numeric', ph:'0', max:6, cls});
const campoData = (k, r, cls = '') => `<label class="${cls}">${r}<input type="date" data-k="${k}" data-t="date"><small class="erro" data-e="${k}"></small></label>`;
const campoSel = (k, r, {cls = '', mais = ''} = {}) => `<label class="${cls}">${r}<span class="com-mais"><select data-k="${k}" data-t="sel"></select>${mais ? `<button type="button" class="btn-mais" data-novo="${mais}" data-alvo="${k}" aria-label="Cadastrar novo" title="Cadastrar novo">${bi.novo}</button>` : ''}</span><small class="erro" data-e="${k}"></small></label>`;
const campoChk = (k, r, cls = '') => `<label class="chave ${cls}"><input type="checkbox" data-k="${k}" data-t="chk"><span class="trilho"></span><span>${r}</span></label>`;
const campoGerar = (k, r, gerar) => `<label>${r}<span class="com-mais"><input data-k="${k}" data-t="text" maxlength="30" autocomplete="off">${k === 'barras' ? '<button type="button" class="btn-mais" data-gtin="1" aria-label="Buscar dados e foto pelo código de barras" title="Buscar descrição, foto, NCM e marca pelo código de barras">🔍</button>' : ''}<button type="button" class="btn-mais" data-gerar="${gerar}" aria-label="Gerar automaticamente" title="Gerar automaticamente">↻</button></span><small class="erro" data-e="${k}"></small></label>`;

const painelGeral = `<section class="painel" data-aba="geral">
 <div class="linha-topo"><label>Código<input data-k="codigo" data-t="text" readonly class="codigo-ro"></label>${campoChk('ativo', 'Ativo')}<button type="button" class="btn-barra" id="jpAjuste" data-sempre>${bi.estoque}<span>Ajustar estoque</span></button><span class="muted" id="jpEstoqueInfo"></span></div>
 ${campoTxt('descricao', 'Descrição', {max:120, cls:'larga'})}
 <div class="g2"><div class="bloco g1">${campoGerar('barras', 'Código de barras', 'barras')}${campoGerar('referencia', 'Referência', 'referencia')}${campoTxt('descAlt', 'Descrição alternativa (usada em componentes)', {max:120})}</div>
  <div class="bloco g1">${campoSel('unidadeId', 'Unidade de medida', {mais:'unidades'})}${campoSel('categoriaId', 'Categoria', {mais:'categorias'})}${campoSel('localizacaoId', 'Localização', {mais:'localizacoes'})}${campoSel('marcaId', 'Marca', {mais:'marcas'})}${campoSel('similarId', 'Grupo de similares', {mais:'similares'})}</div></div>
 <div class="g3"><div class="bloco g1"><h3>Varejo</h3>${campoMoney('precoVarejo', 'Preço de varejo (R$)')}${campoMoney('precoOferta', 'Preço de oferta (R$)')}<div class="g2">${campoData('ofertaIni', 'Oferta de')}${campoData('ofertaFim', 'Oferta até')}</div>${campoNum('markup', 'Markup (%) · (venda − custo) ÷ custo')}</div>
  <div class="bloco g1"><h3>Atacado</h3>${campoMoney('precoAtacado', 'Preço de atacado (R$)')}${campoNum('qtdAtacado', 'Quantidade mínima do atacado')}${campoMoney('custo', 'Preço de custo (R$)')}</div>
  <div class="bloco g1"><h3>Outro preço</h3>${campoMoney('preco3', 'Preço 3 (R$)')}${campoNum('qtd3', 'Quantidade mínima do preço 3')}<p class="info" id="infoLucro"></p></div></div>
</section>`;

const painelFiscal = `<section class="painel" data-aba="fiscal" hidden>
 <div class="g2"><div class="bloco g1">${campoSel('tipo', 'Tipo de produto')}
   <div class="g3 chaves">${campoChk('flags.precoVariavel', 'Preço variável')}${campoChk('flags.fracionado', 'Fracionado')}${campoChk('flags.balanca', 'Enviar para balança')}${campoChk('flags.estoqueComposto', 'Estoque composto')}${campoChk('flags.pesagemAuto', 'Pesagem automática')}${campoChk('flags.soBalanca', 'Só aceita peso da balança (não deixa digitar)')}${campoChk('flags.comissao', 'Paga comissão')}${campoChk('flags.variacoes', 'Produto com variações')}${campoChk('flags.descVariavel', 'Descrição variável')}${campoChk('flags.tara', 'Solicitar tara no PDV')}${campoChk('flags.loja2k', 'Sincronizar com 2kStore')}</div>
   <div class="g2" id="condicionais">${campoSel('fracionamentoId', 'Grupo de fracionamento', {mais:'fracionamento'})}${campoInt('balancaCodigo', 'Código na balança (PLU)')}</div></div>
  <div class="bloco g2">${campoNum('minimo', 'Estoque mínimo')}${campoNum('peso', 'Peso (kg)')}${campoNum('maximo', 'Estoque máximo')}${campoNum('altura', 'Altura (cm)')}${campoNum('comissaoPct', 'Comissão (%)')}${campoNum('largura', 'Largura (cm)')}${campoInt('validadeDias', 'Validade (dias)')}${campoNum('profundidade', 'Profundidade (cm)')}</div></div>
 <div class="g2"><div class="bloco g1"><h3>Tributação</h3>${campoSel('estadualId', 'Tributação estadual (ICMS)')}${campoSel('pisId', 'PIS')}${campoSel('cofinsId', 'COFINS')}${campoSel('reformaId', 'Tributação (reforma tributária)')}
   ${campoSel('origem', 'Origem da mercadoria')}${campoTxt('cfop', 'CFOP padrão', {max:4, modo:'numeric'})}
   <div class="g3b"><label>Código NCM<span class="com-mais"><input data-k="ncm" data-t="text" maxlength="8" inputmode="numeric" autocomplete="off"><button type="button" class="btn-mais" id="jpNcm" title="Consultar o NCM na internet" aria-label="Consultar o NCM">${bi.lupa}</button></span><small class="erro" data-e="ncm"></small></label>${campoTxt('ncmDesc', 'Descrição do NCM', {max:200})}${campoNum('agregacao', 'Agregação (%)')}</div>${campoTxt('cest', 'CEST', {max:7, modo:'numeric'})}</div>
  <div class="bloco g1"><h3>Setores de produção</h3><div class="com-mais"><select id="selSetor" aria-label="Setor"></select><button type="button" class="btn-mais" id="jpSetorAdd" title="Adicionar o setor" aria-label="Adicionar o setor">${bi.novo}</button><button type="button" class="btn-mais" data-novo="setores" data-alvo="__setor" title="Cadastrar novo setor" aria-label="Cadastrar novo setor">…</button></div>
   <div class="tabela-area"><table><thead><tr><th>Setor</th><th></th></tr></thead><tbody id="jpSetores"></tbody></table></div><small class="erro" data-e="setores"></small></div></div>
</section>`;

const painelFornecedores = `<section class="painel" data-aba="fornecedores" hidden>
 <div class="bloco g1"><h3>Lançamento avulso de compra</h3>
  <div class="g5"><label>Cód. fornecedor<input id="fCod" autocomplete="off" inputmode="search" placeholder="Código ou nome"></label><label>Fornecedor<input id="fNome" readonly tabindex="-1"></label>${campoTxt('', 'Custo (R$)', {ph:'0,00', modo:'decimal'}).replace('data-k="" data-t="text"', 'id="fCusto"').replace('<small class="erro" data-e=""></small>', '')}<label>Quantidade<input id="fQtd" inputmode="decimal" placeholder="0" autocomplete="off"></label><label>Local de estoque<select id="fLocal"></select></label></div>
  <div class="g-chave"><label>Chave da NF-e (opcional, 44 números)<input id="fChave" inputmode="numeric" maxlength="44" autocomplete="off"></label><label class="chave"><input type="checkbox" id="fAtualiza" checked><span class="trilho"></span><span>Dar entrada no estoque e atualizar o custo</span></label><button type="button" class="btn-barra primario" id="fLancar">${bi.salvar}<span>Lançar</span></button><button type="button" class="btn-barra" id="fNovoForn" title="Cadastrar fornecedor">${bi.novo}<span>Fornecedor</span></button></div>
  <small class="erro" id="fErro" role="alert"></small></div>
 <div class="tabela-area"><table><thead><tr><th>Cód.</th><th>Fornecedor</th><th>Chave NF-e</th><th>Data</th><th class="num">Qtd.</th><th class="num">Custo</th><th></th></tr></thead><tbody id="jpForn"></tbody></table></div><p class="vazio" id="jpFornVazio">Nenhum lançamento. Os lançamentos salvos ficam como histórico e não podem ser apagados.</p><small class="erro" data-e="fornecedores"></small>
</section>`;

const painelGaleria = `<section class="painel" data-aba="galeria" hidden>
 <div class="barra-ferramentas"><button type="button" class="btn-barra primario" id="gAdd">${bi.novo}<span>Adicionar imagem</span></button><input type="file" id="gArquivo" accept="image/png,image/jpeg,image/webp" multiple hidden><span class="muted" id="gInfo">Até 8 imagens. A primeira é a imagem principal.</span></div>
 <div class="galeria" id="jpGaleria"></div><p class="vazio" id="gVazio" hidden>Nenhuma imagem. Use “Adicionar imagem”.</p>
</section>`;

const painelObs = `<section class="painel" data-aba="obs" hidden><label class="larga">Observações<textarea data-k="observacoes" data-t="text" rows="14" maxlength="2000"></textarea><small class="muted" id="obsConta">0 / 2000</small><small class="erro" data-e="observacoes"></small></label></section>`;

const painelCustos = `<section class="painel" data-aba="custos" hidden>
 <div class="bloco g1"><h3>Lançamento de custo</h3><div class="g4">${campoTxt('', 'Descrição', {max:80}).replace('data-k="" data-t="text"', 'id="cDesc"').replace('<small class="erro" data-e=""></small>', '')}<label>Valor (R$)<input id="cValor" inputmode="decimal" placeholder="0,00" autocomplete="off"></label><label>Data<input id="cData" type="date"></label><button type="button" class="btn-barra primario" id="cLancar">${bi.salvar}<span>Lançar</span></button></div><small class="erro" id="cErro" role="alert"></small></div>
 <div class="bloco g1"><div class="g4"><label>De<input id="cDe" type="date"></label><label>Até<input id="cAte" type="date"></label><button type="button" class="btn-barra" id="cPesq">${bi.lupa}<span>Pesquisar</span></button><span class="muted" id="cTotal"></span></div></div>
 <div class="tabela-area"><table><thead><tr><th>Descrição</th><th>Data</th><th class="num">Valor</th><th></th></tr></thead><tbody id="jpCustos"></tbody></table></div><p class="vazio" id="cVazio" hidden>Nenhum custo no período.</p>
</section>`;

const painelComp = `<section class="painel" data-aba="componentes" hidden>
 <div class="bloco g1"><h3>Receita ou composição</h3><div class="g-comp"><label>Componente<input id="kBusca" autocomplete="off" placeholder="Digite o código ou o nome do componente"></label><label>Quantidade<input id="kQtd" inputmode="decimal" value="1" autocomplete="off"></label><button type="button" class="btn-barra primario" id="kAdd" title="Adicionar o componente" aria-label="Adicionar o componente">${bi.novo}<span>Adicionar</span></button></div><small class="erro" id="kErro" role="alert"></small></div>
 <div class="tabela-area"><table><thead><tr><th>Código</th><th>Descrição</th><th>Un.</th><th class="num">Quantidade</th><th class="num">Custo un.</th><th class="num">Subtotal</th><th></th></tr></thead><tbody id="jpComp"></tbody></table></div><p class="vazio" id="kVazio" hidden>Nenhum componente. Use para fichas técnicas e combos.</p>
 <div class="linha-topo"><strong id="kTotal"></strong><button type="button" class="btn-barra" id="kUsarCusto">Usar como custo do produto</button><small class="erro" data-e="componentes"></small></div>
</section>`;

const painelDelivery = `<section class="painel" data-aba="delivery" hidden><div class="bloco g1"><h3>Onde o produto é vendido</h3><div class="g3 chaves">${campoChk('canais.salao', 'Salão e balcão')}${campoChk('canais.delivery', 'Delivery e cardápio digital')}${campoChk('canais.totem', 'Totem de autoatendimento')}</div></div>
 <div class="bloco g1"><label class="larga">Descrição no cardápio<textarea data-k="cardapioDesc" data-t="text" rows="4" maxlength="300"></textarea><small class="erro" data-e="cardapioDesc"></small></label><div class="g2">${campoInt('preparoMin', 'Tempo de preparo (minutos)')}${campoChk('destaque', 'Destacar no cardápio')}</div></div></section>`;

// Restaurante/bar: só aparece com "Pizza e produtos por tamanho" ou "Happy hour e dias de venda" ligados na Implantação.
const campoHora = (k, r) => `<label>${r}<input type="time" data-k="${k}" data-t="text"><small class="erro" data-e="${k}"></small></label>`;
const painelCardapio = `<section class="painel" data-aba="cardapio" hidden>
 <div class="bloco g1" id="jpBlocoTam"><h3>Tamanhos (pizza, açaí, porção…)</h3><p class="muted">Preencha só os tamanhos que vende. Com tamanho cadastrado, o caixa, o salão, o delivery e o garçom no celular perguntam o tamanho ao lançar, e o cupom sai como “NOME (Grande)”.</p>
  <div class="tabela-area"><table><thead><tr><th>Tamanho</th><th>Nome no cupom</th><th>Preço (R$)</th></tr></thead><tbody>${regrasCardapio.TAMANHOS.map(([sg, nome]) => `<tr><td><b>${sg}</b></td><td><input data-k="tamanhos.${sg}.nome" data-t="text" maxlength="20" placeholder="${nome}" autocomplete="off"></td><td><input data-k="tamanhos.${sg}.preco" data-t="money" inputmode="decimal" placeholder="0,00" maxlength="14" autocomplete="off"><small class="erro" data-e="tamanhos.${sg}.preco"></small></td></tr>`).join('')}</tbody></table></div>
  <div class="g2">${campoSel('tamanhoPadrao', 'Tamanho padrão (vira o preço de varejo do produto)')}<small class="erro" data-e="tamanhos"></small></div></div>
 <div class="bloco g1" id="jpBlocoHH"><h3>Happy hour</h3>${campoChk('hh.ativo', 'Este produto tem happy hour')}
  <div class="g4">${campoSel('hh.modo', 'Tipo')}${campoNum('hh.pct', 'Desconto (%)')}${campoMoney('hh.preco', 'Preço no happy hour (R$)')}${campoHora('hh.ini', 'Das')}${campoHora('hh.fim', 'Até')}</div>
  <p class="muted" style="margin:6px 0 2px">Dias</p><div class="g7 chaves">${regrasCardapio.DIAS.map((d, i) => campoChk('hh.d' + i, d)).join('')}</div>
  <p class="muted" style="margin:6px 0 2px">Vale em</p><div class="g4 chaves">${regrasCardapio.CANAIS.map(([k, r]) => campoChk('hh.' + k, r)).join('')}</div><small class="erro" data-e="hh"></small>
  <p class="muted">Faixa que passa da meia-noite (ex.: 22:00 às 02:00) vale para o dia em que começou. Com tamanhos, use desconto em %.</p></div>
 <div class="bloco g1" id="jpBlocoDias"><h3>Dias de venda</h3><p class="muted">Desmarque os dias em que o produto não é vendido (ex.: feijoada só no sábado). O caixa e o garçom avisam e não lançam.</p>
  <div class="g7 chaves">${regrasCardapio.DIAS.map((d, i) => campoChk('diasVenda.d' + i, d)).join('')}</div><small class="erro" data-e="diasVenda"></small></div>
</section>`;

const painelHistorico = `<section class="painel" data-aba="historico" hidden><div class="tabela-area"><table><thead><tr><th>Data e hora</th><th>Usuário</th><th>Evento</th></tr></thead><tbody id="jpHist"></tbody></table></div><p class="vazio" id="hVazio" hidden>Sem eventos ainda. Os eventos aparecem depois que o produto for salvo.</p></section>`;

const dlgProd = document.createElement('dialog');
dlgProd.id = 'dlgProduto'; dlgProd.className = 'janela';
dlgProd.innerHTML = `<div class="jan-topo"><h2 id="jpTitulo">PRODUTO</h2>
 <div class="jan-botoes"><button type="button" class="btn-barra" id="jpNovo">${bi.novo}<span>Novo</span></button><button type="button" class="btn-barra" id="jpAlterar">${bi.alterar}<span>Alterar</span></button><button type="button" class="btn-barra" id="jpExcluir">${bi.excluir}<span>Excluir</span></button>
 <button type="button" class="btn-barra primario" id="jpSalvar">${bi.salvar}<span>Salvar</span><kbd>F10</kbd></button><button type="button" class="btn-barra" id="jpCancelar">${bi.cancelar}<span>Cancelar</span></button><button type="button" class="btn-barra" id="jpEtiqueta">${bi.etiqueta}<span>Etiqueta</span></button></div>
 <button type="button" class="jan-x" id="jpFechar" aria-label="Fechar a janela" title="Fechar">${bi.cancelar}</button></div>
 <div class="abas" role="tablist" aria-label="Abas do produto">${abasProduto.map(([id, r]) => `<button type="button" role="tab" class="aba" id="aba-${id}" data-aba-bt="${id}" aria-selected="false" aria-controls="p-${id}">${esc(r)}</button>`).join('')}</div>
 <div class="jan-corpo" id="jpCorpo">${painelGeral}${painelFiscal}${painelFornecedores}${painelGaleria}${painelObs}${painelCustos}${painelComp}${painelDelivery}${painelCardapio}${painelHistorico}</div>`;
document.body.append(dlgProd);
for (const s of dlgProd.querySelectorAll('.painel')) { s.id = 'p-' + s.dataset.aba; s.setAttribute('role', 'tabpanel'); s.setAttribute('aria-labelledby', 'aba-' + s.dataset.aba); }
enterAvanca(dlgProd);

// ----- acesso a campos por caminho (flags.fracionado) -----
const lerCaminho = (o, c) => c.split('.').reduce((a, k) => a?.[k], o);
function gravarCaminho(o, c, v) { const p = c.split('.'), u = p.pop(); p.reduce((a, k) => a[k] ??= {}, o)[u] = v; }
const campoEl = k => dlgProd.querySelector(`[data-k="${k}"]`);

// ----- opções dos selects -----
function opcoes(lista, rot, vazio = '— nenhum —') { return (vazio ? `<option value="">${vazio}</option>` : '') + lista.map(([v, r]) => `<option value="${esc(v)}">${esc(r)}</option>`).join(''); }
const ordenar = (l, f) => [...l].sort((a, b) => String(f(a)).localeCompare(String(f(b)), 'pt-BR', {numeric:true}));
function carregarOpcoes() {
 const ativos = t => tabela(t).todos().filter(x => x.ativo !== false);
 const set = (k, html) => { const e = campoEl(k); if (e) { const v = e.value; e.innerHTML = html; e.value = v; } };
 set('unidadeId', opcoes(ordenar(ativos('unidades'), u => u.sigla).map(u => [u.id, `${u.sigla} · ${u.nome}`]), '', ''));
 set('categoriaId', opcoes(ordenar(ativos('categorias'), c => c.nome).map(c => [c.id, c.nome])));
 set('localizacaoId', opcoes(ordenar(ativos('localizacoes'), c => c.nome).map(c => [c.id, c.nome])));
 set('marcaId', opcoes(ordenar(ativos('marcas'), c => c.nome).map(c => [c.id, c.nome])));
 set('similarId', opcoes(ordenar(ativos('similares'), c => c.nome).map(c => [c.id, c.nome])));
 set('fracionamentoId', opcoes(ordenar(ativos('fracionamento'), c => c.nome).map(c => [c.id, c.nome])));
 set('estadualId', opcoes(ordenar(tabela('tribEstadual').todos(), c => c.codigo).map(c => [c.id, `${c.codigo} · ${c.nome}`])));
 const fed = imp => opcoes(ordenar(tabela('tribFederal').todos().filter(c => c.imposto === imp), c => c.codigo).map(c => [c.id, `${c.codigo} · ${c.nome}`]));
 set('pisId', fed('PIS')); set('cofinsId', fed('COFINS'));
 set('reformaId', opcoes(ordenar(tabela('reforma').todos(), c => c.nome).map(c => [c.id, c.nome])));
 set('origem', opcoes(origemMercadoria, '', ''));
 set('tipo', opcoes(tipoProduto, '', ''));
 set('hh.modo', opcoes([['pct', 'Desconto em %'], ['preco', 'Preço fixo']], '', ''));
 set('tamanhoPadrao', opcoes(regrasCardapio.TAMANHOS.map(([sg, n]) => [sg, `${sg} · ${n}`]), '', '— nenhum —'));
 el('selSetor').innerHTML = opcoes(ordenar(ativos('setores'), c => c.nome).map(c => [c.id, c.nome]), '', '') || '';
 el('fLocal').innerHTML = opcoes(tabela('locaisEstoque').todos().map(c => [c.id, c.nome]), '', '');
}

// ----- leitura e preenchimento -----
function preencher() {
 const p = jp.edit;
 for (const e of dlgProd.querySelectorAll('[data-k]')) {
  const k = e.dataset.k, t = e.dataset.t, v = lerCaminho(p, k);
  if (t === 'chk') e.checked = !!v;
  else if (t === 'money') e.value = v ? reais(v) : '';
  else if (t === 'num') e.value = v ? fmtNum(v, Number.isInteger(v) ? 0 : 3).replace(/,?0+$/, m => m.includes(',') ? '' : m) : '';
  else if (t === 'int') e.value = v ? String(v) : '';
  else e.value = v ?? '';
 }
 el('jpTitulo').textContent = jp.novo && !jp.orig ? 'PRODUTO · NOVO' : `PRODUTO · ${p.codigo} · ${p.descricao}`.slice(0, 90);
 el('obsConta').textContent = `${p.observacoes.length} / 2000`;
 atualizarCondicionais(); atualizarInfo(); atualizarCardapio();
 desenharSetores(); desenharFornecedores(); desenharCustos(); desenharComponentes(); desenharGaleria(); desenharHistorico();
 aplicarModo();
}
function coletar() {
 const p = jp.edit;
 for (const e of dlgProd.querySelectorAll('[data-k]')) {
  const k = e.dataset.k, t = e.dataset.t;
  if (k === 'codigo') continue;
  let v;
  if (t === 'chk') v = e.checked;
  else if (t === 'money') v = e.value.trim() ? centavos(e.value) : 0;
  else if (t === 'num') v = e.value.trim() ? numero(e.value) : 0;
  else if (t === 'int') v = e.value.trim() ? (/^\d+$/.test(e.value.trim()) ? parseInt(e.value, 10) : NaN) : 0;
  else if (k === 'descricao' || k === 'descAlt') v = e.value.trim().replace(/\s+/g, ' ');
  else if (['barras', 'ncm', 'cest', 'cfop'].includes(k)) v = soDigitos(e.value);
  else v = typeof e.value === 'string' && e.tagName !== 'TEXTAREA' ? e.value.trim() : e.value;
  gravarCaminho(p, k, v);
 }
 if (typeof moduloAtivo === 'function' && moduloAtivo('tamanhos')) { const ts = regrasCardapio.tamanhosDe(p, true); if (ts.length) { const t = ts.find(x => x.sigla === p.tamanhoPadrao) ?? ts[0]; p.tamanhoPadrao = t.sigla; p.precoVarejo = t.preco; } else p.tamanhoPadrao = ''; }
 return p;
}
function aplicarModo() {
 const ver = jp.modo === 'ver';
 for (const e of dlgProd.querySelectorAll('.painel input, .painel select, .painel textarea, .painel button')) {
  if (e.hasAttribute('data-sempre')) { e.disabled = !(jp.orig && !jp.novo); continue; }
  e.disabled = ver;
 }
 campoEl('codigo').disabled = false; campoEl('codigo').readOnly = true;
 if (!ver) {
  const gAdd = el('gAdd'); if (gAdd) gAdd.disabled = !!jp.galeriaErro || jp.imgs.length >= 8;
  if (!unidadeFracionavel(jp.edit.unidadeId)) { /* quantidade inteira é conferida ao salvar */ }
 }
 const existe = !!jp.orig;
 el('jpNovo').disabled = jp.modo !== 'ver';
 el('jpAlterar').disabled = !(jp.modo === 'ver' && existe);
 el('jpExcluir').disabled = !(jp.modo === 'ver' && existe && pode('excluir'));
 el('jpSalvar').disabled = jp.modo !== 'editar';
 el('jpCancelar').disabled = jp.modo !== 'editar';
 el('jpEtiqueta').disabled = !existe;
 dlgProd.dataset.modo = jp.modo;
}
function atualizarCardapio() {
 const tam = typeof moduloAtivo === 'function' && moduloAtivo('tamanhos'), hh = typeof moduloAtivo === 'function' && moduloAtivo('happyHour');
 el('aba-cardapio').hidden = !tam && !hh; el('jpBlocoTam').hidden = !tam; el('jpBlocoHH').hidden = !hh; el('jpBlocoDias').hidden = !hh;
 el('aba-cardapio').textContent = tam && hh ? 'Tamanhos e happy hour' : tam ? 'Tamanhos' : 'Happy hour e dias';
 const modo = campoEl('hh.modo').value || 'pct', ativo = campoEl('hh.ativo').checked;
 campoEl('hh.pct').closest('label').hidden = modo !== 'pct'; campoEl('hh.preco').closest('label').hidden = modo !== 'preco';
 for (const e of el('jpBlocoHH').querySelectorAll('.g4, .g7, p')) e.style.opacity = ativo ? '' : '.45';
}
function atualizarCondicionais() {
 const f = campoEl('flags.fracionado').checked, b = campoEl('flags.balanca').checked;
 campoEl('fracionamentoId').closest('label').hidden = !f;
 campoEl('balancaCodigo').closest('label').hidden = !b;
 el('condicionais').hidden = !f && !b;
}
function atualizarInfo() {
 const p = jp.edit, un = rotuloRef('unidades', p.unidadeId, 'sigla');
 el('jpEstoqueInfo').textContent = jp.orig ? `Estoque atual: ${fmtNum(p.estoque, unidadeFracionavel(p.unidadeId) ? 3 : 0)} ${un}` : 'O estoque pode ser ajustado depois de salvar.';
 const v = centavos(campoEl('precoVarejo').value), c = centavos(campoEl('custo').value);
 el('infoLucro').textContent = v > 0 && Number.isFinite(c) ? `Lucro sobre a venda (margem): ${fmtNum(((v - c) / v) * 100, 1)} %` : '';
}
function marcarSujo() { if (jp.modo === 'editar') jp.dirty = true; }
dlgProd.addEventListener('input', e => { if (e.target.dataset?.k || e.target.closest('.painel')) marcarSujo(); if (e.target.dataset?.k === 'observacoes') el('obsConta').textContent = `${e.target.value.length} / 2000`; });
dlgProd.addEventListener('change', e => {
 const k = e.target.dataset?.k;
 if (!k) return;
 const t = e.target.dataset.t;
 if (t === 'money' && e.target.value.trim()) { const c = centavos(e.target.value); if (Number.isFinite(c)) e.target.value = reais(c); }
 if (k === 'flags.fracionado' || k === 'flags.balanca') atualizarCondicionais();
 if (k.startsWith('hh.') || k.startsWith('tamanhos.')) atualizarCardapio();
 if (['precoVarejo', 'markup', 'custo'].includes(k)) recalcularPrecos(k);
 if (k === 'unidadeId') { jp.edit.unidadeId = e.target.value; atualizarInfo(); }
 atualizarInfo();
});
function recalcularPrecos(origem) {
 const c = centavos(campoEl('custo').value), m = numero(campoEl('markup').value), v = centavos(campoEl('precoVarejo').value);
 const poeVenda = () => { if (c > 0 && Number.isFinite(m) && m >= 0) campoEl('precoVarejo').value = reais(Math.round(c * (1 + m / 100))); };
 const poeMarkup = () => { if (c > 0 && v > 0 && Number.isFinite(c)) campoEl('markup').value = fmtNum(((v - c) / c) * 100); };
 if (origem === 'precoVarejo') { jp.ultimoPreco = 'venda'; poeMarkup(); }
 else if (origem === 'markup') { jp.ultimoPreco = 'markup'; poeVenda(); }
 else if (jp.ultimoPreco === 'markup' && m > 0) poeVenda(); else poeMarkup();
}

// ----- abas -----
function irParaAba(id) {
 jp.aba = id;
 for (const b of dlgProd.querySelectorAll('[data-aba-bt]')) { const on = b.dataset.abaBt === id; b.setAttribute('aria-selected', on); b.tabIndex = on ? 0 : -1; }
 for (const s of dlgProd.querySelectorAll('.painel')) s.hidden = s.dataset.aba !== id;
 el('jpCorpo').scrollTop = 0;
}
dlgProd.querySelector('.abas').addEventListener('click', e => { const b = e.target.closest('[data-aba-bt]'); if (b) irParaAba(b.dataset.abaBt); });
dlgProd.querySelector('.abas').addEventListener('keydown', e => {
 if (!['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return;
 const ids = abasProduto.map(a => a[0]), i = ids.indexOf(jp.aba);
 const n = e.key === 'Home' ? 0 : e.key === 'End' ? ids.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + ids.length) % ids.length;
 e.preventDefault(); irParaAba(ids[n]); el('aba-' + ids[n]).focus();
});

// ----- tabelas das abas -----
const botaoLinha = (acao, id, rotulo) => `<button type="button" class="lnk-acao" data-acao="${acao}" data-id="${esc(id)}" aria-label="${rotulo}" title="${rotulo}">${bi.excluir}</button>`;
function desenharSetores() {
 const nomes = new Map(tabela('setores').todos().map(s => [s.id, s.nome]));
 el('jpSetores').innerHTML = jp.edit.setores.map(id => `<tr><td>${esc(nomes.get(id) ?? '(setor removido)')}</td><td class="acoes">${botaoLinha('setor-del', id, 'Remover o setor')}</td></tr>`).join('') || '<tr><td colspan="2" class="muted">Nenhum setor. O produto não será enviado para produção.</td></tr>';
}
function desenharFornecedores() {
 const l = jp.edit.fornecedores;
 el('jpForn').innerHTML = l.map(f => `<tr><td>${esc(f.codigo)}</td><td>${esc(f.nome)}</td><td>${esc(f.chave)}</td><td>${dataBr(f.data)}</td><td class="num">${fmtNum(f.qtd, 3)}</td><td class="num">${brl(f.custo)}</td><td class="acoes">${f.novo ? botaoLinha('forn-del', f.id, 'Remover o lançamento') : ''}</td></tr>`).join('');
 el('jpFornVazio').hidden = l.length > 0;
}
function desenharCustos() {
 const de = el('cDe').value || '0000-01-01', ate = el('cAte').value || '9999-12-31';
 const l = jp.edit.custos.filter(c => c.data >= de && c.data <= ate).sort((a, b) => b.data.localeCompare(a.data));
 el('jpCustos').innerHTML = l.map(c => `<tr><td>${esc(c.descricao)}</td><td>${dataBr(c.data)}</td><td class="num">${brl(c.valor)}</td><td class="acoes">${botaoLinha('custo-del', c.id, 'Remover o custo')}</td></tr>`).join('');
 el('cVazio').hidden = l.length > 0;
 el('cTotal').textContent = l.length ? `Total do período: ${brl(l.reduce((s, c) => s + c.valor, 0))}` : '';
}
const custoComponente = id => porIdProduto(id)?.custo ?? 0;
function desenharComponentes() {
 const l = jp.edit.componentes, un = new Map(tabela('unidades').todos().map(u => [u.id, u.sigla]));
 el('jpComp').innerHTML = l.map(c => {
  const p = porIdProduto(c.produtoId), cu = p?.custo ?? 0;
  return `<tr><td>${esc(p?.codigo ?? '?')}</td><td>${esc(p?.descricao ?? '(produto removido)')}</td><td>${esc(un.get(p?.unidadeId) ?? '')}</td><td class="num"><input class="qtd-linha" data-comp="${esc(c.produtoId)}" value="${fmtNum(c.qtd, 3).replace(/,?0+$/, m => m.includes(',') ? '' : m)}" inputmode="decimal" aria-label="Quantidade"></td><td class="num">${brl(cu)}</td><td class="num">${brl(Math.round(cu * c.qtd))}</td><td class="acoes">${botaoLinha('comp-del', c.produtoId, 'Remover o componente')}</td></tr>`;
 }).join('');
 el('kVazio').hidden = l.length > 0;
 const total = l.reduce((s, c) => s + Math.round(custoComponente(c.produtoId) * c.qtd), 0);
 el('kTotal').textContent = l.length ? `Custo da receita: ${brl(total)}` : '';
 el('kUsarCusto').hidden = !l.length;
 aplicarModoLinhas();
}
function aplicarModoLinhas() { for (const e of dlgProd.querySelectorAll('#jpComp input, #jpComp button, #jpSetores button, #jpForn button, #jpCustos button, #jpGaleria button')) e.disabled = jp.modo === 'ver'; }
function desenharHistorico() {
 el('jpHist').innerHTML = jp.edit.historico.map(h => `<tr><td>${esc(dataHoraBr(h.em))}</td><td>${esc(h.usuario)}</td><td style="white-space:normal">${esc(h.texto)}</td></tr>`).join('');
 el('hVazio').hidden = jp.edit.historico.length > 0;
}
function desenharGaleria() {
 el('jpGaleria').innerHTML = jp.imgs.map((im, i) => `<figure class="foto"><img src="${im.dataUrl}" alt="${esc(im.nome)}">${i === 0 ? '<span class="selo">Principal</span>' : ''}<figcaption><span>${esc(im.nome)}</span><span>${i > 0 ? `<button type="button" class="lnk-acao" data-acao="foto-capa" data-id="${esc(im.id)}" title="Tornar principal" aria-label="Tornar principal">★</button>` : ''}${botaoLinha('foto-del', im.id, 'Remover a imagem')}</span></figcaption></figure>`).join('');
 el('gVazio').hidden = jp.imgs.length > 0;
 el('gInfo').textContent = jp.galeriaErro || `${jp.imgs.length} de 8 imagens. A primeira é a imagem principal.`;
 aplicarModoLinhas();
 if (jp.modo === 'editar') el('gAdd').disabled = !!jp.galeriaErro || jp.imgs.length >= 8;
}

// ----- ações dentro das tabelas -----
dlgProd.addEventListener('click', e => {
 const b = e.target.closest('[data-acao]');
 if (!b || jp.modo !== 'editar') return;
 const id = b.dataset.id, p = jp.edit;
 if (b.dataset.acao === 'setor-del') p.setores = p.setores.filter(x => x !== id), desenharSetores();
 if (b.dataset.acao === 'forn-del') { const l = p.fornecedores.find(x => x.id === id); if (l?.entrada) { p.estoque = Math.round((p.estoque - l.qtd) * 1000) / 1000; if (l.custoAnterior !== undefined) p.custo = l.custoAnterior; preencherCustoEstoque(); } p.fornecedores = p.fornecedores.filter(x => x.id !== id); desenharFornecedores(); }
 if (b.dataset.acao === 'custo-del') p.custos = p.custos.filter(x => x.id !== id), desenharCustos();
 if (b.dataset.acao === 'comp-del') p.componentes = p.componentes.filter(x => x.produtoId !== id), desenharComponentes();
 if (b.dataset.acao === 'foto-del') { const im = jp.imgs.find(x => x.id === id); if (im && !im.novo) jp.removidas.push(id); jp.imgs = jp.imgs.filter(x => x.id !== id); jp.galeriaMudou = true; desenharGaleria(); }
 if (b.dataset.acao === 'foto-capa') { const i = jp.imgs.findIndex(x => x.id === id); jp.imgs.unshift(...jp.imgs.splice(i, 1)); jp.galeriaMudou = true; desenharGaleria(); }
 marcarSujo(); atualizarInfo();
});
function preencherCustoEstoque() { campoEl('custo').value = jp.edit.custo ? reais(jp.edit.custo) : ''; atualizarInfo(); recalcularPrecos('custo'); }
dlgProd.addEventListener('change', e => {
 const c = e.target.dataset?.comp;
 if (c === undefined || jp.modo !== 'editar') return;
 const q = numero(e.target.value), item = jp.edit.componentes.find(x => x.produtoId === c);
 if (item && q > 0 && q <= 999999) item.qtd = q; else aviso('Informe uma quantidade maior que zero.', true);
 desenharComponentes(); marcarSujo();
});

// ----- botões “+” (cadastro rápido) e “↻” (gerar) -----
dlgProd.addEventListener('click', e => {
 const n = e.target.closest('[data-novo]');
 if (n && jp.modo === 'editar') {
  abrirFormCadastro(n.dataset.novo, null, r => {
   carregarOpcoes();
   if (n.dataset.alvo === '__setor') { if (!jp.edit.setores.includes(r.id)) jp.edit.setores.push(r.id); desenharSetores(); }
   else { campoEl(n.dataset.alvo).value = r.id; if (n.dataset.alvo === 'unidadeId') jp.edit.unidadeId = r.id; }
   marcarSujo(); atualizarInfo();
  });
 }
 const g = e.target.closest('[data-gerar]');
 if (g && jp.modo === 'editar') {
  if (g.dataset.gerar === 'barras') {
   const base = '2' + String(Number(jp.edit.codigo) || 0).padStart(11, '0').slice(-11);
   campoEl('barras').value = base + digitoGtin(base);
  } else campoEl('referencia').value = 'REF' + String(jp.edit.codigo).padStart(5, '0');
  marcarSujo();
 }
});
el('jpSetorAdd').onclick = () => { const v = el('selSetor').value; if (v && !jp.edit.setores.includes(v)) { jp.edit.setores.push(v); desenharSetores(); marcarSujo(); } };

// Consulta de NCM na BrasilAPI (precisa de internet; se falhar, o NCM continua digitável).
el('jpNcm').onclick = () => seguro('ncm', async () => {
 const ncm = soDigitos(campoEl('ncm').value);
 if (ncm.length !== 8) { aviso('Digite os 8 números do NCM para consultar.', true); return; }
 try {
  const r = await fetch('https://brasilapi.com.br/api/ncm/v1/' + ncm);
  if (!r.ok) throw new Error(r.status === 404 ? 'NCM não encontrado.' : 'Consulta indisponível.');
  const d = await r.json();
  campoEl('ncmDesc').value = String(d.descricao ?? '').slice(0, 200); marcarSujo(); aviso('NCM encontrado.'); if (typeof sugerirFiscalNoProduto === 'function') sugerirFiscalNoProduto();
 } catch (err) { aviso((err.message === 'Failed to fetch' ? 'Sem internet para consultar o NCM. Digite a descrição manualmente.' : err.message), true); }
});

// ----- fornecedores -----
const fornecedoresAtivos = () => tabela('pessoas').todos().filter(p => p.fornecedor !== false);
sugestoes(el('fCod'), t => { const n = norm(t.trim()); return fornecedoresAtivos().filter(p => !n || norm(p.codigo + ' ' + p.nome).includes(n)).map(p => ({id:p.id, rotulo:`${p.codigo} · ${p.nome}`, p})); },
 it => { jp.sugestaoForn = it.p; el('fCod').value = it.p.codigo; el('fNome').value = it.p.nome; });
el('fCod').addEventListener('input', () => { jp.sugestaoForn = null; el('fNome').value = ''; });
el('fCod').addEventListener('change', () => { const p = fornecedoresAtivos().find(x => x.codigo === el('fCod').value.trim()); if (p) { jp.sugestaoForn = p; el('fNome').value = p.nome; } });
el('fNovoForn').onclick = () => abrirFormCadastro('pessoas', null, r => { jp.sugestaoForn = r; el('fCod').value = r.codigo; el('fNome').value = r.nome; }, {fornecedor:true});
el('fLancar').onclick = () => seguro('fornecedores', () => {
 const erro = m => { el('fErro').textContent = m; return null; };
 el('fErro').textContent = '';
 const p = jp.edit, forn = jp.sugestaoForn, custo = el('fCusto').value.trim() ? centavos(el('fCusto').value) : 0, qtd = numero(el('fQtd').value), chave = soDigitos(el('fChave').value);
 if (!forn) return erro('Escolha um fornecedor pela lista, ou cadastre um novo.');
 if (!Number.isFinite(custo) || custo < 0) return erro('Informe um custo válido.');
 if (!(qtd > 0) || qtd > 999999) return erro('Informe a quantidade comprada (maior que zero).');
 if (!unidadeFracionavel(p.unidadeId) && !Number.isInteger(qtd)) return erro('Esta unidade não aceita quantidade fracionada.');
 if (el('fChave').value.trim() && !chaveNfeValida(chave)) return erro('A chave da NF-e é inválida. Confira os 44 números.');
 if (chave && p.fornecedores.some(f => f.chave === chave)) return erro('Esta chave de NF-e já foi lançada neste produto.');
 const entrada = el('fAtualiza').checked, linha = {id:novoId(), pessoaId:forn.id, codigo:forn.codigo, nome:forn.nome, chave, data:hoje(), qtd, custo, local:el('fLocal').value, novo:true, entrada, custoAnterior:p.custo};
 if (entrada) { p.estoque = Math.round((p.estoque + qtd) * 1000) / 1000; if (custo > 0) { p.custo = custo; preencherCustoEstoque(); } }
 p.fornecedores.unshift(linha); desenharFornecedores(); atualizarInfo(); marcarSujo();
 for (const id of ['fCod', 'fNome', 'fCusto', 'fQtd', 'fChave']) el(id).value = ''; jp.sugestaoForn = null; el('fCod').focus();
});

// ----- custos -----
el('cLancar').onclick = () => {
 const erro = m => { el('cErro').textContent = m; };
 el('cErro').textContent = '';
 const d = el('cDesc').value.trim().replace(/\s+/g, ' '), v = centavos(el('cValor').value), data = el('cData').value;
 if (!d) return erro('Informe a descrição do custo.');
 if (!Number.isFinite(v) || v <= 0) return erro('Informe um valor maior que zero.');
 if (!/^\d{4}-\d\d-\d\d$/.test(data)) return erro('Informe a data do custo.');
 jp.edit.custos.push({id:novoId(), descricao:d, valor:v, data});
 el('cDesc').value = ''; el('cValor').value = ''; el('cDesc').focus(); desenharCustos(); marcarSujo();
};
el('cPesq').onclick = desenharCustos;

// ----- componentes -----
let compEscolhido = null;
sugestoes(el('kBusca'), t => { const n = norm(t.trim()); return todosProdutos().filter(p => p.id !== jp.edit?.id && p.ativo && (!n || norm(p.codigo + ' ' + p.descricao + ' ' + p.barras).includes(n))).sort((a, b) => (a.tipo === 'componente' || a.tipo === 'insumo' ? 0 : 1) - (b.tipo === 'componente' || b.tipo === 'insumo' ? 0 : 1)).map(p => ({id:p.id, rotulo:`${p.codigo} · ${p.descricao} (${tipoRotulo(p.tipo)})`})); },
 it => { compEscolhido = it.id; el('kBusca').value = it.rotulo; });
el('kBusca').addEventListener('input', () => compEscolhido = null);
// Impede ciclos: A não pode conter B se B (direta ou indiretamente) contém A.
function geraCiclo(paiId, filhoId) {
 const mapa = new Map(todosProdutos().map(p => [p.id, p.componentes.map(c => c.produtoId)]));
 mapa.set(paiId, jp.edit.componentes.map(c => c.produtoId));
 const vistos = new Set(), pilha = [filhoId];
 while (pilha.length) { const x = pilha.pop(); if (x === paiId) return true; if (vistos.has(x)) continue; vistos.add(x); pilha.push(...(mapa.get(x) ?? [])); }
 return false;
}
el('kAdd').onclick = () => {
 const erro = m => { el('kErro').textContent = m; };
 el('kErro').textContent = '';
 const q = numero(el('kQtd').value);
 if (!compEscolhido) return erro('Escolha o componente na lista que aparece ao digitar.');
 if (!(q > 0) || q > 999999) return erro('Informe a quantidade do componente (maior que zero).');
 if (jp.edit.componentes.some(c => c.produtoId === compEscolhido)) return erro('Este componente já está na lista. Altere a quantidade na tabela.');
 if (geraCiclo(jp.edit.id, compEscolhido)) return erro('Este componente já usa este produto na própria composição. Isso criaria um ciclo.');
 jp.edit.componentes.push({produtoId:compEscolhido, qtd:q});
 compEscolhido = null; el('kBusca').value = ''; el('kQtd').value = '1'; el('kBusca').focus(); desenharComponentes(); marcarSujo();
};
el('kUsarCusto').onclick = () => {
 const total = jp.edit.componentes.reduce((s, c) => s + Math.round(custoComponente(c.produtoId) * c.qtd), 0);
 jp.edit.custo = total; campoEl('custo').value = total ? reais(total) : ''; recalcularPrecos('custo'); atualizarInfo(); marcarSujo(); aviso('Custo do produto atualizado com o custo da receita.');
};

// ----- galeria -----
async function reduzirImagem(arquivo) {
 if (!/^image\/(png|jpeg|webp)$/.test(arquivo.type)) throw new Error('Use imagens PNG, JPEG ou WebP.');
 if (arquivo.size > 10 * 1024 * 1024) throw new Error('A imagem tem mais de 10 MB.');
 const url = URL.createObjectURL(arquivo);
 try {
  const img = await new Promise((ok, falha) => { const i = new Image(); i.onload = () => ok(i); i.onerror = () => falha(new Error('Não foi possível ler a imagem.')); i.src = url; });
  const r = Math.min(1, 900 / Math.max(img.width, img.height)), c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(img.width * r)); c.height = Math.max(1, Math.round(img.height * r));
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL('image/jpeg', 0.82);
 } finally { URL.revokeObjectURL(url); }
}
el('gAdd').onclick = () => el('gArquivo').click();
el('gArquivo').onchange = e => seguro('galeria', async () => {
 const arquivos = [...e.target.files]; e.target.value = '';
 for (const a of arquivos) {
  if (jp.imgs.length >= 8) { aviso('O limite é de 8 imagens por produto.', true); break; }
  try { jp.imgs.push({id:novoId(), produtoId:jp.edit.id, nome:a.name.replace(/\.[^.]+$/, '').slice(0, 60), dataUrl:await reduzirImagem(a), novo:true}); jp.galeriaMudou = true; marcarSujo(); }
  catch (err) { aviso(err.message, true); }
 }
 desenharGaleria();
});

// ----- validação -----
function validarProduto(p) {
 const e = {}, outros = todosProdutos().filter(x => x.id !== p.id), vendavel = ['venda', 'servico'].includes(p.tipo);
 const dinheiro = (k, r) => { if (!Number.isSafeInteger(p[k]) || p[k] < 0 || p[k] > 9999999999) e[k] = `${r}: informe um valor válido.`; };
 const qtd = (k, r, max = 999999) => { if (!permitido(p[k], 0, max)) e[k] = `${r}: informe um número entre 0 e ${max}.`; };
 if (!p.codigo) e.codigo = 'O produto precisa de um código.';
 else if (outros.some(x => x.codigo === p.codigo) && !jp.novo) e.codigo = 'Este código já está em uso por outro produto.';
 if (!p.descricao) e.descricao = 'Informe a descrição.';
 if (p.barras && !gtinValido(p.barras)) e.barras = 'Código de barras inválido: confira os números (o dígito verificador não confere).';
 else if (p.barras && outros.some(x => x.barras === p.barras)) e.barras = 'Este código de barras já está em outro produto.';
 if (!p.unidadeId || !tabela('unidades').porId(p.unidadeId)) e.unidadeId = 'Escolha a unidade de medida.';
 for (const [k, r] of [['precoVarejo', 'Preço de varejo'], ['precoOferta', 'Preço de oferta'], ['precoAtacado', 'Preço de atacado'], ['preco3', 'Preço 3'], ['custo', 'Custo']]) dinheiro(k, r);
 if (!e.precoVarejo && vendavel && p.precoVarejo <= 0 && !p.flags.precoVariavel) e.precoVarejo = 'Informe o preço de varejo (ou marque “Preço variável”).';
 if (!e.precoOferta && p.precoOferta > 0 && p.precoOferta > p.precoVarejo) e.precoOferta = 'A oferta não pode ser maior que o preço de varejo.';
 if (p.ofertaIni && p.ofertaFim && p.ofertaIni > p.ofertaFim) e.ofertaFim = 'A data final da oferta é anterior à inicial.';
 if (!e.precoAtacado && p.precoAtacado > 0 && !(p.qtdAtacado > 0)) e.qtdAtacado = 'Informe a quantidade mínima do atacado.';
 if (!e.preco3 && p.preco3 > 0 && !(p.qtd3 > 0)) e.qtd3 = 'Informe a quantidade mínima do preço 3.';
 if (!Number.isFinite(p.markup) || p.markup < -100 || p.markup > 100000) e.markup = 'Markup inválido.';
 qtd('qtdAtacado', 'Quantidade do atacado'); qtd('qtd3', 'Quantidade do preço 3'); qtd('minimo', 'Estoque mínimo'); qtd('maximo', 'Estoque máximo');
 if (!e.maximo && p.maximo > 0 && p.maximo < p.minimo) e.maximo = 'O estoque máximo é menor que o mínimo.';
 if (!permitido(p.comissaoPct, 0, 100)) e.comissaoPct = 'A comissão vai de 0 a 100%.';
 if (!permitido(p.validadeDias, 0, 36500)) e.validadeDias = 'Informe os dias de validade (0 se não tem).';
 for (const [k, r] of [['peso', 'Peso'], ['altura', 'Altura'], ['largura', 'Largura'], ['profundidade', 'Profundidade']]) qtd(k, r, 99999);
 if (p.ncm && !/^\d{8}$/.test(p.ncm)) e.ncm = 'O NCM tem 8 números.';
 if (p.cest && !/^\d{7}$/.test(p.cest)) e.cest = 'O CEST tem 7 números.';
 if (p.cfop && !/^\d{4}$/.test(p.cfop)) e.cfop = 'O CFOP tem 4 números.';
 if (!permitido(p.agregacao, 0, 999)) e.agregacao = 'Informe de 0 a 999%.';
 if (p.flags.balanca && !(p.balancaCodigo > 0)) e.balancaCodigo = 'Informe o código do produto na balança.';
 else if (p.flags.balanca && outros.some(x => x.flags.balanca && x.balancaCodigo === p.balancaCodigo)) e.balancaCodigo = 'Este código de balança já está em outro produto.';
 if (!permitido(p.preparoMin, 0, 9999)) e.preparoMin = 'Informe os minutos de preparo.';
 if (p.flags.estoqueComposto && !p.componentes.length) e.componentes = 'O estoque composto precisa de pelo menos um componente. Cadastre na aba Componentes.';
 if (p.componentes.some(c => geraCiclo(p.id, c.produtoId))) e.componentes = 'A composição tem um ciclo (um componente usa este produto).';
 if (p.observacoes.length > 2000) e.observacoes = 'As observações passam de 2000 caracteres.';
 if (typeof moduloAtivo === 'function' && moduloAtivo('tamanhos')) for (const [sg] of regrasCardapio.TAMANHOS) { const v = p.tamanhos?.[sg]?.preco ?? 0; if (!Number.isSafeInteger(v) || v < 0 || v > 9999999999) e[`tamanhos.${sg}.preco`] = 'Preço inválido.'; }
 if (typeof moduloAtivo === 'function' && moduloAtivo('happyHour')) {
  const h = p.hh, R = regrasCardapio;
  if (h.ativo) {
   if (h.modo === 'pct' && !(h.pct > 0 && h.pct < 100)) e['hh.pct'] = 'Informe o desconto (de 1 a 99%).';
   if (h.modo === 'preco' && !(h.preco > 0)) e['hh.preco'] = 'Informe o preço do happy hour.';
   if (h.modo === 'preco' && R.tamanhosDe(p, moduloAtivo('tamanhos')).length) e['hh.modo'] = 'Produto com tamanhos: use desconto em %.';
   if (h.modo === 'preco' && h.preco >= p.precoVarejo && p.precoVarejo > 0) e['hh.preco'] = 'O preço do happy hour precisa ser menor que o de varejo.';
   if (R.minutos(h.ini) === null) e['hh.ini'] = 'Informe a hora de início.'; if (R.minutos(h.fim) === null) e['hh.fim'] = 'Informe a hora do fim.';
   if (!R.DIAS.some((_, i) => h['d' + i])) e.hh = 'Marque pelo menos um dia do happy hour.';
   else if (!R.CANAIS.some(([k]) => h[k])) e.hh = 'Marque onde o happy hour vale (balcão, mesa, comanda ou delivery).';
  }
  if (!R.DIAS.some((_, i) => p.diasVenda['d' + i])) e.diasVenda = 'Marque pelo menos um dia de venda.';
 }
 return e;
}
function mostrarErros(erros) {
 const abasComErro = new Set();
 orientar('produto', Object.values(erros), false);
 for (const s of dlgProd.querySelectorAll('[data-e]')) { const m = erros[s.dataset.e]; s.textContent = m ?? ''; if (m) abasComErro.add(s.closest('.painel')?.dataset.aba); }
 for (const i of dlgProd.querySelectorAll('[data-k]')) i.setAttribute('aria-invalid', erros[i.dataset.k] ? 'true' : 'false');
 for (const b of dlgProd.querySelectorAll('[data-aba-bt]')) b.classList.toggle('tem-erro', abasComErro.has(b.dataset.abaBt));
 return abasComErro;
}

// ----- salvar, cancelar, fechar -----
const rastreados = [['precoVarejo', 'Preço de varejo', 'm'], ['precoAtacado', 'Preço de atacado', 'm'], ['preco3', 'Preço 3', 'm'], ['precoOferta', 'Preço de oferta', 'm'], ['custo', 'Custo', 'm'], ['descricao', 'Descrição', 't'], ['ativo', 'Situação', 'b'], ['tipo', 'Tipo', 't']];
function registrarMudancas(novo, antigo) {
 if (!antigo) { anotar(novo, 'Produto cadastrado.'); }
 else for (const [k, r, t] of rastreados) {
  if (novo[k] === antigo[k]) continue;
  const f = v => t === 'm' ? brl(v) : t === 'b' ? (v ? 'Ativo' : 'Inativo') : String(v);
  anotar(novo, `${r}: ${f(antigo[k])} → ${f(novo[k])}`);
 }
 for (const f of novo.fornecedores.filter(x => x.novo)) anotar(novo, `Compra de ${fmtNum(f.qtd, 3)} de ${f.nome}${f.custo ? ' a ' + brl(f.custo) : ''}${f.entrada ? ' (entrou no estoque)' : ''}${f.chave ? ' · NF-e ' + f.chave : ''}.`);
}
async function salvarProduto() {
 await seguro('produto', async () => {
  if (jp.modo !== 'editar') return;
  const p = coletar();
  if (jp.novo && todosProdutos().some(x => x.codigo === p.codigo)) { p.codigo = proximoCodigo(); campoEl('codigo').value = p.codigo; }
  const erros = validarProduto(p), abasErro = mostrarErros(erros);
  if (Object.keys(erros).length) {
   const primeira = abasProduto.map(a => a[0]).find(a => abasErro.has(a));
   if (primeira) irParaAba(primeira);
   const k = Object.keys(erros).find(x => dlgProd.querySelector(`[data-k="${x}"]`) && dlgProd.querySelector(`[data-k="${x}"]`).closest('.painel')?.dataset.aba === primeira) ?? Object.keys(erros)[0];
   dlgProd.querySelector(`[data-k="${k}"]`)?.focus();
   aviso(`Revise ${Object.keys(erros).length} campo(s) destacado(s).`, true);
   return;
  }
  registrarMudancas(p, jp.orig);
  const salvo = normalizarProduto(tabProdutos.salvar({...p, fornecedores:p.fornecedores.map(f => ({...f, novo:false}))}));
  try {
   if (jp.galeriaMudou) {
    for (const id of jp.removidas) await bancoImagens.apagar(id);
    for (const [i, im] of jp.imgs.entries()) await bancoImagens.gravar({id:im.id, produtoId:salvo.id, nome:im.nome, dataUrl:im.dataUrl, ordem:i});
    jp.imgs = jp.imgs.map(i => ({...i, novo:false})); jp.removidas = []; jp.galeriaMudou = false;
   }
  } catch (err) { logErros.gravar('galeria', err.message, err.stack); aviso('O produto foi salvo, mas as imagens não puderam ser gravadas.', true); }
  jp.edit = clonar(salvo); jp.orig = clonar(salvo); jp.novo = false; jp.dirty = false; jp.modo = 'ver';
  mostrarErros({}); preencher(); aviso('Produto salvo.');
  jp.aoMudar?.(salvo.id);
 });
}
async function cancelarEdicao() {
 if (jp.modo !== 'editar') return;
 if (jp.dirty && !(await confirmar('Descartar as alterações feitas neste produto?', {titulo:'Descartar alterações', ok:'Descartar', perigo:true}))) return;
 if (!jp.orig) { dlgProd.close(); return; }
 jp.edit = clonar(jp.orig); jp.dirty = false; jp.modo = 'ver'; jp.imgs = await carregarImagens(jp.orig.id); jp.removidas = []; jp.galeriaMudou = false;
 mostrarErros({}); preencher();
}
async function pedirFechar() {
 if (jp.modo === 'editar' && jp.dirty && !(await confirmar('Há alterações não salvas neste produto. Fechar mesmo assim?', {titulo:'Fechar sem salvar', ok:'Fechar sem salvar', perigo:true}))) return;
 dlgProd.close();
}
dlgProd.addEventListener('cancel', e => { e.preventDefault(); seguro('produto', pedirFechar); });
dlgProd.addEventListener('close', () => { jp.aoMudar?.(jp.orig?.id); });
dlgProd.onF10 = salvarProduto;
el('jpSalvar').onclick = salvarProduto;
el('jpCancelar').onclick = () => seguro('produto', cancelarEdicao);
el('jpFechar').onclick = () => seguro('produto', pedirFechar);
el('jpAlterar').onclick = () => { if (jp.orig) { jp.modo = 'editar'; aplicarModo(); desenharGaleria(); aplicarModoLinhas(); campoEl('descricao').focus(); } };
el('jpNovo').onclick = () => abrirProduto(null, {novo:true, tipo:jp.edit?.tipo, aoMudar:jp.aoMudar});
el('jpExcluir').onclick = () => seguro('produto', async () => { if (jp.orig && await excluirProduto(jp.orig.id)) { jp.orig = null; dlgProd.close(); } });
el('jpEtiqueta').onclick = () => seguro('etiqueta', () => { if (jp.orig) abrirEtiquetas(porIdProduto(jp.orig.id)); });
el('jpAjuste').onclick = () => { if (!jp.orig) return; abrirAjusteEstoque(jp.orig.id, p => {
 for (const o of [jp.edit, jp.orig]) { o.estoque = p.estoque; o.historico = clonar(p.historico); }
 desenharHistorico(); atualizarInfo(); jp.aoMudar?.(p.id);
}); };

async function carregarImagens(id) {
 try { jp.galeriaErro = ''; return (await bancoImagens.porProduto(id)).sort((a, b) => a.ordem - b.ordem).map(i => ({...i, novo:false})); }
 catch (err) { jp.galeriaErro = 'A galeria não está disponível neste navegador.'; logErros.gravar('galeria', err.message, err.stack); return []; }
}

// ----- abrir -----
async function abrirProduto(id, {novo = false, tipo = 'venda', aoMudar = null} = {}) {
 await seguro('produto', async () => {
  let p;
  if (id) { p = porIdProduto(id); if (!p) throw new Error('Produto não encontrado. A lista será atualizada.'); }
  else {
   p = normalizarProduto({}); p.id = novoId(); p.codigo = proximoCodigo(); p.tipo = !tipo || tipo === 'todos' ? 'venda' : tipo;
   const un = tabela('unidades').porId('u-un') ?? tabela('unidades').todos()[0]; p.unidadeId = un?.id ?? '';
   const loc = tabela('locaisEstoque').todos()[0];
   p.canais = {salao:true, delivery:true, totem:true};
  }
  if (typeof iniciarFiscalProduto === 'function') iniciarFiscalProduto(p, !id);
  jp.aoMudar = aoMudar; jp.edit = clonar(p); jp.orig = id ? clonar(p) : null; jp.novo = !id; jp.dirty = false; jp.modo = id ? 'ver' : 'editar'; jp.ultimoPreco = 'venda';
  jp.imgs = id ? await carregarImagens(id) : []; jp.removidas = []; jp.galeriaMudou = false; if (!id) jp.galeriaErro = '';
  jp.sugestaoForn = null; compEscolhido = null;
  for (const i of ['fCod', 'fNome', 'fCusto', 'fQtd', 'fChave', 'cDesc', 'cValor', 'kBusca']) el(i).value = '';
  el('fErro').textContent = ''; el('cErro').textContent = ''; el('kErro').textContent = ''; el('kQtd').value = '1';
  el('cData').value = hoje(); el('cDe').value = somaDias(hoje(), -365); el('cAte').value = hoje();
  carregarOpcoes(); preencher(); mostrarErros({}); irParaAba('geral');
  if (!dlgProd.open) abrirDialogo(dlgProd);
  jp.dirty = false;
  (id ? el('jpAlterar') : campoEl('descricao')).focus();
 });
}

// ---------- dados pelo código de barras (mesma busca no cadastro de produto e na entrada de nota) ----------
// 2K Service › /gtin: Cosmos (com token, traz NCM) ou Open Food Facts (gratuito). A pessoa vê a prévia e escolhe o que usar.
async function consultarGtin(gtin) {
 gtin = soDigitos(gtin); if (!gtin || !gtinValido(gtin)) throw new ErroOperacao('Código de barras inválido para a busca.', 'Confira os números: a busca só funciona com EAN/GTIN válido (8, 12, 13 ou 14 dígitos).');
 const r = await svcChamar('/gtin/' + gtin, {tempoMs:25000}); if (!r?.ok) throw new ErroOperacao(r?.erro || 'Código de barras não encontrado.', 'Sem o produto na base, preencha o cadastro à mão.');
 return r;
}
function marcaPorNome(nome) {
 nome = String(nome || '').trim().slice(0, 60); if (!nome) return '';
 const t = tabela('marcas'), ja = t.todos().find(m => norm(m.nome) === norm(nome)); return (ja ?? t.salvar({nome, ativo:true})).id;
}
// Prévia dos dados encontrados; resolve com {descricao?, ncm?, marca?, imagem?} só do que foi marcado, ou null.
function escolherDadosGtin(r, atual = {}) {
 return new Promise(ok => {
  const d = document.createElement('dialog'); d.className = 'medio';
  const item = (k, rot, val, marcar) => val ? `<label class="chave"><input type="checkbox" data-usar="${k}" ${marcar ? 'checked' : ''}><span class="trilho"></span><span><b>${rot}:</b> ${esc(val)}${atual[k] && atual[k] !== val ? ` <small class="muted">(hoje: ${esc(atual[k])})</small>` : ''}</span></label>` : '';
  d.innerHTML = `<form method="dialog"><h2>Produto encontrado pelo código de barras</h2><p class="muted">Fonte: ${esc(r.fonte || '2K Service')} · ${esc(r.gtin)}. Marque o que quer usar no cadastro.</p>
   <div class="gtin-previa">${r.imagem ? `<img src="${esc(r.imagem)}" alt="Foto do produto">` : '<div class="muted">Sem foto na base.</div>'}<div class="campos">
   ${r.imagem ? `<label class="chave"><input type="checkbox" data-usar="imagem" ${atual.temFoto ? '' : 'checked'}><span class="trilho"></span><span><b>Usar a foto</b>${atual.temFoto ? ' <small class="muted">(o produto já tem foto: entra como mais uma)</small>' : ''}</span></label>` : ''}
   ${item('descricao', 'Descrição', r.descricao, !atual.descricao)}${item('ncm', 'NCM', r.ncm, !atual.ncm)}${item('marca', 'Marca', r.marca, !atual.marca)}</div></div>
   <div class="rodape-dlg"><button value="nao">Não usar</button><button class="primario" value="sim">Usar no cadastro</button></div></form>`;
  document.body.append(d); abrirDialogo(d);
  d.addEventListener('close', () => { const sim = d.returnValue === 'sim', o = {}; if (sim) for (const c of d.querySelectorAll('[data-usar]:checked')) o[c.dataset.usar] = r[c.dataset.usar]; d.remove(); ok(sim ? o : null); });
 });
}
dlgProd.addEventListener('click', e => {
 if (!e.target.closest('[data-gtin]') || jp.modo !== 'editar') return;
 seguro('gtin-produto', async () => {
  const b = e.target.closest('[data-gtin]'); b.disabled = true;
  try {
   const r = await consultarGtin(campoEl('barras').value), marcaAtual = rotuloRef('marcas', campoEl('marcaId').value, 'nome');
   const u = await escolherDadosGtin(r, {descricao:campoEl('descricao').value.trim(), ncm:campoEl('ncm').value.trim(), marca:marcaAtual, temFoto:jp.imgs.length > 0}); if (!u) return;
   if (u.descricao) campoEl('descricao').value = u.descricao.slice(0, 120).toUpperCase();
   if (u.ncm) campoEl('ncm').value = u.ncm;
   if (u.marca) { const id = marcaPorNome(u.marca); carregarOpcoes(); campoEl('marcaId').value = id; }
   if (u.imagem && jp.imgs.length < 8) { jp.imgs.push({id:novoId(), produtoId:jp.edit.id, nome:(u.descricao || r.descricao || 'Foto').slice(0, 60), dataUrl:u.imagem, novo:true}); jp.galeriaMudou = true; desenharGaleria(); }
   marcarSujo(); atualizarInfo(); aviso('Dados do código de barras aplicados. Confira e salve o produto.');
  } finally { b.disabled = false; }
 });
});
