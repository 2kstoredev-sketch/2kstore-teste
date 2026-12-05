'use strict';
// Tributação padrão do produto (pelo regime da loja e pelo NCM) e ajustes em massa de tributação e de preço.
// Tudo é SUGESTÃO editável: o usuário pode mudar em qualquer produto. As regras por NCM abaixo são um ponto de partida comum;
// substituição tributária, monofásico e cesta básica variam por estado e mudam por lei, então a tela sempre pede conferência com o contador.

// ---------- regras por NCM (prefixos) ----------
const NCM_REGRAS = {
 st:['2201', '2202', '2203', '2204', '2205', '2206', '2208', '21069010', '2105', '2402', '2523', '3208', '3209', '3303', '3304', '3305', '3307', '3401', '4011', '8539'], // possível ICMS-ST na revenda
 mono:['2201', '2202', '2203', '21069010', '2710', '3003', '3004', '3303', '3304', '3305', '3307', '4011', '4013'], // PIS/COFINS monofásico (revenda)
 cesta:['0401', '0402', '0713', '0901', '1006', '1101', '1507', '1701', '0201', '0202', '0203', '0206', '0207', '0210'] // alíquota zero de PIS/COFINS e, em vários estados, ICMS isento
};
const casaNcm = (ncm, lista) => lista.some(p => ncm.startsWith(p));

// ---------- garante os registros usados (se o cliente apagou, recria) ----------
function garantirEstadual(codigo) {
 const T = tabela('tribEstadual'); let r = T.todos().find(x => x.codigo === codigo);
 if (!r) r = T.salvar({ativo:true, id:'e-' + codigo, codigo, nome:(codigo.length === 3 ? 'CSOSN ' : 'CST ') + codigo, aliquota:0, cfop:''});
 const aliq = numero(String(fiscalLoja().icmsAliq ?? '').trim());
 if (['00', '10', '20'].includes(codigo) && Number.isFinite(aliq) && aliq > 0 && !(r.aliquota > 0)) r = T.salvar({id:r.id, aliquota:aliq});
 return r;
}
function garantirFederal(imposto, codigo) {
 const T = tabela('tribFederal'); return T.todos().find(x => x.imposto === imposto && x.codigo === codigo) ?? T.salvar({ativo:true, id:`f-${imposto.toLowerCase()}-${codigo}`, imposto, codigo, nome:'CST ' + codigo, aliquota:0});
}
function garantirReforma() {
 const T = tabela('reforma'); return T.todos().find(x => x.cClassTrib === '000001') ?? T.salvar({id:'reforma-000001', ativo:true, nome:'Tributação integral (CST 000 · 000001)', cst:'000', cClassTrib:'000001', aliqCbs:0, aliqIbs:0, aliqIs:0});
}

// ---------- sugestão ----------
function padraoFiscal(ncm = '') {
 const l = fiscalLoja(), ri = regimeInfo(l), n = soDigitos(ncm), tem = n.length === 8;
 const st = tem && casaNcm(n, NCM_REGRAS.st), mono = tem && casaNcm(n, NCM_REGRAS.mono), cesta = tem && casaNcm(n, NCM_REGRAS.cesta);
 const icms = ri.csosn ? (st ? '500' : '102') : (st ? '60' : cesta ? '40' : '00');
 const pc = ri.csosn ? '49' : mono ? '04' : cesta ? '06' : '01';
 const notas = [`regime ${l.regime ?? 'Simples Nacional'}`]; if (st) notas.push('NCM com possível substituição tributária'); if (mono) notas.push('NCM com possível PIS/COFINS monofásico'); if (cesta) notas.push('NCM com possível alíquota zero (cesta básica)');
 return {estadualId:garantirEstadual(icms).id, pisId:garantirFederal('PIS', pc).id, cofinsId:garantirFederal('COFINS', pc).id, reformaId:garantirReforma().id, cfop:st ? '5405' : '5102', origem:'0',
  texto:`${ri.csosn ? 'CSOSN' : 'CST'} ${icms} · PIS/COFINS ${pc} · CFOP ${st ? '5405' : '5102'} (${notas.join('; ')})`};
}
const CAMPOS_FISCAIS = ['estadualId', 'pisId', 'cofinsId', 'reformaId', 'cfop'];
let ultimaSugestao = null;
// Produto novo já nasce com a tributação do regime; produto existente só é completado onde está vazio.
function iniciarFiscalProduto(p, novo) {
 ultimaSugestao = null;
 if (!novo) return;
 try { const s = padraoFiscal(''); for (const k of CAMPOS_FISCAIS) p[k] = s[k]; p.origem = s.origem; ultimaSugestao = s; } catch { /* o produto abre sem sugestão */ }
}
// Ao digitar o NCM (8 números), preenche o que ainda está vazio ou o que foi sugerido antes; o que o usuário escolheu à mão fica como está.
function sugerirFiscalNoProduto() {
 if (jp.modo !== 'editar') return;
 coletar(); const p = jp.edit, ncm = soDigitos(p.ncm); if (ncm.length !== 8) return;
 const s = padraoFiscal(ncm); let mudou = 0;
 for (const k of CAMPOS_FISCAIS) if (p[k] !== s[k] && (!p[k] || (ultimaSugestao && p[k] === ultimaSugestao[k]))) { p[k] = s[k]; mudou++; }
 ultimaSugestao = s;
 if (mudou) { preencher(); marcarSujo(); aviso('Tributação sugerida: ' + s.texto + '. Confira e altere se este produto for diferente.'); }
}
dlgProd.querySelector('[data-k="ncm"]')?.addEventListener('change', () => seguro('ncm-fiscal', sugerirFiscalNoProduto));

// ---------- tela de ajustes em massa ----------
const emMassa = {cat:'', setor:'', tipo:'venda', texto:'', ativos:true, aba:'preco', fora:new Set(), preco:{alvo:'varejo', modo:'pct', valor:'10', arred:'nenhum'}, trib:{modo:'padrao', sobrescrever:false, estadualId:'', pisId:'', cofinsId:'', reformaId:'', cfop:'', origem:''}};
function selecionadosEmMassa() {
 const e = emMassa, t = norm(e.texto.trim());
 return todosProdutos().filter(p => (!e.ativos || p.ativo) && (e.tipo === 'todos' || p.tipo !== 'insumo') && (e.cat === '' || (e.cat === '__sem' ? !p.categoriaId : p.categoriaId === e.cat)) && (e.setor === '' || p.setores.includes(e.setor)) && (!t || norm(`${p.codigo} ${p.descricao} ${p.barras}`).includes(t)))
  .sort((a, b) => a.descricao.localeCompare(b.descricao, 'pt-BR'));
}
function arredondar(c, modo) {
 if (modo === '90' || modo === '99') { const f = Number(modo); return Math.max(f, Math.round((c - f) / 100) * 100 + f); }
 if (modo === 'inteiro') return Math.round(c / 100) * 100;
 if (modo === '05') return Math.round(c / 5) * 5;
 return Math.round(c);
}
function novoPrecoEmMassa(p, alvo, cfg) {
 const base = alvo === 'atacado' ? p.precoAtacado : p.precoVarejo, v = cfg.modo === 'soma' || cfg.modo === 'fixo' ? centavos(cfg.valor || '0') : numero(cfg.valor);
 if (!Number.isFinite(v)) return null;
 let n;
 if (cfg.modo === 'pct') n = base * (1 + v / 100); else if (cfg.modo === 'soma') n = base + v; else if (cfg.modo === 'fixo') n = v; else if (cfg.modo === 'markup') { if (!(p.custo > 0)) return null; n = p.custo * (1 + v / 100); } else return null;
 if (alvo === 'atacado' && !(base > 0) && cfg.modo !== 'fixo' && cfg.modo !== 'markup') return null;
 n = arredondar(n, cfg.arred); return n > 0 && Number.isFinite(n) ? n : null;
}
function calcularEmMassa() {
 const e = emMassa, lista = selecionadosEmMassa().filter(p => !e.fora.has(p.id));
 if (e.aba === 'preco') {
  const alvos = e.preco.alvo === 'ambos' ? ['varejo', 'atacado'] : [e.preco.alvo];
  return lista.map(p => { const mud = {}; for (const a of alvos) { const n = novoPrecoEmMassa(p, a, e.preco); if (n !== null && n !== (a === 'atacado' ? p.precoAtacado : p.precoVarejo)) mud[a === 'atacado' ? 'precoAtacado' : 'precoVarejo'] = n; } return {p, mud}; });
 }
 return lista.map(p => {
  const mud = {};
  if (e.trib.modo === 'padrao') { const n = soDigitos(p.ncm); if (n.length !== 8) return {p, mud, motivo:'sem NCM de 8 números'}; const s = padraoFiscal(n); for (const k of CAMPOS_FISCAIS) if (p[k] !== s[k] && (e.trib.sobrescrever || !p[k])) mud[k] = s[k]; if (!p.origem) mud.origem = s.origem; }
  else for (const k of [...CAMPOS_FISCAIS, 'origem']) if (e.trib[k] && p[k] !== e.trib[k]) mud[k] = e.trib[k];
  return {p, mud};
 });
}
const nomeTrib = (k, id) => k === 'estadualId' ? (tabela('tribEstadual').porId(id)?.codigo ?? '—') : k === 'pisId' || k === 'cofinsId' ? (tabela('tribFederal').porId(id)?.codigo ?? '—') : k === 'reformaId' ? (tabela('reforma').porId(id)?.cClassTrib ?? '—') : (id || '—');
function telaEmMassa() {
 const e = emMassa, cats = tabela('categorias').todos().filter(c => c.ativo !== false).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')), setores = tabela('setores').todos().filter(c => c.ativo !== false);
 const sel = (id, lista, atual, vazio) => `<select id="${id}">${vazio !== undefined ? `<option value="">${vazio}</option>` : ''}${lista.map(([v, r]) => `<option value="${esc(v)}" ${v === atual ? 'selected' : ''}>${esc(r)}</option>`).join('')}</select>`;
 const optT = (tab, rot) => [['', '(não mudar)'], ...tabela(tab).todos().sort((a, b) => String(a.codigo ?? a.nome).localeCompare(String(b.codigo ?? b.nome))).map(x => [x.id, rot(x)])];
 tela.innerHTML = cabecalho(ic.cubo, [['Produtos', '#produtos'], ['Ajustes em massa']]) + `<p class="muted">Escolha a categoria ou o setor, confira a lista e aplique. Nada é gravado antes de você confirmar, e cada produto alterado ganha uma anotação no histórico.</p>
 <div class="campos"><label>Categoria${sel('emCat', [['__sem', '(sem categoria)'], ...cats.map(c => [c.id, c.nome])], e.cat, 'Todas')}</label><label>Setor${sel('emSetor', setores.map(c => [c.id, c.nome]), e.setor, 'Todos')}</label>
 <label>Tipo${sel('emTipo', [['venda', 'Produtos de venda e componentes'], ['todos', 'Todos, inclusive insumos']], e.tipo)}</label><label>Pesquisar<input id="emTexto" value="${esc(e.texto)}" placeholder="nome, código ou barras" autocomplete="off"></label>
 <label class="chave"><input type="checkbox" id="emAtivos" ${e.ativos ? 'checked' : ''}><span class="trilho"></span>Somente ativos</label></div>
 <div class="abas" role="tablist"><button type="button" class="aba" data-aba="preco" aria-selected="${e.aba === 'preco'}">Reajuste de preço</button><button type="button" class="aba" data-aba="trib" aria-selected="${e.aba === 'trib'}">Tributação</button></div>
 <div id="emPainel" class="campos"></div><p class="muted" id="emResumo" role="status"></p>
 <div class="barra-ferramentas"><button class="btn-barra primario" id="emAplicar" type="button">${bi.salvar}<span>Aplicar nos produtos marcados</span></button><button class="btn-barra" id="emTodos" type="button"><span>Marcar ou desmarcar todos</span></button></div>
 <div class="tabela-area"><table><thead id="emCab"></thead><tbody id="emLinhas"></tbody></table><p class="vazio" id="emVazio" hidden>Nenhum produto com esses filtros.</p></div>`;
 const painel = () => {
  if (e.aba === 'preco') el('emPainel').innerHTML = `<label>Aplicar em${sel('pAlvo', [['varejo', 'Preço de venda'], ['atacado', 'Preço de atacado'], ['ambos', 'Os dois']], e.preco.alvo)}</label>
   <label>Como${sel('pModo', [['pct', 'Aumentar ou reduzir em % (use − para reduzir)'], ['soma', 'Somar ou subtrair um valor (R$)'], ['markup', 'Definir markup sobre o custo (%)'], ['fixo', 'Definir preço fixo (R$)']], e.preco.modo)}</label>
   <label>Valor<input id="pValor" inputmode="decimal" value="${esc(e.preco.valor)}"></label><label>Arredondar${sel('pArred', [['nenhum', 'Sem arredondar'], ['90', 'Terminar em ,90'], ['99', 'Terminar em ,99'], ['inteiro', 'Real inteiro'], ['05', 'De 5 em 5 centavos']], e.preco.arred)}</label>`;
  else el('emPainel').innerHTML = `<label>Modo${sel('tModo', [['padrao', 'Padrão do regime pelo NCM de cada produto'], ['manual', 'Definir manualmente (igual para todos)']], e.trib.modo)}</label>
   ${e.trib.modo === 'padrao' ? `<label class="chave"><input type="checkbox" id="tSobre" ${e.trib.sobrescrever ? 'checked' : ''}><span class="trilho"></span>Sobrescrever o que já está preenchido</label><p class="muted larga">Regime atual: ${esc(fiscalLoja().regime ?? 'Simples Nacional')}. Produtos sem NCM de 8 números ficam de fora. Substituição tributária, monofásico e cesta básica são sugestões por NCM: confira com o contador e com o seu estado.</p>`
   : `<label>ICMS${sel('tEst', optT('tribEstadual', x => `${x.codigo} · ${x.nome}`).slice(0, 80), e.trib.estadualId)}</label><label>PIS${sel('tPis', [['', '(não mudar)'], ...tabela('tribFederal').todos().filter(x => x.imposto === 'PIS').map(x => [x.id, `${x.codigo} · ${x.nome}`])], e.trib.pisId)}</label>
   <label>COFINS${sel('tCof', [['', '(não mudar)'], ...tabela('tribFederal').todos().filter(x => x.imposto === 'COFINS').map(x => [x.id, `${x.codigo} · ${x.nome}`])], e.trib.cofinsId)}</label><label>Reforma tributária${sel('tRef', optT('reforma', x => x.nome), e.trib.reformaId)}</label>
   <label>CFOP<input id="tCfop" maxlength="4" inputmode="numeric" value="${esc(e.trib.cfop)}" placeholder="não mudar"></label>`}`;
 };
 const lerPainel = () => {
  const v = id => el(id)?.value;
  if (e.aba === 'preco') Object.assign(e.preco, {alvo:v('pAlvo') ?? e.preco.alvo, modo:v('pModo') ?? e.preco.modo, valor:v('pValor') ?? e.preco.valor, arred:v('pArred') ?? e.preco.arred});
  else { e.trib.modo = v('tModo') ?? e.trib.modo; if (el('tSobre')) e.trib.sobrescrever = el('tSobre').checked; if (el('tEst')) Object.assign(e.trib, {estadualId:v('tEst'), pisId:v('tPis'), cofinsId:v('tCof'), reformaId:v('tRef'), cfop:soDigitos(v('tCfop'))}); }
 };
 const lista = () => {
  const r = calcularEmMassa(), nMud = r.filter(x => Object.keys(x.mud).length).length;
  el('emCab').innerHTML = e.aba === 'preco' ? '<tr><th></th><th>Código</th><th>Produto</th><th>Custo</th><th>Preço atual</th><th>Novo preço</th><th>Variação</th><th>Margem nova</th></tr>' : '<tr><th></th><th>Código</th><th>Produto</th><th>NCM</th><th>ICMS</th><th>PIS/COFINS</th><th>CFOP</th></tr>';
  el('emLinhas').innerHTML = r.slice(0, 600).map(({p, mud, motivo}) => {
   const marca = `<td><input type="checkbox" data-id="${p.id}" checked aria-label="Incluir ${esc(p.descricao)}"></td>`;
   if (e.aba === 'preco') { const novo = mud.precoVarejo ?? mud.precoAtacado, atual = mud.precoVarejo !== undefined ? p.precoVarejo : p.precoAtacado, abaixo = novo !== undefined && p.custo > 0 && novo < p.custo;
    return `<tr class="${abaixo ? 'abaixo' : ''}">${marca}<td>${esc(p.codigo)}</td><td>${esc(p.descricao)}</td><td>${brl(p.custo)}</td><td>${brl(p.precoVarejo)}${p.precoAtacado ? ' / ' + brl(p.precoAtacado) : ''}</td><td>${novo !== undefined ? '<b>' + brl(novo) + '</b>' : '—'}</td><td>${novo !== undefined && atual > 0 ? fmtNum((novo - atual) * 100 / atual, 1) + '%' : ''}</td><td>${novo !== undefined && novo > 0 && p.custo > 0 ? fmtNum((novo - p.custo) * 100 / novo, 1) + '%' : ''}</td></tr>`; }
   const d = k => mud[k] !== undefined ? `${nomeTrib(k, p[k])} → <b>${nomeTrib(k, mud[k])}</b>` : nomeTrib(k, p[k]);
   return `<tr>${marca}<td>${esc(p.codigo)}</td><td>${esc(p.descricao)}</td><td>${esc(p.ncm || '—')}</td><td>${motivo ? `<span class="erro">${motivo}</span>` : d('estadualId')}</td><td>${motivo ? '' : d('pisId') + ' / ' + d('cofinsId')}</td><td>${motivo ? '' : d('cfop')}</td></tr>`; }).join('');
  el('emLinhas').querySelectorAll('[data-id]').forEach(c => { c.checked = !e.fora.has(c.dataset.id); c.onchange = () => { c.checked ? e.fora.delete(c.dataset.id) : e.fora.add(c.dataset.id); lista(); }; });
  el('emVazio').hidden = r.length > 0;
  const abaixo = e.aba === 'preco' ? r.filter(x => { const n = x.mud.precoVarejo ?? x.mud.precoAtacado; return n !== undefined && x.p.custo > 0 && n < x.p.custo; }).length : 0;
  el('emResumo').textContent = `${selecionadosEmMassa().length} produto(s) no filtro · ${r.length} marcado(s) · ${nMud} seriam alterados${abaixo ? ` · ⚠ ${abaixo} ficariam abaixo do custo (em destaque)` : ''}${r.length > 600 ? ' · mostrando os 600 primeiros, mas a alteração vale para todos os marcados' : ''}.`;
 };
 const tudo = () => { lerPainel(); lista(); };
 const refiltrar = () => { e.cat = el('emCat').value; e.setor = el('emSetor').value; e.tipo = el('emTipo').value; e.texto = el('emTexto').value; e.ativos = el('emAtivos').checked; e.fora.clear(); lista(); };
 for (const id of ['emCat', 'emSetor', 'emTipo', 'emAtivos']) el(id).onchange = refiltrar; el('emTexto').oninput = refiltrar;
 tela.querySelectorAll('[data-aba]').forEach(b => b.onclick = () => { lerPainel(); e.aba = b.dataset.aba; tela.querySelectorAll('[data-aba]').forEach(x => x.setAttribute('aria-selected', x === b)); painel(); lista(); });
 el('emPainel').oninput = tudo; el('emPainel').onchange = ev => { lerPainel(); if (ev.target.id === 'tModo') painel(); lista(); };
 el('emTodos').onclick = () => { const todos = selecionadosEmMassa(); if (e.fora.size) e.fora.clear(); else todos.forEach(p => e.fora.add(p.id)); lista(); };
 el('emAplicar').onclick = () => seguro('em-massa', async () => {
  lerPainel(); const r = calcularEmMassa().filter(x => Object.keys(x.mud).length);
  if (!r.length) { aviso('Nada a alterar com esses filtros e regras.', true); return; }
  if (e.aba === 'preco' && !Number.isFinite(e.preco.modo === 'soma' || e.preco.modo === 'fixo' ? centavos(e.preco.valor || '0') : numero(e.preco.valor))) { aviso('Informe um valor válido, como 10 ou 5,50.', true); return; }
  const abaixo = r.filter(x => { const n = x.mud.precoVarejo ?? x.mud.precoAtacado; return n !== undefined && x.p.custo > 0 && n < x.p.custo; }).length;
  if (!(await confirmar(`Alterar ${r.length} produto(s)${abaixo ? `, sendo ${abaixo} com preço abaixo do custo` : ''}? Isto não pode ser desfeito em bloco; cada produto fica com uma anotação no histórico.`, {titulo:e.aba === 'preco' ? 'Reajustar preços' : 'Aplicar tributação', ok:'Aplicar', perigo:abaixo > 0}))) return;
  for (const {p, mud} of r) {
   const novo = {id:p.id, ...mud}, base = {...p, ...mud};
   if (e.aba === 'preco' && p.custo > 0 && mud.precoVarejo) novo.markup = Math.round(((mud.precoVarejo - p.custo) / p.custo) * 10000) / 100;
   const h = {historico:p.historico}; anotar(h, e.aba === 'preco' ? `Preço alterado em massa: ${Object.entries(mud).map(([k, v]) => `${k === 'precoAtacado' ? 'atacado' : 'venda'} ${brl(k === 'precoAtacado' ? p.precoAtacado : p.precoVarejo)} → ${brl(v)}`).join('; ')}.` : `Tributação alterada em massa (${e.trib.modo === 'padrao' ? 'padrão do regime pelo NCM' : 'manual'}).`);
   novo.historico = h.historico; void base; tabProdutos.salvar(novo);
  }
  aviso(`${r.length} produto(s) atualizado(s).`); painel(); lista();
 });
 painel(); lista(); definirBusca('Procurando algo?', () => {});
}

// ---------- entrada no menu Produtos ----------
const telaHubProdutosAntes = telaHubProdutos;
telaHubProdutos = function () {
 telaHubProdutosAntes();
 const g = el('grade'); if (g) g.insertAdjacentHTML('beforeend', `<a class="cartao" href="#produtos/em-massa" style="${estiloBloco(g.children.length)}" data-n="ajustes em massa reajuste de preco tributacao categoria"><span class="cartao-nome">Ajustes em massa</span>${ic.listagem}</a>`);
};
