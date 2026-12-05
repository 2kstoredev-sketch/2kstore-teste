'use strict';
// Cadastros auxiliares dos produtos (categorias, unidades, marcas, impostos...). Um mesmo motor desenha a lista e o formulário de todos.

const tipoProduto = [['venda','Venda'], ['componente','Componente'], ['insumo','Insumo (matéria-prima)'], ['consumo','Consumo interno'], ['servico','Serviço']];
const origemMercadoria = [
 ['0','0 · Nacional'], ['1','1 · Estrangeira, importação direta'], ['2','2 · Estrangeira, adquirida no mercado interno'],
 ['3','3 · Nacional, conteúdo de importação acima de 40% até 70%'], ['4','4 · Nacional, processos produtivos básicos'],
 ['5','5 · Nacional, conteúdo de importação até 40%'], ['6','6 · Estrangeira, importação direta, sem similar nacional'],
 ['7','7 · Estrangeira, mercado interno, sem similar nacional'], ['8','8 · Nacional, conteúdo de importação acima de 70%']
];

const cadastros = {
 categorias:{slug:'categorias', titulo:'Categorias', singular:'categoria', icone:'categorias', ordem:1,
  campos:[{n:'nome', r:'Nome', t:'texto', obrig:true, max:60, unico:true}, {n:'ordem', r:'Ordem no cardápio', t:'int', min:0, max:9999, padrao:0},
   {n:'cardapio', r:'Mostrar no cardápio digital', t:'chk', padrao:true}, {n:'mobile', r:'Disponível no KStore Mobile (garçom)', t:'chk', padrao:true}, {n:'ativo', r:'Ativa', t:'chk', padrao:true}],
  colunas:['nome', 'ordem', 'cardapio', 'ativo'], uso:p => p.categoriaId},
 unidades:{slug:'unidades-de-medidas', titulo:'Unidades de medidas', singular:'unidade de medida', icone:'unidades', ordem:2,
  campos:[{n:'sigla', r:'Sigla', t:'texto', obrig:true, max:6, unico:true, maiusculo:true}, {n:'nome', r:'Nome', t:'texto', obrig:true, max:40},
   {n:'fracionavel', r:'Aceita quantidade fracionada (ex.: 1,250 kg)', t:'chk', padrao:false}, {n:'ativo', r:'Ativa', t:'chk', padrao:true}],
  colunas:['sigla', 'nome', 'fracionavel', 'ativo'], uso:p => p.unidadeId},
 similares:{slug:'grupo-de-similares', titulo:'Grupo de similares', singular:'grupo de similares', icone:'similares', ordem:3,
  campos:[{n:'nome', r:'Nome do grupo', t:'texto', obrig:true, max:60, unico:true}, {n:'descricao', r:'Observação', t:'texto', max:120}],
  colunas:['nome', 'descricao'], uso:p => p.similarId},
 etiquetas:{slug:'etiquetas-de-produtos', titulo:'Etiquetas de produtos', singular:'modelo de etiqueta', icone:'etiquetas', ordem:4,
  campos:[{n:'nome', r:'Nome do modelo', t:'texto', obrig:true, max:60, unico:true}, {n:'largura', r:'Largura (mm)', t:'int', obrig:true, min:20, max:210, padrao:50},
   {n:'altura', r:'Altura (mm)', t:'int', obrig:true, min:15, max:297, padrao:30}, {n:'colunas', r:'Etiquetas por linha', t:'int', obrig:true, min:1, max:6, padrao:1},
   {n:'mDescricao', r:'Mostrar descrição', t:'chk', padrao:true}, {n:'mPreco', r:'Mostrar preço', t:'chk', padrao:true},
   {n:'mBarras', r:'Mostrar código de barras', t:'chk', padrao:true}, {n:'mCodigo', r:'Mostrar código do produto', t:'chk', padrao:false}],
  colunas:['nome', 'largura', 'altura', 'colunas']},
 tribEstadual:{slug:'impostos-estaduais', titulo:'Impostos estaduais', singular:'tributação estadual', icone:'impEstadual', ordem:5,
  campos:[{n:'codigo', r:'Código (CSOSN ou CST do ICMS)', t:'texto', obrig:true, max:4, unico:true}, {n:'nome', r:'Descrição', t:'texto', obrig:true, max:120},
   {n:'aliquota', r:'Alíquota de ICMS (%)', t:'num', min:0, max:100, padrao:0}, {n:'cfop', r:'CFOP sugerido', t:'texto', max:4, digitos:true}],
  colunas:['codigo', 'nome', 'aliquota'], uso:p => p.estadualId},
 tribFederal:{slug:'impostos-federais', titulo:'Impostos federais', singular:'tributação federal', icone:'impFederal', ordem:6,
  campos:[{n:'imposto', r:'Imposto', t:'sel', obrig:true, op:[['PIS','PIS'], ['COFINS','COFINS']], padrao:'PIS'}, {n:'codigo', r:'CST', t:'texto', obrig:true, max:2},
   {n:'nome', r:'Descrição', t:'texto', obrig:true, max:120}, {n:'aliquota', r:'Alíquota (%)', t:'num', min:0, max:100, padrao:0}],
  colunas:['imposto', 'codigo', 'nome', 'aliquota'], uso:p => [p.pisId, p.cofinsId]},
 reforma:{slug:'reforma-tributaria', titulo:'Reforma tributária', singular:'tributação da reforma', icone:'notas', ordem:7,
  campos:[{n:'nome', r:'Nome', t:'texto', obrig:true, max:80, unico:true}, {n:'cst', r:'CST do IBS/CBS', t:'texto', max:3, digitos:true}, {n:'cClassTrib', r:'Classificação tributária (cClassTrib)', t:'texto', max:6, digitos:true},
   {n:'aliqCbs', r:'Alíquota CBS (%)', t:'num', min:0, max:100, padrao:0}, {n:'aliqIbs', r:'Alíquota IBS (%)', t:'num', min:0, max:100, padrao:0}, {n:'aliqIs', r:'Alíquota do Imposto Seletivo (%)', t:'num', min:0, max:100, padrao:0}],
  colunas:['nome', 'cst', 'cClassTrib', 'aliqCbs', 'aliqIbs', 'aliqIs'], uso:p => p.reformaId,
  aviso:'As alíquotas da transição mudam por lei. Cadastre os valores informados pelo seu contador.'},
 localizacoes:{slug:'localizacao-produto', titulo:'Localização produto', singular:'localização', icone:'local', ordem:8,
  campos:[{n:'nome', r:'Localização (ex.: Corredor 3, Prateleira B)', t:'texto', obrig:true, max:60, unico:true}], colunas:['nome'], uso:p => p.localizacaoId},
 marcas:{slug:'marcas', titulo:'Marcas', singular:'marca', icone:'marcas', ordem:9,
  campos:[{n:'nome', r:'Nome da marca', t:'texto', obrig:true, max:60, unico:true}], colunas:['nome'], uso:p => p.marcaId},
 fracionamento:{slug:'grupos-de-fracionamento', titulo:'Grupos de fracionamento', singular:'grupo de fracionamento', icone:'fracionar', ordem:10,
  campos:[{n:'nome', r:'Nome (ex.: Pizzas, meio a meio)', t:'texto', obrig:true, max:60, unico:true},
   {n:'regra', r:'Preço do item fracionado', t:'sel', obrig:true, op:[['maior','Cobrar o maior valor'], ['media','Cobrar a média dos valores'], ['soma','Somar as frações proporcionais']], padrao:'maior'},
   {n:'maxFracoes', r:'Máximo de frações', t:'int', obrig:true, min:2, max:8, padrao:2}],
  colunas:['nome', 'regra', 'maxFracoes'], uso:p => p.fracionamentoId},
 setores:{slug:'setores-de-producao', titulo:'Setores de produção', singular:'setor de produção', icone:'setores', ordem:11, novo:true,
  campos:[{n:'nome', r:'Nome (ex.: Cozinha, Bar, Chapa)', t:'texto', obrig:true, max:40, unico:true}, {n:'impressora', r:'Impressora do setor (nome no cadastro de Impressoras, ou IP:porta; vazio = só KDS)', t:'texto', max:80},
   {n:'modelo', r:'Modelo da comanda de produção', t:'sel', obrig:true, op:[['padrao', 'Padrão'], ['tabela', 'Tabela QTDE | DESCRIÇÃO (como o KStore)'], ['grande', 'Letra grande (ler de longe)'], ['gigante', 'Letra gigante com destaques (quem usa óculos)'], ['faixa', 'Produto em faixa preta, letra grande (bem destacado)']], padrao:'padrao'}],
  colunas:['nome', 'impressora', 'modelo'], uso:p => p.setores ?? []},
 locaisEstoque:{slug:'locais-de-estoque', titulo:'Locais de estoque', singular:'local de estoque', icone:'estoque', ordem:12, novo:true,
  campos:[{n:'nome', r:'Nome (ex.: Venda, Depósito)', t:'texto', obrig:true, max:40, unico:true, maiusculo:true}], colunas:['nome']},
 // Cadastro rápido usado pelos fornecedores do produto, até o módulo Pessoas existir.
 pessoas:{slug:'pessoas', titulo:'Pessoas', singular:'pessoa', icone:'pessoas', oculto:true, autoCodigo:true,
  campos:[{n:'nome', r:'Nome ou razão social', t:'texto', obrig:true, max:120}, {n:'documento', r:'CPF ou CNPJ (opcional)', t:'texto', max:18},
   {n:'fornecedor', r:'É fornecedor', t:'chk', padrao:true}, {n:'cliente', r:'É cliente', t:'chk', padrao:false}], colunas:['codigo', 'nome']}
};
const cadastroPorSlug = slug => Object.keys(cadastros).find(k => cadastros[k].slug === slug);

// ---------- dados iniciais (só na primeira vez; se o cliente apagar, não volta) ----------
function semear() {
 const grava = (nome, lista) => { const t = tabela(nome); if (!armazem.existe(t.chave)) t.substituir(lista.map(x => ({ativo:true, ...x, criadoEm:new Date().toISOString(), versao:1}))); };
 grava('unidades', [['un','UN','Unidade',0], ['kg','KG','Quilograma',1], ['g','G','Grama',1], ['l','L','Litro',1], ['ml','ML','Mililitro',1], ['cx','CX','Caixa',0], ['pct','PCT','Pacote',0], ['fd','FD','Fardo',0], ['dz','DZ','Dúzia',0], ['pc','PC','Peça',0], ['m','M','Metro',1]]
  .map(([k, sigla, nome, f]) => ({id:'u-' + k, sigla, nome, fracionavel:!!f})));
 grava('tribEstadual', [['101','Tributada pelo Simples Nacional com permissão de crédito'], ['102','Tributada pelo Simples Nacional sem permissão de crédito'], ['103','Isenção do ICMS no Simples Nacional para faixa de receita bruta'],
  ['201','Simples Nacional com permissão de crédito e com cobrança do ICMS por substituição tributária'], ['202','Simples Nacional sem permissão de crédito e com cobrança do ICMS por substituição tributária'],
  ['203','Isenção do ICMS no Simples Nacional para faixa de receita bruta e com cobrança do ICMS por substituição tributária'], ['300','Imune'], ['400','Não tributada pelo Simples Nacional'],
  ['500','ICMS cobrado anteriormente por substituição tributária (substituído) ou por antecipação'], ['900','Outros']].map(([codigo, nome]) => ({id:'e-' + codigo, codigo, nome, aliquota:0, cfop:''})));
 const cst = [['01','Operação tributável com alíquota básica'], ['04','Operação tributável monofásica, revenda a alíquota zero'], ['06','Operação tributável a alíquota zero'], ['07','Operação isenta da contribuição'], ['08','Operação sem incidência da contribuição'], ['49','Outras operações de saída'], ['99','Outras operações']];
 grava('tribFederal', ['PIS', 'COFINS'].flatMap(imp => cst.map(([codigo, nome]) => ({id:`f-${imp.toLowerCase()}-${codigo}`, imposto:imp, codigo, nome, aliquota:0}))));
 grava('locaisEstoque', [{id:'l-venda', nome:'VENDA'}, {id:'l-deposito', nome:'DEPÓSITO'}]);
 if (typeof semearModulos === 'function') semearModulos();
 grava('etiquetas', [{id:'et-50x30', nome:'Etiqueta 50 x 30 mm', largura:50, altura:30, colunas:1, mDescricao:true, mPreco:true, mBarras:true, mCodigo:false}]);
}

// ---------- apoio ----------
const rotuloRef = (tab, id, campo = 'nome') => { const r = id ? tabela(tab).porId(id) : null; return r ? (campo === 'sigla' ? r.sigla : r[campo]) : ''; };
function opcoesDe(campo) {
 if (campo.op) return campo.op;
 return [];
}
function valorCelula(spec, campo, reg) {
 const v = reg[campo.n];
 if (campo.n === 'ativo') return `<span class="sel ${v === false ? 'off' : ''}">${v === false ? 'Inativo' : 'Ativo'}</span>`;
 if (campo.t === 'virtual') return campo.f(reg);
 if (campo.t === 'din') return brl(v);
 if (campo.t === 'chk') return v ? 'Sim' : 'Não';
 if (campo.t === 'sel') return esc((campo.op.find(o => o[0] === v) ?? [, v])[1]);
 if (campo.t === 'num') return fmtNum(v);
 if (campo.t === 'data') return esc(dataBr(v));
 return esc(v ?? '');
}
function usosDoRegistro(chave, id) {
 const spec = cadastros[chave];
 if (!spec.uso) return 0;
 let n = 0;
 for (const p of todosProdutos()) { const u = spec.uso(p); if (Array.isArray(u) ? u.includes(id) : u === id) n++; }
 return n;
}

// ---------- formulário genérico ----------
const dlgCad = document.createElement('dialog');
dlgCad.id = 'dlgCadastro';
dlgCad.innerHTML = '<form id="formCadastro" novalidate><h2 id="cadTitulo"></h2><p class="muted" id="cadAviso" hidden></p><div class="campos" id="cadCampos"></div><p class="erro" id="cadErro" role="alert"></p><div class="rodape-dlg"><button type="button" id="cadCancelar">Cancelar <kbd>Esc</kbd></button><button class="primario" type="submit">Salvar <kbd>F10</kbd></button></div></form>';
document.body.append(dlgCad);
let cadAtual = null;
function abrirFormCadastro(chave, reg, depois, inicial = {}) {
 const spec = cadastros[chave];
 cadAtual = {chave, reg, depois};
 el('cadTitulo').textContent = (reg ? 'Alterar ' : 'Novo ') + spec.singular;
 el('cadAviso').hidden = !spec.aviso; el('cadAviso').textContent = spec.aviso ?? '';
 el('cadErro').textContent = '';
 const html = spec.campos.map(c => {
  const v = reg?.[c.n] ?? inicial[c.n] ?? c.padrao ?? (c.t === 'chk' ? false : '');
  const larga = c.t === 'texto' && (c.max ?? 0) > 40 ? ' larga' : '';
  if (c.t === 'chk') return `<label class="chave larga"><input type="checkbox" name="${c.n}" ${v ? 'checked' : ''}><span class="trilho"></span>${esc(c.r)}</label>`;
  if (c.t === 'sel') return `<label class="${larga}">${esc(c.r)}<select name="${c.n}">${c.op.map(o => `<option value="${esc(o[0])}" ${o[0] === v ? 'selected' : ''}>${esc(o[1])}</option>`).join('')}</select><small class="erro" data-e="${c.n}"></small></label>`;
  if (c.t === 'area') return `<label class="larga">${esc(c.r)}<textarea name="${c.n}" rows="3" maxlength="${c.max ?? 500}">${esc(v)}</textarea></label>`;
  if (c.t === 'data') return `<label>${esc(c.r)}<input type="date" name="${c.n}" value="${esc(v)}"></label>`;
  const modo = c.t === 'texto' ? 'text' : 'decimal';
  return `<label class="${larga}">${esc(c.r)}<input name="${c.n}" inputmode="${modo === 'text' ? (c.digitos ? 'numeric' : 'text') : 'decimal'}" maxlength="${c.max && c.t === 'texto' ? c.max : 12}" autocomplete="off" value="${esc(c.t === 'num' && v !== '' ? fmtNum(v) : c.t === 'din' && v !== '' ? reais(v) : v)}"><small class="erro" data-e="${c.n}"></small></label>`;
 });
 const abas = [...new Set(spec.campos.map(c => c.aba).filter(Boolean))];
 if (abas.length) {
  el('cadCampos').innerHTML = `<div class="abas larga" role="tablist">${abas.map((a, i) => `<button type="button" class="aba" role="tab" data-aba="${esc(a)}" aria-selected="${i === 0}">${esc(a)}</button>`).join('')}</div>` +
   spec.campos.map((c, i) => `<div class="aba-corpo campos larga" data-grupo="${esc(c.aba ?? abas[0])}" ${(c.aba ?? abas[0]) === abas[0] ? '' : 'hidden'}>${html[i]}</div>`).join('');
  const mostrar = a => { el('cadCampos').querySelectorAll('.aba').forEach(b => b.setAttribute('aria-selected', b.dataset.aba === a)); el('cadCampos').querySelectorAll('.aba-corpo').forEach(d => d.hidden = d.dataset.grupo !== a); };
  el('cadCampos').querySelectorAll('.aba').forEach(b => b.onclick = () => mostrar(b.dataset.aba));
  el('cadCampos').mostrar = mostrar;
 } else el('cadCampos').innerHTML = html.join('');
 abrirDialogo(dlgCad);
 dlgCad.querySelector('input:not([type=checkbox]),select')?.focus();
}
el('cadCancelar').onclick = () => dlgCad.close();
enterAvanca(dlgCad);
el('formCadastro').onsubmit = e => {
 e.preventDefault();
 seguro('cadastro', () => {
  const {chave, reg, depois} = cadAtual, spec = cadastros[chave], f = el('formCadastro').elements, erros = {}, dado = {};
  const existentes = tabela(chave).todos().filter(x => x.id !== reg?.id);
  for (const c of spec.campos) {
   const bruto = c.t === 'chk' ? f[c.n].checked : String(f[c.n].value ?? '').trim().replace(/\s+/g, ' ');
   let v = bruto;
   if (c.t === 'texto') { if (c.maiusculo) v = v.toUpperCase(); if (c.digitos) v = soDigitos(v); if (c.obrig && !v) erros[c.n] = 'Preencha este campo.'; else if (c.unico && existentes.some(x => norm(x[c.n]) === norm(v))) erros[c.n] = 'Já existe um registro com este valor.'; }
   if (c.t === 'din') { v = centavos(bruto); if (bruto === '' && !c.obrig) v = c.padrao ?? 0; if (!Number.isFinite(v) || v < (c.min ?? 0) || v > (c.max ?? 1e12)) erros[c.n] = 'Informe um valor em reais, como 150,00.'; }
   if (c.t === 'int' || c.t === 'num') { v = c.t === 'int' ? parseInt(numero(bruto), 10) : numero(bruto); if (bruto === '' && !c.obrig) v = c.padrao ?? 0; if (!permitido(v, c.min ?? 0, c.max ?? 1e9)) erros[c.n] = `Informe um valor entre ${c.min ?? 0} e ${c.max ?? 1e9}.`; }
   dado[c.n] = v;
  }
  if (chave === 'tribFederal' && !erros.codigo && !/^\d{2}$/.test(dado.codigo)) erros.codigo = 'O CST tem 2 números.';
  if (chave === 'tribFederal' && !erros.codigo && existentes.some(x => x.imposto === dado.imposto && x.codigo === dado.codigo)) erros.codigo = 'Este CST já existe para o imposto.';
  if (chave === 'tribEstadual' && !erros.cfop && dado.cfop && dado.cfop.length !== 4) erros.cfop = 'O CFOP tem 4 números.';
  if (chave === 'reforma') { if (dado.cst && dado.cst.length !== 3) erros.cst = 'O CST tem 3 números.'; if (dado.cClassTrib && dado.cClassTrib.length !== 6) erros.cClassTrib = 'A classificação tem 6 números.'; }
  if (spec.validar && !Object.keys(erros).length) Object.assign(erros, spec.validar(dado, reg, existentes) ?? {});
  document.querySelectorAll('#cadCampos [data-e]').forEach(s => s.textContent = erros[s.dataset.e] ?? '');
  const primeiro = Object.keys(erros)[0];
  if (primeiro) { const g = f[primeiro].closest('[data-grupo]'); if (g) el('cadCampos').mostrar?.(g.dataset.grupo); f[primeiro].focus(); el('cadErro').textContent = 'Corrija os campos destacados.'; return; }
  if (spec.autoCodigo && !reg?.codigo) dado.codigo = String(tabela(chave).todos().reduce((m, x) => Math.max(m, Number(x.codigo) || 0), 0) + 1);
  const salvo = tabela(chave).salvar({ativo:true, ...reg, ...dado, id:reg?.id});
  dlgCad.close();
  aviso(`${spec.singular[0].toUpperCase() + spec.singular.slice(1)} salvo.`);
  depois?.(salvo);
 });
};
dlgCad.addEventListener('cancel', () => { /* Esc fecha sem salvar */ });
dlgCad.onF10 = () => el('formCadastro').requestSubmit();

// ---------- tela de lista genérica ----------
function telaCadastro(chave) {
 const spec = cadastros[chave];
 tela.innerHTML = cabecalho(ic[spec.icone] ?? ic.cubo, [...(spec.pai ?? [['Produtos', '#produtos']]), [spec.titulo]]) +
  `<div class="barra-ferramentas"><button class="btn-barra primario" id="cNovo" type="button">${bi.novo}<span>Novo</span><kbd>F2</kbd></button>
   <button class="btn-barra" id="cAlterar" type="button" disabled>${bi.alterar}<span>Alterar</span></button>
   <button class="btn-barra" id="cExcluir" type="button" disabled>${bi.excluir}<span>Excluir</span><kbd>Del</kbd></button>
   ${(spec.acoes ?? []).map(a => `<button class="btn-barra" id="ac-${a.id}" type="button" data-acao="${a.id}" ${a.sempre ? '' : 'disabled'}>${bi[a.icone] ?? ''}<span>${esc(a.rotulo)}</span></button>`).join('')}
   <label class="busca-local"><span class="so-leitor">Pesquisar</span><input id="cBusca" type="search" placeholder="Pesquisar" autocomplete="off"></label></div>
  ${spec.aviso ? `<p class="muted">${esc(spec.aviso)}</p>` : ''}
  <div class="tabela-area"><table><thead><tr>${spec.colunas.map(n => `<th>${esc(spec.campos.find(c => c.n === n)?.r.replace(/ \(.*/, '') ?? spec.virtuais?.[n]?.r ?? (n === 'codigo' ? 'Código' : n))}</th>`).join('')}</tr></thead><tbody id="cLinhas"></tbody></table></div>
  <p class="vazio" id="cVazio" hidden></p><p class="rodape-lista"><span id="cTotal"></span></p>`;
 let lista = [], escolhido = '', texto = '';
 const campos = spec.colunas.map(n => spec.campos.find(c => c.n === n) ?? (spec.virtuais?.[n] ? {n, t:'virtual', ...spec.virtuais[n]} : {n, t:'texto', r:n}));
 const desenhar = () => {
  const visiveis = lista.filter(r => norm(campos.map(c => String(r[c.n] ?? '')).join(' ')).includes(norm(texto.trim())))
   .sort(spec.ordenar ?? ((a, b) => String(a[campos[0].n] ?? '').localeCompare(String(b[campos[0].n] ?? ''), 'pt-BR', {numeric:true})));
  el('cLinhas').innerHTML = visiveis.map(r => `<tr data-id="${esc(r.id)}" class="${r.id === escolhido ? 'escolhida' : ''}" aria-selected="${r.id === escolhido}">${campos.map(c => `<td>${valorCelula(spec, c, r)}</td>`).join('')}</tr>`).join('');
  el('cVazio').hidden = visiveis.length > 0;
  el('cVazio').textContent = lista.length ? `Nada encontrado${texto.trim() ? ' para “' + texto.trim() + '”' : ''}.` : (/(a|ção|dade|gem)$/i.test(spec.singular.split(' ')[0]) ? `Nenhuma ${spec.singular} cadastrada.` : `Nenhum ${spec.singular} cadastrado.`) + ' Use “Novo” (F2) para cadastrar.';
  el('cTotal').textContent = `${visiveis.length} registro(s)`;
  el('cAlterar').disabled = el('cExcluir').disabled = !lista.some(r => r.id === escolhido);
  for (const a of spec.acoes ?? []) el('ac-' + a.id).disabled = !a.sempre && !lista.some(r => r.id === escolhido);
 };
 const carregar = () => seguro('cadastro', () => { lista = tabela(chave).todos(); desenhar(); });
 const alterar = () => { const r = lista.find(x => x.id === escolhido); if (r) abrirFormCadastro(chave, r, id => { escolhido = id.id; carregar(); }); };
 const excluir = () => seguro('cadastro', async () => {
  const r = lista.find(x => x.id === escolhido); if (!r) return;
  const bloqueio = spec.antesExcluir?.(r);
  if (bloqueio) { aviso(bloqueio, true); return; }
  const n = usosDoRegistro(chave, r.id);
  if (n) { aviso(`Não dá para excluir: ${n} produto(s) usam este cadastro. Você pode inativá-lo.`, true); return; }
  if (!(await confirmar(`Excluir “${r[campos[0].n]}”? Esta ação não pode ser desfeita.`, {titulo:'Excluir', ok:'Excluir', perigo:true}))) return;
  tabela(chave).remover(r.id); escolhido = ''; aviso('Registro excluído.'); carregar();
 });
 const novo = () => abrirFormCadastro(chave, null, r => { escolhido = r.id; carregar(); });
 atalhoNovo = novo;
 atalhoBusca = () => el('cBusca').focus();
 for (const a of spec.acoes ?? []) el('ac-' + a.id).onclick = () => seguro('cadastro', () => a.fn(lista.find(r => r.id === escolhido), carregar, lista));
 el('cNovo').onclick = novo; el('cAlterar').onclick = alterar; el('cExcluir').onclick = excluir;
 el('cBusca').oninput = e => { texto = e.target.value; desenhar(); };
 el('cLinhas').onclick = e => { const tr = e.target.closest('tr'); if (tr) { escolhido = tr.dataset.id; desenhar(); } };
 el('cLinhas').ondblclick = e => { if (e.target.closest('tr')) alterar(); };
 teclasTela = e => {
  if (e.target.matches('input,select,textarea,button')) return;
  const linhas = [...el('cLinhas').querySelectorAll('tr')], i = linhas.findIndex(t => t.dataset.id === escolhido);
  if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); const t = linhas[Math.max(0, Math.min(linhas.length - 1, i + (e.key === 'ArrowDown' ? 1 : -1)))]; if (t) { escolhido = t.dataset.id; desenhar(); el('cLinhas').querySelector('.escolhida')?.scrollIntoView({block:'nearest'}); } }
  else if (e.key === 'Enter' && escolhido) { e.preventDefault(); alterar(); }
  else if (e.key === 'Delete' && escolhido) { e.preventDefault(); excluir(); }
 };
 definirBusca('Procurando algo?', () => {});
 carregar();
}
