'use strict';
// Financeiro: contas a receber e a pagar com baixa, cobranças mensais, compartilhar pendências (WhatsApp, PDF),
// central de pendências e conciliação bancária (importa extrato OFX ou CSV). Vem do KPix, reorganizado para a 2kStore.
// Valores em centavos. Cada título guarda as baixas em `baixas` e o total em `pago`.

const FORMAS_BAIXA = ['Pix', 'Boleto', 'Cartão', 'Dinheiro', 'Transferência', 'Extrato bancário', 'Outro'];
const baixasDe = t => t.baixas ?? (t.pago > 0 ? [{id:'legado', data:String(t.dataPagamento ?? '').slice(0, 10), em:t.dataPagamento, valor:t.pago, forma:t.forma ?? ''}] : []);
const totalPago = t => baixasDe(t).reduce((s, b) => s + (b.valor || 0), 0);
const saldoTitulo = t => Math.max(0, (t.valor || 0) - totalPago(t));
const situacaoTitulo = t => { if (!saldoTitulo(t)) return 'Quitado'; if (String(t.vencimento) < hoje()) return 'Vencido'; return totalPago(t) ? 'Parcial' : 'A vencer'; };
const diasEntre = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 864e5);

function registrarBaixa(tab, id, {data, valor, forma, contaId = '', origem = 'manual', extratoId = ''}) {
 const T = tabela(tab), t = T.porId(id);
 if (!t) throw new Error('Título não encontrado.');
 if (!(valor > 0)) throw new Error('Informe um valor maior que zero.');
 const saldo = saldoTitulo(t);
 if (valor > saldo) throw new Error(`O valor passa do saldo em aberto (${brl(saldo)}).`);
 const baixa = {id:novoId(), data, em:data + 'T' + new Date().toTimeString().slice(0, 8), valor, forma, contaId, origem, extratoId, usuario:typeof nomeUsuario === 'function' ? nomeUsuario() : ''};
 const baixas = [...baixasDe(t), baixa];
 T.salvar({...t, baixas, pago:baixas.reduce((s, b) => s + b.valor, 0), dataPagamento:baixa.em, forma});
 return baixa;
}
function estornarBaixa(tab, id, baixaId) {
 const T = tabela(tab), t = T.porId(id);
 if (!t) return;
 const baixas = baixasDe(t).filter(b => b.id !== baixaId), ultima = baixas.at(-1);
 T.salvar({...t, baixas, pago:baixas.reduce((s, b) => s + b.valor, 0), dataPagamento:ultima?.em ?? '', forma:ultima?.forma ?? ''});
 const ex = tabela('extrato').todos().find(x => x.vinculo?.baixaId === baixaId);
 if (ex) tabela('extrato').salvar({...ex, conciliado:false, vinculo:null});
}

// ---------- cadastros: contas a receber e a pagar ----------
const diaPadrao = () => hoje();
const campoDataFin = (n, r, obrig = false) => ({n, r, t:'data', obrig, get padrao() { return diaPadrao(); }});
const opcoesTiposConta = () => [['', '(sem tipo)'], ...(() => { try { return tabela('tiposContaPagar').todos().map(t => [t.descricao, t.descricao]); } catch { return []; } })()];
const badgeSit = t => { const s = situacaoTitulo(t); return s === 'Vencido' ? '<b class="erro">Vencido</b>' : s === 'Quitado' ? '<span class="sel">Quitado</span>' : esc(s); };
const ordemTitulos = (a, b) => (saldoTitulo(b) > 0) - (saldoTitulo(a) > 0) || String(a.vencimento).localeCompare(String(b.vencimento));
function specTitulo(tab, quem, rotuloQuem, titulo, singular) {
 const campos = [{n:quem, r:rotuloQuem, t:'texto', obrig:true, max:80}, {n:'titulo', r:'Descrição ou documento', t:'texto', obrig:true, max:120}];
 if (tab === 'contasPagar') campos.push({n:'tipo', r:'Tipo de conta', t:'sel', get op() { return opcoesTiposConta(); }, padrao:''});
 campos.push(campoDataFin('emissao', 'Emissão', true), campoDataFin('vencimento', 'Vencimento', true), {n:'valor', r:'Valor (R$)', t:'din', obrig:true, min:1}, {n:'obs', r:'Observações', t:'area', max:300});
 return {slug:tab === 'contasPagar' ? 'contas-a-pagar' : 'contas-a-receber', titulo, singular, icone:'financeiro', modulo:'financeiro', pai:PAI.fin, campos,
  virtuais:{recebido:{r:tab === 'contasPagar' ? 'Pago' : 'Recebido', f:t => brl(totalPago(t))}, saldo:{r:'Saldo', f:t => brl(saldoTitulo(t))}, situacao:{r:'Situação', f:badgeSit}},
  colunas:[quem, 'titulo', 'vencimento', 'valor', 'recebido', 'saldo', 'situacao'], ordenar:ordemTitulos,
  validar:(d, reg) => reg && d.valor < totalPago(reg) ? {valor:'O valor não pode ser menor que o já baixado (' + brl(totalPago(reg)) + ').'} : null,
  antesExcluir:t => baixasDe(t).length ? 'Este título tem baixas. Estorne as baixas antes de excluir.' : '',
  acoes:[
   {id:'baixar', rotulo:'Baixar', icone:'salvar', fn:(t, recarregar) => t && abrirBaixa(tab, t, recarregar)},
   {id:'estornar', rotulo:'Estornar baixa', icone:'cancelar', fn:async (t, recarregar) => {
    const b = t && baixasDe(t).at(-1);
    if (!b) { aviso('Este título não tem baixa para estornar.', true); return; }
    if (!(await confirmar(`Estornar a baixa de ${brl(b.valor)} feita em ${dataBr(b.data)}?`, {titulo:'Estornar baixa', ok:'Estornar', perigo:true}))) return;
    estornarBaixa(tab, t.id, b.id); aviso('Baixa estornada.'); recarregar();
   }},
   {id:'mensais', rotulo:'Programar mensais', icone:'novo', sempre:true, fn:(t, recarregar) => abrirMensais(tab, recarregar)},
   {id:'compartilhar', rotulo:'Compartilhar pendentes', icone:'exportar', sempre:true, fn:t => abrirCompartilhar(tab, t)}]};
}
Object.assign(cadastros, {
 contasReceber:specTitulo('contasReceber', 'cliente', 'Cliente', 'Contas a receber', 'conta a receber'),
 contasPagar:specTitulo('contasPagar', 'fornecedor', 'Fornecedor', 'Contas a pagar', 'conta a pagar'),
 liquidacoes:{slug:'conciliacao-de-cartoes', titulo:'Conciliação de cartões e aplicativos', singular:'extrato de cartão', icone:'financeiro', modulo:'financeiro', pai:PAI.fin,
  aviso:'Informe o que a operadora ou o aplicativo depositou no mês. A 2kStore compara com as vendas daquela forma de pagamento e mostra a diferença.',
  campos:[{n:'competencia', r:'Competência (aaaa-mm)', t:'texto', obrig:true, max:7, get padrao() { return hoje().slice(0, 7); }}, {n:'forma', r:'Forma de pagamento', t:'texto', obrig:true, max:40, maiusculo:true},
   {n:'taxa', r:'Taxas cobradas (R$)', t:'din'}, {n:'deposito', r:'Valor depositado (R$)', t:'din', obrig:true}],
  validar:d => /^\d{4}-(0[1-9]|1[0-2])$/.test(d.competencia) ? null : {competencia:'Use o formato aaaa-mm, como 2026-11.'},
  virtuais:{vendas:{r:'Vendas no sistema', f:r => brl(vendasDaForma(r).total)}, esperado:{r:'Esperado (vendas − taxas)', f:r => brl(vendasDaForma(r).total - (r.taxa || 0))},
   dif:{r:'Diferença', f:r => { const d = (r.deposito || 0) - (vendasDaForma(r).total - (r.taxa || 0)); return d === 0 ? brl(0) : `<b class="${d < 0 ? 'erro' : ''}">${brl(d)}</b>`; }}},
  colunas:['competencia', 'forma', 'vendas', 'taxa', 'esperado', 'deposito', 'dif']}
});
function vendasDaForma(r) {
 let total = 0;
 for (const v of lerTab('vendas')) if (v.status !== 'cancelada' && v.status !== 'aberta' && diaDe(v.data).startsWith(r.competencia))
  for (const p of v.pagamentos ?? []) if (norm(p.forma) === norm(r.forma)) total += p.valor || 0;
 return {total};
}

// ---------- baixa ----------
document.body.insertAdjacentHTML('beforeend', `<dialog id="dlgBaixa" class="pequeno"><form id="formBaixa" novalidate><h2 id="baixaTitulo">Registrar baixa</h2><p class="muted" id="baixaInfo"></p>
 <div class="campos"><label>Data<input type="date" name="data"></label><label>Valor (R$)<input name="valor" inputmode="decimal" autocomplete="off"></label>
 <label>Forma<select name="forma">${FORMAS_BAIXA.map(f => `<option>${f}</option>`).join('')}</select></label><label>Conta corrente<select name="conta"></select></label></div>
 <p class="erro" id="baixaErro" role="alert"></p><div class="rodape-dlg"><button type="button" id="baixaCancelar">Cancelar</button><button class="primario" type="submit">Confirmar baixa</button></div></form></dialog>`);
let baixaAtual = null;
function abrirBaixa(tab, t, depois) {
 const saldo = saldoTitulo(t), f = el('formBaixa').elements;
 if (!saldo) { aviso('Este título já está quitado.', true); return; }
 baixaAtual = {tab, id:t.id, depois};
 el('baixaTitulo').textContent = tab === 'contasPagar' ? 'Registrar pagamento' : 'Registrar recebimento';
 el('baixaInfo').textContent = `${t.cliente ?? t.fornecedor} · ${t.titulo} · vence em ${dataBr(t.vencimento)} · saldo ${brl(saldo)}. Para baixa parcial, diminua o valor.`;
 f.data.value = hoje(); f.valor.value = reais(saldo); f.forma.value = 'Pix';
 f.conta.innerHTML = '<option value="">(não informar)</option>' + tabela('contasCorrentes').todos().map(c => `<option value="${esc(c.id)}">${esc(c.descricao)}</option>`).join('');
 el('baixaErro').textContent = '';
 abrirDialogo(el('dlgBaixa')); f.valor.focus(); f.valor.select();
}
el('baixaCancelar').onclick = () => el('dlgBaixa').close();
enterAvanca(el('dlgBaixa'));
el('formBaixa').onsubmit = e => {
 e.preventDefault();
 seguro('baixa', () => {
  const f = el('formBaixa').elements, v = centavos(f.valor.value);
  if (!f.data.value) { el('baixaErro').textContent = 'Informe a data da baixa.'; return; }
  if (!Number.isFinite(v) || v <= 0) { el('baixaErro').textContent = 'Informe o valor, como 150,00.'; return; }
  try { registrarBaixa(baixaAtual.tab, baixaAtual.id, {data:f.data.value, valor:v, forma:f.forma.value, contaId:f.conta.value}); }
  catch (err) { el('baixaErro').textContent = err.message; return; }
  el('dlgBaixa').close(); aviso('Baixa registrada.'); baixaAtual.depois?.();
 });
};

// ---------- cobranças mensais (KPix) ----------
const ultimoDiaMes = (ano, mes) => new Date(ano, mes, 0).getDate();
function gerarMensais({inicio, meses, dia}) {
 const [a, m] = inicio.split('-').map(Number), linhas = [];
 for (let i = 0; i < meses; i++) {
  const mm = ((m - 1 + i) % 12) + 1, aa = a + Math.floor((m - 1 + i) / 12), d = Math.min(dia, ultimoDiaMes(aa, mm));
  linhas.push({competencia:`${String(mm).padStart(2, '0')}/${aa}`, vencimento:`${aa}-${String(mm).padStart(2, '0')}-${String(d).padStart(2, '0')}`});
 }
 return linhas;
}
document.body.insertAdjacentHTML('beforeend', `<dialog id="dlgMensais"><form id="formMensais" novalidate><h2 id="mensaisTitulo">Programar cobranças mensais</h2>
 <div class="campos"><label class="larga" id="mensaisQuemR">Cliente<input name="quem" maxlength="80" autocomplete="off"></label><label class="larga">Descrição<input name="desc" maxlength="100" value="Mensalidade" autocomplete="off"></label>
 <label>Valor de cada mês (R$)<input name="valor" inputmode="decimal" autocomplete="off"></label><label>Dia do vencimento<input name="dia" type="number" min="1" max="31" value="10"></label>
 <label>Primeira competência<input name="inicio" type="month"></label><label>Quantidade de meses<input name="meses" type="number" min="1" max="24" value="6"></label></div>
 <p class="muted">Em meses mais curtos vale o último dia do mês. Títulos que já existem não são repetidos. A emissão de boletos depende do banco.</p>
 <div class="tabela-area" style="max-height:220px"><table><thead><tr><th>Competência</th><th>Vencimento</th><th>Valor</th><th>Situação</th></tr></thead><tbody id="mensaisLinhas"></tbody></table></div>
 <p class="erro" id="mensaisErro" role="alert"></p><div class="rodape-dlg"><button type="button" id="mensaisCancelar">Fechar</button><button class="primario" type="submit">Confirmar programação</button></div></form></dialog>`);
let mensaisAtual = null;
function previaMensais() {
 const f = el('formMensais').elements, {tab} = mensaisAtual, quem = tab === 'contasPagar' ? 'fornecedor' : 'cliente';
 const dia = parseInt(f.dia.value, 10), meses = parseInt(f.meses.value, 10), valor = centavos(f.valor.value), pessoa = f.quem.value.trim();
 const ok = f.inicio.value && dia >= 1 && dia <= 31 && meses >= 1 && meses <= 24;
 const linhas = ok ? gerarMensais({inicio:f.inicio.value, meses, dia}) : [];
 const existentes = tabela(tab).todos();
 mensaisAtual.linhas = linhas.map(l => ({...l, titulo:`${f.desc.value.trim() || 'Mensalidade'} · ${l.competencia}`, repetido:existentes.some(t => norm(t[quem]) === norm(pessoa) && t.titulo === `${f.desc.value.trim() || 'Mensalidade'} · ${l.competencia}`)}));
 el('mensaisLinhas').innerHTML = mensaisAtual.linhas.map(l => `<tr><td>${esc(l.competencia)}</td><td>${dataBr(l.vencimento)}</td><td class="num">${Number.isFinite(valor) ? brl(valor) : ''}</td><td>${l.repetido ? 'Já existe' : 'Será lançado'}</td></tr>`).join('');
}
function abrirMensais(tab, depois) {
 mensaisAtual = {tab, depois, linhas:[]};
 const f = el('formMensais').elements;
 el('mensaisQuemR').firstChild.textContent = tab === 'contasPagar' ? 'Fornecedor' : 'Cliente';
 f.quem.value = ''; f.desc.value = 'Mensalidade'; f.valor.value = ''; f.dia.value = 10; f.meses.value = 6; f.inicio.value = hoje().slice(0, 7);
 el('mensaisErro').textContent = ''; previaMensais(); abrirDialogo(el('dlgMensais')); f.quem.focus();
}
el('formMensais').oninput = previaMensais;
el('mensaisCancelar').onclick = () => el('dlgMensais').close();
el('formMensais').onsubmit = e => {
 e.preventDefault();
 seguro('mensais', () => {
  const f = el('formMensais').elements, {tab, linhas} = mensaisAtual, quem = tab === 'contasPagar' ? 'fornecedor' : 'cliente', valor = centavos(f.valor.value);
  if (!f.quem.value.trim()) { el('mensaisErro').textContent = 'Informe o nome.'; f.quem.focus(); return; }
  if (!Number.isFinite(valor) || valor <= 0) { el('mensaisErro').textContent = 'Informe o valor de cada mês, como 150,00.'; f.valor.focus(); return; }
  if (!linhas.length) { el('mensaisErro').textContent = 'Confira a primeira competência, o dia (1 a 31) e a quantidade de meses (1 a 24).'; return; }
  const novas = linhas.filter(l => !l.repetido);
  if (!novas.length) { el('mensaisErro').textContent = 'Todos esses títulos já existem.'; return; }
  for (const l of novas) tabela(tab).salvar({[quem]:f.quem.value.trim(), titulo:l.titulo, emissao:hoje(), vencimento:l.vencimento, valor, recorrente:true});
  el('dlgMensais').close(); aviso(`${novas.length} título(s) lançado(s)${linhas.length > novas.length ? ` e ${linhas.length - novas.length} já existia(m)` : ''}.`); mensaisAtual.depois?.();
 });
};

// ---------- compartilhar pendências (WhatsApp, PDF) ----------
function pendentes(tab, reg) {
 const quem = tab === 'contasPagar' ? 'fornecedor' : 'cliente';
 return tabela(tab).todos().filter(t => saldoTitulo(t) > 0 && (!reg || norm(t[quem]) === norm(reg[quem]))).sort((a, b) => String(a.vencimento).localeCompare(String(b.vencimento)));
}
function textoPendentes(tab, lista) {
 const quem = tab === 'contasPagar' ? 'fornecedor' : 'cliente', hj = hoje(), porPessoa = new Map();
 for (const t of lista) { if (!porPessoa.has(t[quem])) porPessoa.set(t[quem], []); porPessoa.get(t[quem]).push(t); }
 const blocos = [...porPessoa].map(([n, l]) => `*${n}*\n` + l.map(t => `• ${t.titulo} · vence ${dataBr(t.vencimento)} · ${brl(saldoTitulo(t))}${t.vencimento < hj ? ` (vencido há ${diasEntre(hj, t.vencimento)} dia(s))` : ''}`).join('\n') + `\nTotal: ${brl(somar(l, saldoTitulo))}`);
 return `*${config.marca}* · ${tab === 'contasPagar' ? 'contas a pagar' : 'contas pendentes'} em ${dataBr(hj)}\n\n` + (blocos.join('\n\n') || 'Nenhuma pendência.') + `\n\nTotal geral: ${brl(somar(lista, saldoTitulo))}`;
}
document.body.insertAdjacentHTML('beforeend', `<dialog id="dlgPendentes"><form method="dialog"><h2>Compartilhar pendências</h2><p class="muted" id="pendResumo"></p><textarea id="pendTexto" rows="11" readonly style="width:100%"></textarea>
 <p class="muted" id="pendStatus" role="status"></p><div class="rodape-dlg"><button type="button" id="pendPdf">Imprimir / PDF</button><button type="button" id="pendCopiar">Copiar para WhatsApp</button><button type="button" id="pendWpp">Abrir WhatsApp</button><button class="primario" value="ok">Fechar</button></div></form></dialog>`);
let pendAtual = null;
function abrirCompartilhar(tab, reg) {
 const lista = pendentes(tab, reg);
 if (!lista.length) { aviso('Não há pendências para compartilhar.', true); return; }
 pendAtual = {tab, lista};
 el('pendResumo').textContent = `${lista.length} título(s) · ${brl(somar(lista, saldoTitulo))}${reg ? ' · ' + (reg.cliente ?? reg.fornecedor) : ' · todos'}`;
 el('pendTexto').value = textoPendentes(tab, lista); el('pendStatus').textContent = '';
 abrirDialogo(el('dlgPendentes'));
}
el('pendCopiar').onclick = async () => {
 try { await navigator.clipboard.writeText(el('pendTexto').value); el('pendStatus').textContent = 'Texto copiado.'; }
 catch { el('pendTexto').select(); el('pendStatus').textContent = document.execCommand?.('copy') ? 'Texto copiado.' : 'Selecione o texto e copie (Ctrl+C).'; }
};
el('pendWpp').onclick = () => window.open('https://wa.me/?text=' + encodeURIComponent(el('pendTexto').value), '_blank', 'noopener');
el('pendPdf').onclick = () => {
 const {tab, lista} = pendAtual, quem = tab === 'contasPagar' ? 'fornecedor' : 'cliente';
 abrirRelatorio({titulo:tab === 'contasPagar' ? 'Contas a pagar pendentes' : 'Contas a receber pendentes', arquivo:'contas-pendentes', subtitulo:'Posição em ' + dataBr(hoje()),
  colunas:[C(quem === 'cliente' ? 'Cliente' : 'Fornecedor'), C('Título'), C('Vencimento'), C('Valor', 'moeda'), C('Saldo', 'moeda'), C('Situação')],
  linhas:lista.map(t => [t[quem], t.titulo, dataBr(t.vencimento), t.valor, saldoTitulo(t), situacaoTitulo(t)]), resumo:[['Total em aberto', brl(somar(lista, saldoTitulo))]]});
};

// ---------- central de pendências ----------
function telaPendencias() {
 const hj = hoje(), em7 = somaDias(hj, 7);
 const grupos = [['receber', 'contasReceber', 'cliente', 'A receber'], ['pagar', 'contasPagar', 'fornecedor', 'A pagar']].map(([k, tab, quem, rot]) => {
  const ab = pendentes(tab);
  return {k, tab, quem, rot, vencidos:ab.filter(t => t.vencimento < hj), proximos:ab.filter(t => t.vencimento >= hj && t.vencimento <= em7)};
 });
 const bloco = (g, nome, lista) => `<div class="bloco"><h3>${esc(g.rot)} · ${nome} <small>${brl(somar(lista, saldoTitulo))}</small></h3>${lista.length ? `<table><tbody>${lista.slice(0, 30).map(t => `<tr><td>${esc(t[g.quem])}</td><td>${esc(t.titulo)}</td><td>${dataBr(t.vencimento)}</td><td class="num">${brl(saldoTitulo(t))}</td><td><button class="btn-barra" data-baixa="${g.tab}|${esc(t.id)}" type="button">Baixar</button></td></tr>`).join('')}</tbody></table>${lista.length > 30 ? `<p class="muted">E mais ${lista.length - 30} título(s). Veja a lista completa em ${g.rot}.</p>` : ''}` : '<p class="muted">Nada por aqui.</p>'}</div>`;
 tela.innerHTML = cabecalho(ic.financeiro, [['Financeiro', '#financeiro'], ['Central de pendências']]) + `<p class="muted">Posição em ${dataBr(hj)}: vencidos e vencimentos dos próximos 7 dias.</p>
  <div id="pendRaiz"><div class="g2">${grupos.map(g => bloco(g, 'vencidos', g.vencidos)).join('')}</div><div class="g2">${grupos.map(g => bloco(g, 'próximos 7 dias', g.proximos)).join('')}</div></div>`;
 el('pendRaiz').onclick = e => {
  const b = e.target.closest('[data-baixa]'); if (!b) return;
  const [tab, id] = b.dataset.baixa.split('|'), t = tabela(tab).porId(id);
  if (t) abrirBaixa(tab, t, telaPendencias);
 };
 definirBusca('Procurando algo?', q => { for (const tr of tela.querySelectorAll('tbody tr')) tr.hidden = !norm(tr.textContent).includes(norm(q.trim())); });
}

// ---------- conciliação bancária ----------
function valorBr(t) {
 let s = String(t ?? '').trim();
 if (!s) return NaN;
 const neg = /^\(.*\)$/.test(s) || /-/.test(s) || /\d\s*D$/i.test(s);
 s = s.replace(/[^\d,.]/g, '');
 if (!s) return NaN;
 const v = s.lastIndexOf(','), p = s.lastIndexOf('.');
 if (v > p) s = s.replace(/\./g, '').replace(',', '.'); else if (p > v && v >= 0) s = s.replace(/,/g, ''); else if (v >= 0) s = s.replace(',', '.');
 const n = parseFloat(s);
 return Number.isFinite(n) ? (neg ? -Math.abs(n) : n) : NaN;
}
function dataFlex(t) {
 t = String(t ?? '').trim();
 let m, iso = '';
 if ((m = t.match(/^(\d{4})-(\d{2})-(\d{2})/))) iso = `${m[1]}-${m[2]}-${m[3]}`;
 else if ((m = t.match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{2,4})/))) iso = `${m[3].length === 2 ? '20' + m[3] : m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
 else if ((m = t.match(/^(\d{4})(\d{2})(\d{2})/))) iso = `${m[1]}-${m[2]}-${m[3]}`;
 if (!iso) return '';
 const d = new Date(iso + 'T12:00:00');
 return Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== iso ? '' : iso;
}
function parseOfx(txt) {
 const lancs = [];
 for (let b of txt.split(/<STMTTRN>/i).slice(1)) {
  b = b.split(/<\/STMTTRN>/i)[0];
  const campo = k => (b.match(new RegExp('<' + k + '>([^<\\r\\n]*)', 'i')) ?? [, ''])[1].trim();
  const data = dataFlex(campo('DTPOSTED').slice(0, 8)), v = valorBr(campo('TRNAMT').replace(/^\+/, ''));
  if (!data || !Number.isFinite(v) || v === 0) continue;
  lancs.push({data, valor:Math.round(v * 100), descricao:[...new Set([campo('NAME'), campo('MEMO')].filter(Boolean))].join(' · ') || campo('TRNTYPE'), fitid:campo('FITID'), doc:campo('CHECKNUM')});
 }
 if (!lancs.length) throw new Error('O arquivo OFX não tem lançamentos reconhecíveis.');
 const saldo = (txt.match(/<LEDGERBAL>[\s\S]*?<BALAMT>([-+\d.,]+)/i) ?? [])[1];
 return {lancs, saldo:saldo ? Math.round(valorBr(saldo) * 100) : null, banco:(txt.match(/<BANKID>([^<\r\n]+)/i) ?? [, ''])[1].trim(), conta:(txt.match(/<ACCTID>([^<\r\n]+)/i) ?? [, ''])[1].trim()};
}
function csvLinhas(txt) {
 const amostra = txt.split(/\r?\n/).slice(0, 12).join('\n'), cont = c => (amostra.match(new RegExp(c === '\t' ? '\\t' : '\\' + c, 'g')) ?? []).length;
 const sep = [';', ',', '\t'].sort((a, b) => cont(b) - cont(a))[0], rows = [];
 let cur = [], campo = '', asp = false;
 for (let i = 0; i < txt.length; i++) {
  const ch = txt[i];
  if (asp) { if (ch === '"') { if (txt[i + 1] === '"') { campo += '"'; i++; } else asp = false; } else campo += ch; }
  else if (ch === '"') asp = true;
  else if (ch === sep) { cur.push(campo); campo = ''; }
  else if (ch === '\n' || ch === '\r') { if (ch === '\r' && txt[i + 1] === '\n') i++; cur.push(campo); campo = ''; if (cur.some(x => x.trim())) rows.push(cur); cur = []; }
  else campo += ch;
 }
 cur.push(campo); if (cur.some(x => x.trim())) rows.push(cur);
 return rows;
}
function parseCsvExtrato(txt) {
 const rows = csvLinhas(txt.replace(/^﻿/, ''));
 const h = rows.findIndex(r => r.some(c => /^data/.test(norm(c).trim())) && r.some(c => /valor|cred|deb|entrada|saida/.test(norm(c))));
 const col = {};
 if (h >= 0) rows[h].forEach((c, i) => {
  const n = norm(c).trim();
  if (col.data === undefined && /^data/.test(n)) col.data = i;
  else if (col.desc === undefined && /descri|hist|lancamento|memo|estabelec|detalhe/.test(n)) col.desc = i;
  else if (col.cred === undefined && /cred|entrada/.test(n)) col.cred = i;
  else if (col.deb === undefined && /deb|saida/.test(n)) col.deb = i;
  else if (col.valor === undefined && /^valor/.test(n)) col.valor = i;
  else if (col.tipo === undefined && /^(tipo|d\/c|natureza)/.test(n)) col.tipo = i;
  else if (col.doc === undefined && /doc|nsu|^id/.test(n)) col.doc = i;
 });
 else { col.data = 0; col.desc = 1; col.valor = (rows[0]?.length ?? 3) - 1; }
 const lancs = [];
 for (const r of rows.slice(h + 1)) {
  const data = dataFlex(r[col.data]); if (!data) continue;
  let v;
  if (col.cred !== undefined || col.deb !== undefined) { const c = valorBr(r[col.cred]), d = valorBr(r[col.deb]); v = (Number.isFinite(c) ? Math.abs(c) : 0) - (Number.isFinite(d) ? Math.abs(d) : 0); }
  else v = valorBr(r[col.valor]);
  if (col.tipo !== undefined && Number.isFinite(v)) { const t = norm(r[col.tipo]).trim(); if (/^(d|deb)/.test(t)) v = -Math.abs(v); else if (/^(c|cred)/.test(t)) v = Math.abs(v); }
  if (!Number.isFinite(v) || v === 0) continue;
  const descricao = String(r[col.desc] ?? '').trim().replace(/\s+/g, ' ');
  if (/^saldo/i.test(descricao)) continue;
  lancs.push({data, valor:Math.round(v * 100), descricao, fitid:String(r[col.doc] ?? '').trim(), doc:''});
 }
 if (!lancs.length) throw new Error('Não encontrei lançamentos. O CSV precisa ter colunas de data, descrição e valor (ou crédito e débito).');
 return {lancs, saldo:null, banco:'', conta:''};
}
async function textoDoArquivo(file) {
 const buf = await file.arrayBuffer();
 try { return new TextDecoder('utf-8', {fatal:true}).decode(buf); } catch { return new TextDecoder('windows-1252').decode(buf); }
}
async function lerExtrato(file) {
 const nome = file.name.toLowerCase();
 if (/\.(xlsx|xls|xlsm|xlsb|pdf)$/.test(nome)) throw new Error('Este formato ainda não é lido aqui. Exporte o extrato do banco em OFX ou CSV.');
 const txt = await textoDoArquivo(file);
 return /\.(ofx|qfx)$/.test(nome) || /<OFX>|<STMTTRN>/i.test(txt) ? parseOfx(txt) : parseCsvExtrato(txt);
}
const chaveExtrato = (l, seq) => { const base = `${l.contaId}|${l.fitid || `${l.data}|${l.valor}|${norm(l.descricao)}`}`; if (l.fitid) return base; const n = (seq.get(base) ?? 0) + 1; seq.set(base, n); return base + '#' + n; };
function importarLancamentos(contaId, arquivo, lidos) {
 const T = tabela('extrato'), existentes = new Set(T.todos().map(x => x.chave)), seq = new Map(), novos = [];
 let repetidos = 0;
 for (const l of lidos.lancs) {
  const chave = chaveExtrato({...l, contaId}, seq);
  if (existentes.has(chave)) { repetidos++; continue; }
  novos.push({chave, contaId, data:l.data, valor:l.valor, descricao:l.descricao, fitid:l.fitid, doc:l.doc, arquivo, importadoEm:new Date().toISOString(), conciliado:false, ignorado:false, vinculo:null});
 }
 if (novos.length) T.substituir([...T.todos(), ...novos.map(n => ({...n, id:novoId(), criadoEm:n.importadoEm, versao:1}))]);
 tabela('extratoArquivos').salvar({contaId, arquivo, em:new Date().toISOString(), novos:novos.length, repetidos, saldo:lidos.saldo, banco:lidos.banco, conta:lidos.conta});
 return {novos:novos.length, repetidos};
}
function candidatosExtrato(l) {
 const credito = l.valor > 0, tab = credito ? 'contasReceber' : 'contasPagar', q = credito ? 'cliente' : 'fornecedor', alvo = Math.abs(l.valor);
 const toks = norm(l.descricao).split(/[^a-z0-9]+/).filter(x => x.length >= 4);
 return tabela(tab).todos().filter(t => saldoTitulo(t) >= alvo).map(t => {
  const saldo = saldoTitulo(t), dias = Math.abs(diasEntre(t.vencimento, l.data)), nome = norm(t[q] ?? ''), nomeOk = toks.some(k => nome.includes(k));
  return {tab, t, saldo, exato:saldo === alvo, nomeOk, dias, nota:(saldo === alvo ? 100 : 0) + (nomeOk ? 30 : 0) + Math.max(0, 20 - dias)};
 }).sort((a, b) => b.nota - a.nota);
}
function conciliarLinha(l, tab, id) {
 const baixa = registrarBaixa(tab, id, {data:l.data, valor:Math.abs(l.valor), forma:'Extrato bancário', contaId:l.contaId, origem:'extrato', extratoId:l.id});
 tabela('extrato').salvar({...tabela('extrato').porId(l.id), conciliado:true, ignorado:false, vinculo:{tab, id, baixaId:baixa.id}});
}
function conciliarAuto(contaId) {
 let n = 0;
 for (const l of tabela('extrato').todos().filter(x => x.contaId === contaId && !x.conciliado && !x.ignorado)) {
  const exatos = candidatosExtrato(l).filter(c => c.exato);
  const bom = exatos.length === 1 ? exatos[0] : exatos.length > 1 && exatos[0].nomeOk && !exatos[1].nomeOk ? exatos[0] : null;
  if (bom && (bom.nomeOk || bom.dias <= 45)) { try { conciliarLinha(l, bom.tab, bom.t.id); n++; } catch { /* segue para a próxima */ } }
 }
 return n;
}
function desfazerConciliacao(l) {
 const v = l.vinculo;
 if (v?.criado) { const t = tabela(v.tab).porId(v.id); if (t) tabela(v.tab).remover(v.id); }
 else if (v) estornarBaixa(v.tab, v.id, v.baixaId);
 tabela('extrato').salvar({...tabela('extrato').porId(l.id), conciliado:false, vinculo:null});
}
const situacaoExtrato = l => l.conciliado ? 'Conciliado' : l.ignorado ? 'Ignorado' : 'Pendente';
const conc = {conta:'', filtro:'pendente', texto:'', de:'', ate:''};

document.body.insertAdjacentHTML('beforeend', `<dialog id="dlgConc"><form id="formConc" novalidate><h2>Conciliar lançamento</h2><p class="muted" id="concInfo"></p><div id="concLista" class="tabela-area" style="max-height:300px"></div>
 <p class="erro" id="concErro" role="alert"></p><div class="rodape-dlg"><button type="button" id="concCancelar">Cancelar</button><button class="primario" type="submit">Conciliar</button></div></form></dialog>
 <dialog id="dlgLancar" class="pequeno"><form id="formLancar" novalidate><h2>Lançar a partir do extrato</h2><p class="muted" id="lancarInfo"></p><div class="campos"><label class="larga" id="lancarPessoaR">Nome<input name="pessoa" maxlength="80" autocomplete="off"></label>
 <label class="larga" id="lancarTipoR">Tipo de conta<select name="tipo"></select></label></div><p class="erro" id="lancarErro" role="alert"></p><div class="rodape-dlg"><button type="button" id="lancarCancelar">Cancelar</button><button class="primario" type="submit">Lançar e conciliar</button></div></form></dialog>`);
let concAtual = null, lancarAtual = null;
function abrirConciliar(l, depois) {
 const c = candidatosExtrato(l);
 concAtual = {l, c, depois};
 el('concInfo').textContent = `${dataBr(l.data)} · ${l.descricao || '(sem descrição)'} · ${brl(l.valor)}. Escolha o título que este lançamento quitou${l.valor > 0 ? ' (a receber)' : ' (a pagar)'}. Se o valor for menor que o saldo, a baixa fica parcial.`;
 el('concLista').innerHTML = c.length ? `<table><thead><tr><th></th><th>${l.valor > 0 ? 'Cliente' : 'Fornecedor'}</th><th>Título</th><th>Vencimento</th><th>Saldo</th><th>Sugestão</th></tr></thead><tbody>${c.map((x, i) => `<tr><td><input type="radio" name="cand" value="${i}" ${i === 0 && (x.exato || x.nomeOk) ? 'checked' : ''}></td><td>${esc(x.t.cliente ?? x.t.fornecedor)}</td><td>${esc(x.t.titulo)}</td><td>${dataBr(x.t.vencimento)}</td><td class="num">${brl(x.saldo)}</td><td>${x.exato ? 'Valor igual' : 'Baixa parcial'}${x.nomeOk ? ' · nome parecido' : ''}</td></tr>`).join('')}</tbody></table>` : '<p class="vazio">Nenhum título em aberto com saldo suficiente. Use “Lançar” para criar o lançamento a partir do extrato.</p>';
 el('concErro').textContent = '';
 abrirDialogo(el('dlgConc'));
}
el('concCancelar').onclick = () => el('dlgConc').close();
el('formConc').onsubmit = e => {
 e.preventDefault();
 seguro('conciliar', () => {
  const r = el('formConc').querySelector('input[name=cand]:checked');
  if (!r) { el('concErro').textContent = 'Escolha um título da lista.'; return; }
  const x = concAtual.c[Number(r.value)];
  try { conciliarLinha(concAtual.l, x.tab, x.t.id); } catch (err) { el('concErro').textContent = err.message; return; }
  el('dlgConc').close(); aviso('Lançamento conciliado.'); concAtual.depois?.();
 });
};
function abrirLancar(l, depois) {
 lancarAtual = {l, depois};
 const credito = l.valor > 0, f = el('formLancar').elements;
 el('lancarInfo').textContent = `${dataBr(l.data)} · ${l.descricao || '(sem descrição)'} · ${brl(l.valor)}. Cria ${credito ? 'uma conta a receber' : 'uma conta a pagar'} já quitada.`;
 el('lancarPessoaR').firstChild.textContent = credito ? 'Cliente ou origem' : 'Fornecedor ou destino';
 f.pessoa.value = (l.descricao || '').slice(0, 60);
 f.tipo.innerHTML = opcoesTiposConta().map(o => `<option value="${esc(o[0])}">${esc(o[1])}</option>`).join('');
 el('lancarTipoR').hidden = credito; el('lancarErro').textContent = '';
 abrirDialogo(el('dlgLancar')); f.pessoa.focus();
}
el('lancarCancelar').onclick = () => el('dlgLancar').close();
el('formLancar').onsubmit = e => {
 e.preventDefault();
 seguro('lancar', () => {
  const {l, depois} = lancarAtual, f = el('formLancar').elements, credito = l.valor > 0, tab = credito ? 'contasReceber' : 'contasPagar', quem = credito ? 'cliente' : 'fornecedor';
  if (!f.pessoa.value.trim()) { el('lancarErro').textContent = 'Informe o nome.'; return; }
  const alvo = Math.abs(l.valor), baixa = {id:novoId(), data:l.data, em:l.data + 'T12:00:00', valor:alvo, forma:'Extrato bancário', contaId:l.contaId, origem:'extrato', extratoId:l.id};
  const t = tabela(tab).salvar({[quem]:f.pessoa.value.trim(), titulo:'Lançado pelo extrato: ' + (l.descricao || '').slice(0, 60), ...(credito ? {} : {tipo:f.tipo.value}), emissao:l.data, vencimento:l.data, valor:alvo, baixas:[baixa], pago:alvo, dataPagamento:baixa.em, forma:baixa.forma});
  tabela('extrato').salvar({...tabela('extrato').porId(l.id), conciliado:true, ignorado:false, vinculo:{tab, id:t.id, baixaId:baixa.id, criado:true}});
  el('dlgLancar').close(); aviso('Lançamento criado e conciliado.'); depois?.();
 });
};

function telaConciliacao() {
 const contas = tabela('contasCorrentes').todos();
 if (!contas.some(c => c.id === conc.conta)) conc.conta = (contas.find(c => c.tipo === 'Banco') ?? contas[0])?.id ?? '';
 tela.innerHTML = cabecalho(ic.financeiro, [['Financeiro', '#financeiro'], ['Conciliação bancária']]) + `<p class="muted">Importe o extrato do banco (OFX ou CSV). A 2kStore sugere o título que cada lançamento quitou; você confirma, ajusta ou lança o que não existe.</p>
  ${contas.length ? '' : '<p class="aviso-bloco">Cadastre antes uma conta corrente em <a href="#financeiro/conta-corrente">Financeiro › Conta corrente</a> (tipo Banco).</p>'}
  <div class="barra-ferramentas"><label class="busca-local">Conta<select id="cnConta">${contas.map(c => `<option value="${esc(c.id)}" ${c.id === conc.conta ? 'selected' : ''}>${esc(c.descricao)}</option>`).join('')}</select></label>
  <button class="btn-barra primario" id="cnImportar" type="button">${bi.exportar}<span>Importar extrato</span></button><input id="cnArquivo" type="file" accept=".ofx,.qfx,.csv,.txt" multiple hidden>
  <button class="btn-barra" id="cnAuto" type="button">${bi.salvar}<span>Conciliar automaticamente</span></button><button class="btn-barra" id="cnCsv" type="button">${bi.exportar}<span>Exportar CSV</span></button>
  <button class="btn-barra" id="cnLimpar" type="button">${bi.excluir}<span>Limpar pendentes</span></button></div>
  <div class="barra-ferramentas"><label class="busca-local">Mostrar<select id="cnFiltro">${[['pendente', 'Pendentes'], ['conciliado', 'Conciliados'], ['ignorado', 'Ignorados'], ['todos', 'Todos']].map(([k, r]) => `<option value="${k}" ${conc.filtro === k ? 'selected' : ''}>${r}</option>`).join('')}</select></label>
  <label class="busca-local">De<input type="date" id="cnDe" value="${conc.de}"></label><label class="busca-local">Até<input type="date" id="cnAte" value="${conc.ate}"></label><label class="busca-local"><span class="so-leitor">Pesquisar</span><input id="cnBusca" type="search" placeholder="Pesquisar" value="${esc(conc.texto)}"></label></div>
  <div id="cnResumo" class="g2"></div><div class="tabela-area"><table><thead><tr><th>Data</th><th>Descrição</th><th>Valor</th><th>Situação</th><th>Vínculo</th><th>Ações</th></tr></thead><tbody id="cnLinhas"></tbody></table><p class="vazio" id="cnVazio" hidden></p></div><p class="muted" id="cnArq"></p>`;
 const lista = () => tabela('extrato').todos().filter(l => l.contaId === conc.conta);
 const desenhar = () => {
  const todas = lista(), t = norm(conc.texto.trim());
  const vis = todas.filter(l => (conc.filtro === 'todos' || situacaoExtrato(l).toLowerCase().startsWith(conc.filtro.slice(0, 5))) && (!conc.de || l.data >= conc.de) && (!conc.ate || l.data <= conc.ate) && (!t || norm(l.descricao + ' ' + brl(l.valor)).includes(t))).sort((a, b) => b.data.localeCompare(a.data));
  const cx = x => `<div class="bloco"><h3>${x[0]}</h3><strong>${x[1]}</strong></div>`;
  el('cnResumo').innerHTML = [['Lançamentos', String(todas.length)], ['Conciliados', String(todas.filter(l => l.conciliado).length)], ['Pendentes', String(todas.filter(l => !l.conciliado && !l.ignorado).length)],
   ['Entradas', brl(somar(todas.filter(l => l.valor > 0), l => l.valor))], ['Saídas', brl(somar(todas.filter(l => l.valor < 0), l => l.valor))], ['Entradas pendentes', brl(somar(todas.filter(l => l.valor > 0 && !l.conciliado && !l.ignorado), l => l.valor))]].map(cx).join('');
  el('cnLinhas').innerHTML = vis.slice(0, 500).map(l => {
   const v = l.vinculo, tit = v ? tabela(v.tab).porId(v.id) : null, sug = !l.conciliado && !l.ignorado ? candidatosExtrato(l)[0] : null;
   const acoes = l.conciliado ? `<button class="btn-barra" data-a="desfazer" data-id="${esc(l.id)}" type="button">Desfazer</button>` : l.ignorado ? `<button class="btn-barra" data-a="reabrir" data-id="${esc(l.id)}" type="button">Reabrir</button>`
    : `<button class="btn-barra" data-a="conciliar" data-id="${esc(l.id)}" type="button">Conciliar</button><button class="btn-barra" data-a="lancar" data-id="${esc(l.id)}" type="button">Lançar</button><button class="btn-barra" data-a="ignorar" data-id="${esc(l.id)}" type="button">Ignorar</button>`;
   return `<tr><td>${dataBr(l.data)}</td><td>${esc(l.descricao)}</td><td class="num"><b class="${l.valor < 0 ? 'erro' : ''}">${brl(l.valor)}</b></td><td>${situacaoExtrato(l)}</td>
    <td>${tit ? esc((tit.cliente ?? tit.fornecedor) + ' · ' + tit.titulo) : sug && (sug.exato || sug.nomeOk) ? `<small>Sugestão: ${esc((sug.t.cliente ?? sug.t.fornecedor) + ' · ' + sug.t.titulo)}</small>` : ''}</td><td>${acoes}</td></tr>`;
  }).join('');
  el('cnVazio').hidden = vis.length > 0;
  el('cnVazio').textContent = todas.length ? 'Nenhum lançamento neste filtro.' : 'Nenhum extrato importado nesta conta. Use “Importar extrato”.';
  const ult = tabela('extratoArquivos').todos().filter(a => a.contaId === conc.conta).sort((a, b) => b.em.localeCompare(a.em))[0];
  el('cnArq').textContent = (ult ? `Último arquivo: ${ult.arquivo} · ${ult.novos} novo(s), ${ult.repetidos} já importado(s)${ult.saldo != null ? ' · saldo final no arquivo ' + brl(ult.saldo) : ''}.` : '') + (vis.length > 500 ? ' Mostrando os 500 primeiros; use os filtros.' : '');
 };
 el('cnConta').onchange = e => { conc.conta = e.target.value; desenhar(); };
 el('cnFiltro').onchange = e => { conc.filtro = e.target.value; desenhar(); };
 el('cnDe').onchange = e => { conc.de = e.target.value; desenhar(); }; el('cnAte').onchange = e => { conc.ate = e.target.value; desenhar(); };
 el('cnBusca').oninput = e => { conc.texto = e.target.value; desenhar(); };
 el('cnImportar').onclick = () => { if (!conc.conta) { aviso('Cadastre e escolha uma conta corrente antes de importar.', true); return; } el('cnArquivo').click(); };
 el('cnArquivo').onchange = e => seguro('importar-extrato', async () => {
  const arquivos = [...e.target.files]; e.target.value = '';
  let novos = 0, rep = 0; const erros = [];
  for (const f of arquivos) { try { const r = importarLancamentos(conc.conta, f.name, await lerExtrato(f)); novos += r.novos; rep += r.repetidos; } catch (err) { erros.push(`${f.name}: ${err.message}`); } }
  if (erros.length) orientar('Conciliação', erros);
  if (novos || rep) aviso(`${novos} lançamento(s) importado(s)${rep ? `, ${rep} já existia(m)` : ''}.`);
  desenhar();
 });
 el('cnAuto').onclick = () => seguro('conciliar-auto', () => { const n = conciliarAuto(conc.conta); aviso(n ? `${n} lançamento(s) conciliado(s) automaticamente.` : 'Nenhum lançamento com correspondência segura. Concilie os demais manualmente.', !n); desenhar(); });
 el('cnCsv').onclick = () => seguro('exportar-conciliacao', () => {
  const l = lista().sort((a, b) => a.data.localeCompare(b.data));
  baixarArquivo('﻿' + ['Data;Descrição;Valor;Situação;Vínculo', ...l.map(x => [dataBr(x.data), x.descricao, reais(x.valor), situacaoExtrato(x), x.vinculo ? (tabela(x.vinculo.tab).porId(x.vinculo.id)?.titulo ?? '') : ''].map(celulaCsv).join(';'))].join('\r\n'), 'conciliacao-bancaria.csv');
 });
 el('cnLimpar').onclick = () => seguro('limpar-extrato', async () => {
  const p = lista().filter(l => !l.conciliado);
  if (!p.length) { aviso('Não há lançamentos pendentes ou ignorados.'); return; }
  if (!(await confirmar(`Remover ${p.length} lançamento(s) não conciliado(s) desta conta? Os conciliados ficam. Você pode importar o arquivo de novo.`, {titulo:'Limpar pendentes', ok:'Remover', perigo:true}))) return;
  const ids = new Set(p.map(x => x.id)); tabela('extrato').substituir(tabela('extrato').todos().filter(x => !ids.has(x.id))); aviso('Lançamentos removidos.'); desenhar();
 });
 el('cnLinhas').onclick = e => {
  const b = e.target.closest('[data-a]'); if (!b) return;
  const l = tabela('extrato').porId(b.dataset.id); if (!l) return;
  seguro('conciliacao', () => {
   if (b.dataset.a === 'conciliar') abrirConciliar(l, desenhar);
   else if (b.dataset.a === 'lancar') abrirLancar(l, desenhar);
   else if (b.dataset.a === 'ignorar') { tabela('extrato').salvar({...l, ignorado:true}); desenhar(); }
   else if (b.dataset.a === 'reabrir') { tabela('extrato').salvar({...l, ignorado:false}); desenhar(); }
   else if (b.dataset.a === 'desfazer') { desfazerConciliacao(l); aviso('Conciliação desfeita.'); desenhar(); }
  });
 };
 definirBusca('Procurando algo?', () => {});
 desenhar();
}

// ---------- menus, rotas e relatório ----------
cad('financeiro/contas-a-receber', 'contasReceber', 'financeiro');
cad('financeiro/contas-a-pagar', 'contasPagar', 'financeiro');
cad('financeiro/liquidacoes', 'liquidacoes', 'financeiro');
rota('financeiro/pendencias', {nome:'Central de pendências', icone:'financeiro', tipo:'custom', pai:'financeiro', tela:() => telaPendencias()});
rota('financeiro/conciliacao', {nome:'Conciliação bancária', icone:'financeiro', tipo:'custom', pai:'financeiro', tela:() => telaConciliacao()});
rotas.financeiro.itens = ['financeiro/pendencias', 'financeiro/contas-a-receber', 'financeiro/contas-a-pagar', 'financeiro/conciliacao', 'financeiro/liquidacoes', 'financeiro/tipo-de-contas-a-pagar', 'financeiro/conta-corrente', 'financeiro/plano-de-pagamento', 'financeiro/especies'];
relatoriosCatalogo.push({id:'conciliacao-bancaria', grupo:'Financeiro', nome:'Conciliação bancária', desc:'Extrato importado × títulos baixados.', icone:'financeiro', gerar() {
 const nomeConta = new Map(tabela('contasCorrentes').todos().map(c => [c.id, c.descricao])), l = tabela('extrato').todos().filter(x => noPeriodo(x.data)).sort((a, b) => a.data.localeCompare(b.data));
 return {titulo:'Conciliação bancária', arquivo:'conciliacao-bancaria', subtitulo:periodoTxt() + (l.length ? '' : SEM), colunas:[C('Data'), C('Conta'), C('Descrição'), C('Valor', 'moeda'), C('Situação'), C('Vínculo')],
  linhas:l.map(x => [dataBr(x.data), nomeConta.get(x.contaId) ?? '', x.descricao, x.valor, situacaoExtrato(x), x.vinculo ? (tabela(x.vinculo.tab).porId(x.vinculo.id)?.titulo ?? '') : '']),
  resumo:[['Entradas', brl(somar(l.filter(x => x.valor > 0), x => x.valor))], ['Saídas', brl(somar(l.filter(x => x.valor < 0), x => x.valor))], ['Pendentes', String(l.filter(x => !x.conciliado && !x.ignorado).length)]]};
}});
