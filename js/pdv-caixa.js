'use strict';
// 2KPDV: funções do caixa. Sangria, reforço, resumo e fechamento, troca/devolução, cancelar/alterar/reimprimir/emitir cupom,
// vendas salvas, entrega, cliente, consulta de preço e as configurações de impressora, balança e fiscal.
// Os códigos da lista de funcionalidades são os mesmos do KStore (digite o código no campo e tecle Enter, ou use F12).

// ---------- configurações por computador ----------
const PDV_IMPRESSORA = {ativa:true, confirmar:false, tipo:'SPOOL', impressora:'', modelo:'Texto', corte:'Parcial', colunas:48, espacoLinhas:0, buffer:0, linhasEntre:0, mEsq:0, mDir:0, codificacao:'850', tipoFiscal:'Normal', bobina:'80mm', confEntrega:true, confConta:true, mostrarBarras:false, confRecibo:false, pixImprimir:false, pixLargura:6};
const impressoraCfg = () => ({...PDV_IMPRESSORA, ...armazem.ler('2kstore.pdv.impressora', {})});

// ---------- montagem de campos e listas ----------
const campoPdv = (c, val) => c.t === 'chk' ? `<label class="chave"><input type="checkbox" name="${c.n}" ${val ? 'checked' : ''}> ${esc(c.r)}</label>`
 : c.t === 'sel' ? `<label>${esc(c.r)}<select name="${c.n}">${c.op.map(o => `<option value="${esc(o)}" ${String(o) === String(val) ? 'selected' : ''}>${esc(c.rot?.[o] ?? o)}</option>`).join('')}</select></label>`
 : `<label>${esc(c.r)}<input name="${c.n}" ${c.t === 'num' ? 'inputmode="numeric"' : ''} value="${esc(val ?? '')}" autocomplete="off"></label>`;
const valorCampoPdv = (c, v) => c.t === 'chk' ? v[c.n] === 'on' : c.t === 'num' ? Math.max(0, Math.floor(Number(String(v[c.n]).replace(',', '.')) || 0)) : String(v[c.n] ?? '').trim();
async function configPdv({titulo, chave, atual, campos, aviso: nota = '', extra = '', aoAbrir = null}) {
 const v = await janelaPdv({titulo, ok:'Salvar', aviso:nota, corpo:`<div class="grade2">${campos.map(c => campoPdv(c, atual[c.n])).join('')}</div>${extra}`, aoAbrir});
 if (!v) return null;
 const novo = {...atual}; for (const c of campos) novo[c.n] = valorCampoPdv(c, v);
 armazem.gravar(chave, novo); msgPdv('Configuração salva.'); return novo;
}
// Lista com busca. linhas: [{c:[células], busca:'texto'}]. Devolve o índice escolhido, ou null.
async function listaPdv({titulo, cols, linhas, ok = 'Escolher', busca = true, exigeSelecao = true, acoes = [], vazio = 'Não há conteúdo na tabela', aviso: nota = '', largura = 'min(900px,96vw)'}) {
 let vis = linhas.map((_, i) => i), sel = 0;
 const v = await janelaPdv({titulo, ok, aviso:nota, validar:() => (exigeSelecao && !vis.length ? 'Nada para escolher.' : ''),
  corpo:`${acoes.length ? `<div class="linha" style="justify-content:flex-end">${acoes.map((a, n) => `<button type="button" class="botao" data-a="${n}">${esc(a.t)}</button>`).join('')}</div>` : ''}${busca ? '<label>Pesquisar<input name="q" id="lsQ" autocomplete="off" autofocus></label>' : ''}<div style="max-height:46vh;overflow:auto"><table><thead><tr>${cols.map(c => `<th class="${c.n ? 'n' : ''}">${esc(c.t)}</th>`).join('')}</tr></thead><tbody id="lsL"></tbody></table></div>`,
  aoAbrir(d) {
   d.style.width = largura;
   const des = () => { d.querySelector('#lsL').innerHTML = vis.length ? vis.map((i, n) => `<tr data-n="${n}" class="${n === sel ? 'pdv-sel' : ''}">${linhas[i].c.map((x, k) => `<td class="${cols[k]?.n ? 'n' : ''}">${esc(x)}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="${cols.length}" class="mudo" style="text-align:center;padding:24px">${esc(vazio)}</td></tr>`; d.querySelector(`#lsL .pdv-sel`)?.scrollIntoView({block:'nearest'}); };
   const filtra = () => { const q = norm(d.querySelector('#lsQ')?.value.trim() ?? ''); vis = linhas.map((_, i) => i).filter(i => !q || norm(linhas[i].busca ?? linhas[i].c.join(' ')).includes(q)); sel = Math.min(sel, Math.max(0, vis.length - 1)); des(); };
   d.querySelector('#lsQ')?.addEventListener('input', () => { sel = 0; filtra(); });
   d.addEventListener('keydown', e => { if (e.key === 'ArrowDown' && sel < vis.length - 1) { sel++; des(); e.preventDefault(); } if (e.key === 'ArrowUp' && sel > 0) { sel--; des(); e.preventDefault(); } });
   d.querySelector('#lsL').onclick = e => { const tr = e.target.closest('tr[data-n]'); if (tr) { sel = Number(tr.dataset.n); des(); } };
   d.querySelector('#lsL').ondblclick = e => { if (e.target.closest('tr[data-n]')) d.querySelector('form').requestSubmit(); };
   d.querySelectorAll('[data-a]').forEach(b => { b.onclick = () => acoes[Number(b.dataset.a)].fn(vis.map(i => linhas[i])); });
   des();
  }});
 return v === null || !vis.length ? null : vis[sel];
}
const tabelaHtmlPdv = (cols, linhas) => `<table border="1" cellspacing="0" cellpadding="4" style="border-collapse:collapse;width:100%;font:12px Arial"><thead><tr>${cols.map(c => `<th>${esc(c.t)}</th>`).join('')}</tr></thead><tbody>${linhas.map(l => `<tr>${l.c.map(x => `<td>${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table>`;
const imprimirListaPdv = (titulo, cols, linhas) => imprimirHtml(`<h3>${esc(titulo)}</h3><p>${esc(config.marca)} · ${dataHoraBr(new Date().toISOString())}</p>${tabelaHtmlPdv(cols, linhas)}`, titulo, 'body{font:12px Arial;margin:10mm}', '@page{margin:8mm}');
const enviarListaPdv = (titulo, cols, linhas) => abrirEnvio({titulo, mensagem:`${titulo}\n` + linhas.map(l => l.c.join(' | ')).join('\n') + `\n\n${config.marca}`, canal:'whatsapp'});

// ---------- vendas: dados e escolha ----------
const horaVenda = v => CALC.local(v.data).slice(11, 16); // hora no fuso da loja
const formasTexto = v => (v.pagamentos ?? []).map(p => '- ' + p.forma).join(' ');
const COLS_VENDA = [{t:'Cód.'}, {t:'Data'}, {t:'Hora'}, {t:'Cliente'}, {t:'Formas de pagamento'}, {t:'Total', n:true}, {t:'Nota'}];
const linhaVenda = v => ({c:[String(v.numero), dataBr(v.data), horaVenda(v), v.clienteNome || '', formasTexto(v), brl(v.total), v.fiscal === 'autorizada' ? 'NFC-e' : v.fiscal === 'pendente' ? 'pendente' : ''], busca:`${v.numero} ${v.clienteNome} ${formasTexto(v)}`});
function vendasDoDiaPdv(filtro = () => true, dia = hoje()) {
 // Caixa reaberto de outro dia: as vendas são as daquele caixa (para cancelar, alterar ou reimprimir).
 if (pdv.caixa?.reaberturas?.length && CALC.diaLocal(pdv.caixa.data) !== dia) return tabela('vendas').todos().filter(v => (v.caixaSessao === pdv.caixa.id || (String(v.caixa) === caixaNumero() && CALC.diaLocal(v.data) === dia)) && filtro(v)).sort((a, b) => b.data.localeCompare(a.data));
 return tabela('vendas').todos().filter(v => String(v.caixa) === caixaNumero() && CALC.diaLocal(v.data) === dia && filtro(v)).sort((a, b) => b.data.localeCompare(a.data));
}
async function escolherVendaPdv({titulo, ok, filtro = v => v.status === 'concluida'}) {
 const l = vendasDoDiaPdv(filtro), i = await listaPdv({titulo, ok, cols:COLS_VENDA, linhas:l.map(linhaVenda), vazio:'Não há venda de hoje neste caixa.'});
 return i === null ? null : l[i];
}
// Estoque de um item vendido ou devolvido (sinal + devolve ao estoque). Produto composto mexe nos componentes.
function moverEstoqueProduto(p, qtd, motivo, tipo) {
 if (p.flags.estoqueComposto && p.componentes?.length) for (const c of p.componentes) movimentar(c.produtoId, tipo, Math.round(c.qtd * qtd * 1000) / 1000, motivo, {permiteNegativo:true});
 else movimentar(p, tipo, qtd, motivo, {permiteNegativo:true});
}
function anularVendaGravada(v, motivo, status = 'cancelada') {
 for (const i of v.itens ?? []) { try { const p = porIdProduto(i.produtoId); if (p) moverEstoqueProduto(p, i.qtd, `${status === 'alterada' ? 'Alteração' : 'Cancelamento'} da venda ${v.numero}`, 'cancelamento'); } catch (e) { logErros.gravar('pdv-estorno', e.message, e.stack); } }
 for (const c of tabela('contasReceber').todos().filter(x => x.vendaId === v.id)) tabela('contasReceber').remover(c.id);
 tabela('vendas').salvar({id:v.id, status, motivo, autorizadoPor:v.autorizadoAgora || nomeUsuario(), canceladaEm:new Date().toISOString()});
}

// ---------- caixa: números ----------
const formaDinheiroPdv = () => formasAtivas().find(f => f.tipo === 'Dinheiro')?.descricao ?? 'DINHEIRO';
const movsCaixaPdv = c => tabela('caixaMov').todos().filter(m => m.caixaId === c.id).sort((a, b) => a.data.localeCompare(b.data));
function recalcularCaixaPdv(c) {
 const m = movsCaixaPdv(c);
 return tabela('caixas').salvar({id:c.id, sangrias:somar(m.filter(x => x.tipo === 'sangria'), x => x.valor), suprimentos:somar(m.filter(x => x.tipo === 'reforco'), x => x.valor)});
}
function formasDoCaixaPdv(c) {
 const din = formaDinheiroPdv(), mapa = new Map(), add = (f, v) => mapa.set(f, (mapa.get(f) || 0) + v);
 mapa.set(din, 0);
 for (const v of vendasDoCaixa(c)) for (const p of v.pagamentos ?? []) add(p.forma, p.valor);
 if (c.fundoSoma !== false) add(din, c.abertura || 0); // fundo que não soma fica fora do saldo (Configurações do PDV › Fundo de caixa)
 for (const m of movsCaixaPdv(c)) add(m.forma || din, (m.tipo === 'reforco' ? 1 : -1) * m.valor);
 return [...mapa].map(([forma, calculado]) => ({forma, calculado}));
}
function caixaDoResumoPdv() { return pdv.caixa ?? tabela('caixas').todos().filter(c => String(c.caixa) === caixaNumero()).sort((a, b) => b.data.localeCompare(a.data))[0] ?? null; }
function dadosResumoPdv(c) {
 const todas = tabela('vendas').todos().filter(v => v.caixaSessao === c.id), vs = todas.filter(v => v.status === 'concluida'), movs = movsCaixaPdv(c), soma = t => somar(movs.filter(m => m.tipo === t), m => m.valor);
 const bruto = somar(vs, v => somar(v.itens, i => Math.round(i.qtd * i.preco))), desc = somar(vs, v => somar(v.itens, i => i.desconto || 0)), taxas = somar(vs, v => v.entrega?.taxa || 0);
 const ent = vs.filter(v => v.canal === 'delivery'), devol = soma('devolucao');
 return {c, vs, movs, bruto, desc, taxas, cancelados:somar(todas.filter(v => v.status === 'cancelada'), v => v.total), fundo:c.abertura || 0, fundoSoma:c.fundoSoma !== false, sangria:soma('sangria'), reforco:soma('reforco'), devol, entregas:ent.length, entregasTotal:taxas,
  servico:somar(vs, v => v.taxaServico?.valor || 0), couvert:somar(vs, v => v.couvert?.valor || 0),
  liquido:bruto - desc + taxas + somar(vs, v => (v.taxaServico?.valor || 0) + (v.couvert?.valor || 0)) - devol, formas:formasDoCaixaPdv(c)};
}
const CANAIS_PDV = {balcao:'Balcão', mesa:'Mesa', comanda:'Comanda', delivery:'Delivery', app:'Aplicativo'};
const horaMov = m => new Date(m.data).toLocaleTimeString('pt-BR', {hour:'2-digit', minute:'2-digit'});
function abasResumoPdv(r) {
 const c = r.c, inf = f => (c.declarado && f in c.declarado ? brl(c.declarado[f]) : '—'), dif = f => (c.declarado && f in c.declarado ? brl(c.declarado[f] - r.formas.find(x => x.forma === f).calculado) : '—');
 const porCanal = {}; for (const v of r.vs) { const k = CANAIS_PDV[v.canal] ?? v.canal; (porCanal[k] ??= {q:0, t:0}); porCanal[k].q++; porCanal[k].t += v.total; }
 const porAtend = {}; for (const v of r.vs) { const k = v.vendedor || v.operador || '—'; (porAtend[k] ??= {q:0, t:0, x:0}); porAtend[k].q += v.itens.length; porAtend[k].t += somar(v.itens, i => Math.round(i.qtd * i.preco) - (i.desconto || 0)); porAtend[k].x += v.entrega?.taxa || 0; }
 return [
  {id:'formas', t:'Formas de pagamento', cols:[{t:'Forma de pagamento'}, {t:'Calculado', n:true}, {t:'Informado', n:true}, {t:'Diferença', n:true}], linhas:r.formas.map(f => ({c:[f.forma, brl(f.calculado), inf(f.forma), dif(f.forma)]}))},
  {id:'pagamentos', t:'Pagamentos', cols:[{t:'Tipo de pagamento'}, {t:'Valor', n:true}, {t:'Observação'}], linhas:r.movs.filter(m => m.tipo === 'devolucao').map(m => ({c:['Devolução', brl(m.valor), m.motivo || '']}))},
  {id:'receb', t:'Recebimentos de contas', cols:[{t:'Valor recebido', n:true}], linhas:[]},
  {id:'sangrias', t:'Sangrias', cols:[{t:'Forma de pagamento'}, {t:'Aut.'}, {t:'Observação'}, {t:'Horário'}, {t:'Valor', n:true}], linhas:r.movs.filter(m => m.tipo === 'sangria').map(m => ({c:[m.forma, m.autorizadoPor || m.usuario || '', m.motivo || '', horaMov(m), brl(m.valor)]}))},
  {id:'fundos', t:'Fundos de caixa', cols:[{t:'Forma de pagamento'}, {t:'Observação'}, {t:'Horário'}, {t:'Valor', n:true}], linhas:[{c:[formaDinheiroPdv(), 'Abertura do caixa', new Date(c.data).toLocaleTimeString('pt-BR', {hour:'2-digit', minute:'2-digit'}), brl(r.fundo)]}, ...r.movs.filter(m => m.tipo === 'reforco').map(m => ({c:[m.forma, m.motivo || 'Reforço de caixa', horaMov(m), brl(m.valor)]}))]},
  {id:'modulos', t:'Venda Módulos', cols:[{t:'Módulo'}, {t:'Quantidade', n:true}, {t:'Total', n:true}], linhas:Object.entries(porCanal).map(([k, x]) => ({c:[k, String(x.q), brl(x.t)]}))},
  {id:'taxas', t:'Taxa de serviço e couvert', cols:[{t:'Garçom'}, {t:'Contas', n:true}, {t:'Taxa de serviço', n:true}, {t:'Couvert', n:true}], linhas:garconsDoCaixa(r.vs).map(g => ({c:[g.nome, String(g.contas), brl(g.servico), brl(g.couvert)]}))}
 ];
}
const garconsDoCaixa = vs => { const m = new Map(); for (const v of vs.filter(x => x.taxaServico?.valor || x.couvert?.valor || x.mesa)) { const k = v.garcom || v.vendedor || v.operador || '—', g = m.get(k) ?? {nome:k, contas:0, itens:0, produtos:0, servico:0, couvert:0}; g.contas++; g.itens += (v.itens ?? []).reduce((t, i) => t + (i.qtd || 0), 0); g.produtos += (v.itens ?? []).reduce((t, i) => t + Math.round(i.qtd * i.preco) - (i.desconto || 0), 0); g.servico += v.taxaServico?.valor || 0; g.couvert += v.couvert?.valor || 0; m.set(k, g); } return [...m.values()].sort((a, b) => b.servico - a.servico); };
const totaisResumoPdv = r => [['Valor bruto', r.bruto], ['Cupons cancelados', r.cancelados], ['Taxa de serviço', r.servico], ['Couvert artístico', r.couvert], ['Descontos', r.desc], ['Fundo de caixa', r.fundo], ['Sangria', r.sangria], ['Recebimento de contas', 0], ['Entregas', r.entregasTotal, `${r.entregas} entregas(s)`], ['Pagamentos', r.devol], ['Valor líquido', r.liquido]];
function resumoHtmlPdv(r) {
 return `<h3>Resumo de caixa</h3><p>Funcionário: ${esc(r.c.operador)}<br>Data: ${dataBr(r.c.data)}<br>Caixa: ${esc(r.c.caixa)}<br>Turno: ${esc(r.c.turno || '1')}</p>` + abasResumoPdv(r).map(a => `<h4>${esc(a.t)}</h4>${a.linhas.length ? tabelaHtmlPdv(a.cols, a.linhas) : '<p>—</p>'}`).join('')
  + '<table style="font:13px Arial;margin-top:8px">' + totaisResumoPdv(r).map(([t, v, x]) => `<tr><td><b>${esc(t)}:</b></td><td>${brl(v)}${x ? ' - (' + esc(x) + ')' : ''}</td></tr>`).join('') + '</table>';
}
const resumoTextoPdv = r => `RESUMO DE CAIXA ${r.c.caixa} · ${dataBr(r.c.data)}\nFuncionário: ${r.c.operador}\n` + totaisResumoPdv(r).map(([t, v]) => `${t}: ${brl(v)}`).join('\n') + '\n\nFormas de pagamento:\n' + r.formas.map(f => `${f.forma}: ${brl(f.calculado)}`).join('\n') + `\n\n${config.marca}`;
async function resumoCaixaPdv() {
 const c = caixaDoResumoPdv(); if (!c) { msgPdv('Ainda não há caixa aberto neste computador.', true); return; }
 const r = dadosResumoPdv(c), abas = abasResumoPdv(r); let atual = 0;
 await janelaPdv({titulo:'Resumo de caixa', ok:'Fechar',
  corpo:`<div class="linha" style="justify-content:flex-end"><button type="button" class="botao" id="rsImp">Imprimir</button><button type="button" class="botao" id="rsXls">Excel</button><button type="button" class="botao" id="rsPdf">PDF</button><button type="button" class="botao" id="rsEnv">Enviar</button></div>
   <p style="margin:0;font-weight:700;line-height:1.5">Funcionário: ${esc(c.operador)}<br>Data: ${dataBr(c.data)}<br>Caixa: ${esc(c.caixa)}<br>Turno: ${esc(c.turno || '1')}</p>
   <div class="abas" id="rsAbas" role="tablist">${abas.map((a, n) => `<button type="button" role="tab" data-n="${n}">${esc(a.t)}</button>`).join('')}</div><div style="min-height:90px;max-height:22vh;overflow:auto" id="rsT"></div>
   <div style="text-align:right;font-weight:800;font-size:17px;line-height:1.5">${totaisResumoPdv(r).map(([t, v, x]) => `${esc(t)}: ${brl(v)}${x ? ' - (' + esc(x) + ')' : ''}`).join('<br>')}</div>`,
  aoAbrir(d) {
   d.style.width = 'min(920px,96vw)';
   const des = () => { const a = abas[atual]; d.querySelectorAll('#rsAbas button').forEach((b, n) => b.setAttribute('aria-selected', n === atual)); d.querySelector('#rsT').innerHTML = `<table><thead><tr>${a.cols.map(x => `<th class="${x.n ? 'n' : ''}">${esc(x.t)}</th>`).join('')}</tr></thead><tbody>${a.linhas.map(l => `<tr>${l.c.map((x, k) => `<td class="${a.cols[k].n ? 'n' : ''}">${esc(x)}</td>`).join('')}</tr>`).join('')}</tbody></table>`; };
   d.querySelector('#rsAbas').onclick = e => { const b = e.target.closest('[data-n]'); if (b) { atual = Number(b.dataset.n); des(); } };
   const imprimir = () => imprimirFechamentoCaixa(c, false, true);
   d.querySelector('#rsImp').onclick = imprimir; d.querySelector('#rsPdf').onclick = imprimir;
   d.querySelector('#rsXls').onclick = () => baixarArquivo([['Resumo de caixa', c.caixa, dataBr(c.data), c.operador], [], ...totaisResumoPdv(r).map(([t, v]) => [t, reais(v)]), [], ['Forma de pagamento', 'Calculado', 'Informado', 'Diferença'], ...abas[0].linhas.map(l => l.c)].map(l => l.map(x => `"${String(x).replace(/"/g, '""')}"`).join(';')).join('\r\n'), `resumo-caixa-${c.caixa}-${c.data.slice(0, 10)}.csv`);
   d.querySelector('#rsEnv').onclick = () => abrirEnvio({titulo:'Resumo de caixa', mensagem:resumoTextoPdv(r), canal:'whatsapp'});
   des();
  }});
}

// ---------- sangria, reforço e fechamento ----------
async function escolherFormaPdv() {
 const f = formasAtivas(), i = await listaPdv({titulo:'Formas de pagamento', cols:[{t:'Código'}, {t:'Descrição'}], linhas:f.map(x => ({c:[String(x.codigo ?? ''), x.descricao]}))});
 return i === null ? null : f[i];
}
const achaFormaPdv = cod => formasAtivas().find(f => String(f.codigo) === String(cod).trim());
function campoFormaValorPdv(d, inicial) {
 const cod = d.querySelector('[name=cod]'), nome = d.querySelector('[name=nome]');
 const por = f => { cod.value = f ? (f.codigo ?? '') : ''; nome.value = f ? f.descricao : ''; };
 por(inicial); cod.addEventListener('input', () => { const f = achaFormaPdv(cod.value); nome.value = f ? f.descricao : ''; });
 cod.addEventListener('keydown', async e => { if (e.key === 'F2') { e.preventDefault(); const f = await escolherFormaPdv(); if (f) por(f); cod.focus(); } });
}
const CORPO_FORMA_VALOR = '<label>Aperte F2 para pesquisar<div class="linha"><input name="cod" style="width:100px" inputmode="numeric" autofocus autocomplete="off"><input name="nome" readonly tabindex="-1" style="flex:1"></div></label>';
async function movimentoCaixaPdv(tipo) {
 if (!pdv.caixa) { msgPdv('Abra o caixa primeiro.', true); return; }
 const sang = tipo === 'sangria', din = formasAtivas().find(f => f.tipo === 'Dinheiro');
 const v = await janelaPdv({titulo:sang ? 'Sangria' : 'Reforço de caixa', ok:'Confirmar',
  corpo:`${CORPO_FORMA_VALOR}<label>Observação<input name="m" maxlength="80" autocomplete="off"></label><div style="text-align:center"><div class="mudo">Valor</div><input name="v" inputmode="decimal" style="text-align:center;font-size:30px;font-weight:800;width:60%" placeholder="R$ 0,00" autocomplete="off"></div>`,
  aoAbrir:d => campoFormaValorPdv(d, din),
  validar(v) {
   const f = achaFormaPdv(v.cod); if (!f) return 'Escolha a forma de pagamento (F2 para pesquisar).';
   const n = centavos(v.v); if (!(n > 0) || !Number.isFinite(n)) return 'Informe o valor.';
   const disp = formasDoCaixaPdv(pdv.caixa).find(x => x.forma === f.descricao)?.calculado ?? 0;
   return sang && n > disp ? `Há só ${brl(disp)} em ${f.descricao} neste caixa.` : '';
  }});
 if (!v) return; const f = achaFormaPdv(v.cod), n = centavos(v.v);
 const autM = await liberar('pdv', sang ? 'Fazer sangria' : 'Fazer fundo de caixa', brl(n)); if (!autM) return;
 tabela('caixaMov').salvar({caixaId:pdv.caixa.id, data:new Date().toISOString(), tipo, forma:f.descricao, valor:n, motivo:v.m.trim(), usuario:nomeUsuario(), autorizadoPor:autM});
 pdv.caixa = recalcularCaixaPdv(pdv.caixa); msgPdv(`${sang ? 'Sangria' : 'Reforço'} de ${brl(n)} em ${f.descricao} registrado.`);
}
const sangriaPdv = () => (typeof sangriaNovaPdv === 'function' ? sangriaNovaPdv() : movimentoCaixaPdv('sangria')), reforcoPdv = () => movimentoCaixaPdv('reforco');
// Atendimentos ainda em aberto na loja: mesas, comandas, deliveries (próprios e de aplicativo) e vendas salvas em espera.
// Cada grupo traz a quantidade, o total ainda a receber e a lista. Vai para a regra do fechamento e para os relatórios.
function atendimentosPendentes() {
 const grupo = (k, nome, lista) => ({k, nome, q:lista.length, total:lista.reduce((t, x) => t + (x.total || 0), 0), lista:lista.sort((a, b) => String(a.desde || '').localeCompare(String(b.desde || '')))});
 const salao = tipo => typeof contasAbertasSalao === 'function' ? contasAbertasSalao(tipo).filter(c => (c.total || 0) > 0 || !tabela('contaItens').todos().some(i => c.ids.includes(i.contaId) && i.cancelado)).map(c => ({numero:c.numero, nome:c.nome || '', total:Math.max(0, (c.total || 0) - (c.parciais ?? []).reduce((t, x) => t + (x.valor || 0), 0)), desde:c.abertaEm})) : [];
 const proprio = typeof tabDelivery === 'function' ? tabDelivery().todos().filter(p => p.status === 'processo' || p.status === 'transito').map(p => ({numero:p.numero, nome:p.clienteNome || '', total:Math.max(0, totalDelivery(p) - pagoDelivery(p)), desde:p.pedidoEm ?? p.criadoEm, status:p.status === 'transito' ? 'saiu para entrega' : 'em preparo'})) : [];
 const apps = typeof deliveryEstado !== 'undefined' ? deliveryEstado.svc.filter(p => !['concluido', 'cancelado'].includes(p.status)).map(p => ({numero:p.numero, nome:p.cliente?.nome ?? '', total:p.total || 0, desde:p.criadoEm ?? p.recebidoEm, status:p.plataforma || p.origem || 'aplicativo'})) : [];
 const salvas = tabela('vendasSalvas').todos().map(v => ({numero:'', nome:v.venda?.cliente?.nome || v.operador || '', total:v.total || 0, desde:v.data}));
 const grupos = [grupo('mesa', 'Mesas em aberto', salao('mesa')), grupo('comanda', 'Comandas em aberto', salao('comanda')), grupo('delivery', 'Deliveries pendentes', proprio), grupo('apps', 'Pedidos de aplicativo em aberto', apps), grupo('salvas', 'Vendas salvas (em espera)', salvas)].filter(g => g.q);
 return {em:new Date().toISOString(), grupos, q:grupos.reduce((t, g) => t + g.q, 0), total:grupos.reduce((t, g) => t + g.total, 0)};
}
const textoAtendPendentes = p => p.grupos.map(g => `${g.nome}: ${g.q} · ${brl(g.total)}`).join('\n') + `\nTotal pendente: ${p.q} · ${brl(p.total)}`;
async function fecharCaixaPdv() {
 if (!pdv.caixa) { msgPdv('O caixa já está fechado.'); return; }
 if (!await liberar('pdv', 'Fechar o caixa')) return;
 if (ativosPdv().length) { msgPdv('Termine ou cancele a venda em andamento antes de fechar o caixa.', true); return; }
 // Atendimentos pendentes: a loja escolhe (Modelos de documentos › Fechamento de caixa) se bloqueia o fechamento ou só avisa.
 const pend = atendimentosPendentes();
 if (pend.q) {
  if (docPrefs().fechBloqPendentes) { await alertaPdv('Atendimentos pendentes', `Não é possível fechar o caixa com atendimentos em aberto:\n\n${textoAtendPendentes(pend)}\n\nReceba ou cancele esses atendimentos e feche o caixa de novo.`); return; }
  if (!await confirmarPdv('Atendimentos pendentes', `Ainda há atendimentos em aberto:\n${textoAtendPendentes(pend)}\n\nFechar o caixa mesmo assim? Eles continuam abertos para receber depois.`, 'Fechar com pendentes')) return;
 }
 // Caixa cego: o operador não vê o que o sistema calculou; informa o que tem e confirma. A conferência vai só para os administradores.
 const cego = !!docPrefs().fechCego, c = pdv.caixa, calc = formasDoCaixaPdv(c), decl = {};
 const linhas = cego ? [...new Set([formaDinheiroPdv(), ...formasAtivas().map(f => f.descricao), ...calc.map(l => l.forma)])].map(forma => ({forma, calculado:calc.find(l => l.forma === forma)?.calculado ?? 0})) : calc;
 const exigidas = () => cego ? [] : linhas.filter(l => l.calculado !== 0 && !(l.forma in decl));
 const v = await janelaPdv({titulo:'Declaração de valores', ok:'Confirmar fechamento (F6)', aviso:cego ? 'Caixa cego: conte e informe quanto há de cada forma de pagamento (deixe em branco o que não tiver). A conferência vai para os administradores.' : 'Informe quanto há de cada forma de pagamento. Lance um valor por forma e confirme.',
  corpo:`<div class="grade2" style="align-items:start"><div>${CORPO_FORMA_VALOR}<div style="text-align:center"><div class="mudo">Valor</div><input name="v" inputmode="decimal" style="text-align:center;font-size:30px;font-weight:800;width:80%" placeholder="R$ 0,00" autocomplete="off"></div><p class="mudo">Tecle Enter no valor para lançar.</p></div><div id="fcL"></div></div>`,
  validar() { const f = exigidas(); return f.length ? `Declare o valor de: ${f.map(x => x.forma).join(', ')}.` : ''; },
  aoAbrir(d, sair) {
   d.style.width = 'min(900px,96vw)';
   const campos = d.querySelector('[name=cod]'), valor = d.querySelector('[name=v]');
   const des = () => { d.querySelector('#fcL').innerHTML = linhas.map((l, n) => `<div class="cartao-forma"><b>${esc(l.forma)}</b>${l.forma in decl ? `<button type="button" class="botao" data-del="${n}" aria-label="Limpar valor">🗑</button>` : ''}<div class="linha" style="justify-content:space-between">${cego ? '' : `<span>Total<br><b>${brl(l.calculado)}</b></span>`}<span>Informado<br><b>${l.forma in decl ? brl(decl[l.forma]) : '—'}</b></span>${cego ? '' : `<span>Diferença<br><b>${l.forma in decl ? brl(decl[l.forma] - l.calculado) : '—'}</b></span>`}</div></div>`).join(''); };
   const lancar = () => { const f = achaFormaPdv(campos.value); if (!f) { d.querySelector('.erro').textContent = 'Escolha a forma de pagamento.'; return; } const n = centavos(valor.value || '0'); if (!Number.isFinite(n) || n < 0) { d.querySelector('.erro').textContent = 'Valor inválido.'; return; } decl[f.descricao] = n; if (!linhas.some(l => l.forma === f.descricao)) linhas.push({forma:f.descricao, calculado:0}); d.querySelector('.erro').textContent = ''; valor.value = ''; des(); const prox = exigidas()[0]; if (prox) { const pf = formasAtivas().find(x => x.descricao === prox.forma); campos.value = pf?.codigo ?? ''; d.querySelector('[name=nome]').value = prox.forma; } valor.focus(); };
   campoFormaValorPdv(d, formasAtivas().find(f => f.tipo === 'Dinheiro'));
   valor.addEventListener('keydown', e => { if (e.key === 'Enter') { e.preventDefault(); lancar(); } });
   d.addEventListener('keydown', e => { if (e.key === 'F6') { e.preventDefault(); d.querySelector('form').requestSubmit(); } });
   d.querySelector('#fcL').onclick = e => { const b = e.target.closest('[data-del]'); if (b) { delete decl[linhas[Number(b.dataset.del)].forma]; des(); } };
   des(); valor.focus();
  }});
 if (!v) return;
 if (cego) for (const l of linhas) if (!(l.forma in decl) && l.calculado) decl[l.forma] = 0;
 const difTotal = somar(linhas, l => (l.forma in decl ? decl[l.forma] - l.calculado : 0));
 if (!cego && difTotal !== 0 && !(await confirmarPdv('Diferença no caixa', `A diferença total é ${brl(difTotal)}. Fechar o caixa mesmo assim?`, 'Fechar caixa'))) return;
 const din = formaDinheiroPdv(), esp = linhas.find(l => l.forma === din)?.calculado ?? 0;
 const fechado = tabela('caixas').salvar({id:c.id, aberto:false, pendentes:atendimentosPendentes(), declarado:decl, informado:decl[din] ?? 0, esperado:esp, diferenca:difTotal, fechadoEm:new Date().toISOString(), fechadoPor:nomeUsuario()});
 if (!cego) await imprimirFechamentoCaixa(fechado, true);
 enviarFechamentoCaixa(fechado).catch(e => logErros.gravar('fechamento-envio', e.message, e.stack));
 pdv.caixa = null; pdv.venda = novaVendaPdv(); desenharPdv(); msgPdv(cego ? 'Caixa fechado. A conferência foi para os administradores.' : difTotal === 0 ? 'Caixa fechado sem diferença.' : `Caixa fechado com diferença de ${brl(difTotal)}.`, !cego && difTotal !== 0);
}

// ---------- troca e devolução ----------
async function escolherProdutoPdv(texto = '') {
 const l = todosProdutos().filter(p => p.ativo && p.tipo !== 'insumo'), i = await listaPdv({titulo:'Pesquisar produtos', cols:[{t:'Código'}, {t:'Descrição'}, {t:'Varejo', n:true}, {t:'Atacado', n:true}, {t:'Qtd. atacado', n:true}], linhas:l.map(p => ({c:[p.codigo, p.descricao, brl(precoAtual(p)), p.precoAtacado ? brl(p.precoAtacado) : '', p.qtdAtacado ? fmtQtd(p.qtdAtacado) : ''], busca:`${p.codigo} ${p.descricao} ${p.barras} ${p.referencia}`})), ok:'Escolher'});
 return i === null ? null : l[i];
}
// Troca / devolução: js/pdv-fidelidade.js (vale-troca usado como pagamento, devolução pela forma escolhida, comprovante).
async function listaTrocasPdv() {
 const l = tabela('trocas').todos().sort((a, b) => b.data.localeCompare(a.data)), cols = [{t:'Código'}, {t:'Data'}, {t:'Hora'}, {t:'Tipo'}, {t:'Total', n:true}];
 const linhas = l.map(x => ({c:[String(x.numero), dataBr(x.data), horaVenda(x), x.tipo === 'vale' ? 'Vale troca' : 'Devolução', brl(x.total)]}));
 await listaPdv({titulo:'Trocas', cols, linhas, ok:'Imprimir lista', exigeSelecao:false, busca:false, acoes:[{t:'Imprimir', fn:ls => imprimirListaPdv('Trocas e devoluções', cols, ls)}]}) !== null && imprimirListaPdv('Trocas e devoluções', cols, linhas);
}

// ---------- cupons: cancelar, alterar, reimprimir, emitir ----------
async function cancelarCupomPdv() {
 const v = await escolherVendaPdv({titulo:'Cancelamento de cupom', ok:'Cancelar cupom'}); if (!v) return;
 const nota = v.notaId ? tabela('notasFiscais').porId(v.notaId) : null, fiscal = nota?.status === 'autorizada';
 const r = await janelaPdv({titulo:`Cancelar cupom ${v.numero}`, ok:'Cancelar cupom', aviso:fiscal ? 'Esta venda tem NFC-e autorizada: o cancelamento também é enviado à SEFAZ (justificativa de pelo menos 15 caracteres; vale o prazo da SEFAZ).' : `Total ${brl(v.total)}. A venda será cancelada e o estoque volta.`, corpo:'<label>Motivo<input name="m" maxlength="120" autofocus autocomplete="off"></label>', validar:x => (x.m.trim().length < (fiscal ? 15 : 3) ? `Informe o motivo (mínimo ${fiscal ? 15 : 3} caracteres).` : '')});
 if (!r) return;
 const autK = await liberar('pdv', 'Cancelar venda', `Cupom ${v.numero} · ${brl(v.total)}`); if (!autK) return;
 if (fiscal) await cancelarNota(nota, r.m.trim());
 anularVendaGravada({...v, autorizadoAgora:autK}, r.m.trim()); msgPdv(`Cupom ${v.numero} cancelado.`); falaPdv('Cupom cancelado');
}
async function alterarVendaPdv() {
 if (ativosPdv().length) { msgPdv('Finalize ou salve a venda atual antes de alterar outra.', true); return; }
 if (!pdv.caixa) { msgPdv('Abra o caixa primeiro.', true); return; }
 const v = await escolherVendaPdv({titulo:'Alterar venda', ok:'Alterar', filtro:x => x.status === 'concluida' && !['autorizada', 'pendente'].includes(x.fiscal)}); if (!v) return;
 const mot = await janelaPdv({titulo:`Alterar a venda ${v.numero}`, ok:'Continuar', aviso:'O motivo fica no histórico da venda (auditoria), com quem alterou e o que mudou.', corpo:'<label>Motivo da alteração<input name="m" autofocus autocomplete="off" maxlength="120"></label>', validar:x => (x.m.trim().length < 3 ? 'Informe o motivo.' : '')}); if (!mot) return;
 const autA = await liberar('pdv', 'Alterar venda', `Venda ${v.numero} · ${brl(v.total)}`); if (!autA) return;
 pdv.venda = {...novaVendaPdv(), itens:v.itens.map(i => ({uid:novoId(), produtoId:i.produtoId, codigo:i.codigo, descricao:i.descricao, categoriaId:i.categoriaId, un:porIdProduto(i.produtoId) ? siglaUn(porIdProduto(i.produtoId)) : 'UN', qtd:i.qtd, preco:i.preco, desconto:i.desconto || 0, custo:i.custo, obs:i.obs || ''})), cliente:{doc:v.clienteDoc || '', nome:v.clienteNome || ''}, vendedor:v.vendedorId ? {id:v.vendedorId, nome:v.vendedor} : null, obs:v.obs || '', entrega:v.entrega || undefined, substitui:v.id, motivoAlteracao:mot.m.trim(), autorizadoAlteracao:autA};
 pdv.sel = pdv.venda.itens.length - 1; desenharPdv(); msgPdv(`Venda ${v.numero} aberta para alteração. Ao finalizar, ela é substituída (F8 descarta a alteração).`);
}
async function reimprimirPdv() {
 const v = await escolherVendaPdv({titulo:'Reimpressão de cupom', ok:'Reimprimir', filtro:() => true}); if (!v) return;
 const autR = await liberar('pdv', 'Reimprimir cupom', `Venda ${v.numero}`); if (!autR) return;
 auditar('caixa', 'Cupom reimpresso', `Venda ${v.numero} · ${brl(v.total)}`, {tabela:'vendas', registro:v.id, autorizadoPor:autR});
 await imprimirCupom(v, true); msgPdv(`Reimprimindo a venda ${v.numero}.`);
}
async function emitirDaVendaPdv(venda) {
 const antiga = tabela('notasFiscais').todos().find(n => n.vendaId === venda.id && n.status === 'pendente');
 if (antiga && venda.fiscal !== 'pendente') throw new Error(`A venda ${venda.numero} já tem nota em andamento. Consulte em Notas fiscais.`);
 if (antiga) tabela('notasFiscais').salvar({id:antiga.id, status:'rejeitada', motivo:(antiga.motivo ?? '') + ' (substituída por nova tentativa)'});
 const n = await emitirNfceDeVenda(venda, venda.clienteDoc); tabela('vendas').salvar({id:venda.id, notaId:n.id, fiscal:situacaoFiscal(n)}); return n;
}
async function emitirCupomPdv() {
 let lista = [], sel = 0, ocupado = false;
 const ehCartaoPix = v => (v.pagamentos ?? []).length && v.pagamentos.every(p => /cart|cr[eé]dito|d[eé]bito|pix/i.test(p.tipo));
 await janelaPdv({titulo:'Emitir cupom', ok:'Fechar', corpo:`<div class="linha"><label>De<input type="date" name="de" value="${hoje()}"></label><label>Até<input type="date" name="ate" value="${hoje()}"></label><button type="button" class="botao" id="ecBusca">Buscar</button><button type="button" class="botao" id="ecTodos">Emitir todos cartão/PIX</button><button type="button" class="botao primario" id="ecUm">Emitir selecionado</button></div><div style="max-height:40vh;overflow:auto"><table><thead><tr>${COLS_VENDA.map(c => `<th class="${c.n ? 'n' : ''}">${c.t}</th>`).join('')}</tr></thead><tbody id="ecL"></tbody></table></div><p class="mudo" id="ecMsg" role="status"></p>`,
  aoAbrir(d) {
   d.style.width = 'min(960px,96vw)'; const msg = t => { d.querySelector('#ecMsg').textContent = t; };
   const des = () => { d.querySelector('#ecL').innerHTML = lista.length ? lista.map((v, n) => `<tr data-n="${n}" class="${n === sel ? 'pdv-sel' : ''}">${linhaVenda(v).c.map((x, k) => `<td class="${COLS_VENDA[k].n ? 'n' : ''}">${esc(x)}</td>`).join('')}</tr>`).join('') : `<tr><td colspan="7" class="mudo" style="text-align:center;padding:24px">Não há conteúdo na tabela</td></tr>`; };
   const buscar = () => { const de = d.querySelector('[name=de]').value, ate = d.querySelector('[name=ate]').value; lista = tabela('vendas').todos().filter(v => v.status === 'concluida' && v.fiscal !== 'autorizada' && CALC.diaLocal(v.data) >= de && CALC.diaLocal(v.data) <= ate).sort((a, b) => a.data.localeCompare(b.data)); sel = 0; des(); msg(`${lista.length} venda(s) sem NFC-e no período.`); };
   const emitir = async vs => { if (ocupado) return; ocupado = true; let ok = 0, falha = ''; try { for (const [n, v] of vs.entries()) { msg(`Emitindo ${n + 1} de ${vs.length}: venda ${v.numero}…`); try { const r = await emitirDaVendaPdv(v); if (r.status === 'autorizada') ok++; else falha = `Venda ${v.numero}: ${r.cstat} ${r.motivo}`; } catch (e) { falha = `Venda ${v.numero}: ${e.message}`; break; } } } finally { ocupado = false; } buscar(); msg(`${ok} NFC-e autorizada(s).` + (falha ? ' ' + falha : '')); };
   d.querySelector('#ecBusca').onclick = buscar; d.querySelector('#ecL').onclick = e => { const tr = e.target.closest('tr[data-n]'); if (tr) { sel = Number(tr.dataset.n); des(); } };
   d.querySelector('#ecUm').onclick = () => { if (lista[sel]) emitir([lista[sel]]); }; d.querySelector('#ecTodos').onclick = () => emitir(lista.filter(ehCartaoPix));
   buscar();
  }});
}

// ---------- cliente, entrega, vendas salvas e consulta de preço ----------
async function escolherClientePdv() {
 const l = tabela('pessoas').todos().filter(p => p.cliente === true || p.cliente === 'true'), i = await listaPdv({titulo:'Clientes', cols:[{t:'Código'}, {t:'Nome'}, {t:'CPF/CNPJ'}], linhas:l.map(p => ({c:[String(p.codigo ?? ''), p.nome, p.cpf || p.documento || '']})), vazio:'Nenhum cliente cadastrado ainda. Cadastre em Pessoas ou pelo F10.'});
 return i === null ? null : l[i];
}
const achaClienteDocPdv = doc => { const d = soDigitos(doc); return d ? tabela('pessoas').todos().find(p => soDigitos(p.cpf || p.documento) === d) : null; };
// naNota: pergunta feita ao emitir a NFC-e (opção do PDV); em branco ou Esc segue sem CPF.
async function clientePdv(naNota = false) {
 const c = pdv.venda.cliente;
 const v = await janelaPdv({titulo:naNota ? 'CPF/CNPJ na nota' : 'Informar cliente', ok:naNota ? 'Continuar' : 'Salvar', aviso:naNota ? 'O cliente quer CPF ou CNPJ na nota? Deixe em branco (ou Esc) para seguir sem.' : '', corpo:`<label>CPF ou CNPJ (F2 para pesquisar)<input name="doc" inputmode="numeric" autofocus autocomplete="off" value="${esc(c.doc)}"></label><label>Nome<input name="nome" autocomplete="off" value="${esc(c.nome)}"></label>`,
  aoAbrir(d) { const doc = d.querySelector('[name=doc]'), nome = d.querySelector('[name=nome]'); doc.addEventListener('keydown', async e => { if (e.key === 'F2') { e.preventDefault(); const p = await escolherClientePdv(); if (p) { doc.value = p.cpf || p.documento || ''; nome.value = p.nome; } doc.focus(); } });
   doc.addEventListener('change', () => { const p = achaClienteDocPdv(doc.value); if (p && !nome.value) nome.value = p.nome; }); doc.addEventListener('keydown', e => { if (e.key === 'Enter' && naNota && !doc.value.trim()) { e.preventDefault(); d.querySelector('form').requestSubmit(); } }); },
  validar: v => { const d = soDigitos(v.doc); return d && !(d.length === 11 ? validaCpf(d) : d.length === 14 ? validaCnpj(d) : false) ? 'CPF ou CNPJ inválido.' : ''; }});
 if (v && (!naNota || soDigitos(v.doc))) { pdv.venda.cliente = {doc:soDigitos(v.doc), nome:v.nome.trim() || achaClienteDocPdv(v.doc)?.nome || ''}; desenharPdv(); }
}
const UFS_PDV = ['AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA', 'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO'];
async function entregaPdv() {
 const e0 = pdv.venda.entrega ?? {}, loja = cfgLer('loja'), entregadores = tabela('funcionarios').todos().filter(f => f.ativo !== false);
 const campo = (n, r, extra = '') => `<label>${r}<input name="${n}" ${extra} value="${esc(e0[n] ?? '')}" autocomplete="off"></label>`;
 const v = await janelaPdv({titulo:'Entrega', ok:'Salvar', aviso:'Cliente e endereço da entrega. A taxa entra no total da venda.',
  corpo:`<div class="grade2">${campo('codigo', 'Código - ( F2 para pesquisar )', 'autofocus inputmode="numeric"')}${campo('nome', 'Nome do cliente')}${campo('cpf', 'CPF', 'inputmode="numeric"')}${campo('nasc', 'Data de nascimento', 'type="date"')}${campo('cep', 'CEP', 'inputmode="numeric"')}${campo('endereco', 'Endereço')}
   <label>UF<select name="uf">${UFS_PDV.map(u => `<option ${u === (e0.uf || loja.uf || 'CE') ? 'selected' : ''}>${u}</option>`).join('')}</select></label><label>Cidade<input name="cidade" list="entCid" value="${esc(e0.cidade || loja.cidade || '')}" autocomplete="off"><datalist id="entCid"></datalist></label>
   ${campo('numero', 'Número')}${campo('complemento', 'Complemento')}${campo('bairro', 'Bairro')}${campo('tel1', 'Telefone 1', 'inputmode="tel"')}${campo('tel2', 'Telefone 2', 'inputmode="tel"')}<label>Taxa (R$)<input name="taxa" inputmode="decimal" value="${e0.taxa ? reais(e0.taxa) : ''}" placeholder="R$ 0,00"></label>
   <label>Entregador<select name="entregador"><option value="">(nenhum)</option>${entregadores.map(f => `<option value="${esc(f.nome)}" ${f.nome === e0.entregador ? 'selected' : ''}>${esc(f.nome)}</option>`).join('')}</select></label></div>`,
  aoAbrir(d) {
   d.style.width = 'min(860px,96vw)'; const q = n => d.querySelector(`[name=${n}]`);
   const preencher = p => { q('codigo').value = p.codigo ?? ''; q('nome').value = p.nome ?? ''; q('cpf').value = p.documento ?? ''; q('tel1').value = p.tel1 || p.telefone || q('tel1').value; q('cep').value = p.cep || q('cep').value; q('endereco').value = p.endereco || q('endereco').value; q('numero').value = p.numero || q('numero').value; q('bairro').value = p.bairro || q('bairro').value; q('complemento').value = p.complemento || q('complemento').value; if (p.cidade) q('cidade').value = p.cidade; if (p.uf) q('uf').value = p.uf; };
   q('codigo').addEventListener('keydown', async e => { if (e.key === 'F2') { e.preventDefault(); const p = await escolherClientePdv(); if (p) preencher(p); q('codigo').focus(); } if (e.key === 'Enter') { const p = tabela('pessoas').todos().find(x => String(x.codigo) === q('codigo').value.trim()); if (p) { e.preventDefault(); preencher(p); q('nome').focus(); } } });
   const carregarCidades = async () => { try { d.querySelector('#entCid').innerHTML = (await municipiosDaUf(q('uf').value)).map(m => `<option value="${esc(m.nome)}">`).join(''); } catch { /* sem internet: digite a cidade */ } };
   q('uf').addEventListener('change', carregarCidades); carregarCidades();
   q('cep').addEventListener('change', async () => { try { const c = await consultarCep(q('cep').value); if (c.logradouro) q('endereco').value = c.logradouro; if (c.bairro) q('bairro').value = c.bairro; if (c.cidade) q('cidade').value = c.cidade; if (c.uf) { q('uf').value = c.uf; carregarCidades(); } const z = tabela('zonasEntrega').todos().find(x => norm(x.descricao) === norm(c.bairro ?? '')); if (z && !q('taxa').value) q('taxa').value = Number(z.taxa || 0).toFixed(2).replace('.', ','); } catch (err) { d.querySelector('.erro').textContent = err.message; } });
  },
  validar(v) { if (!v.nome.trim()) return 'Informe o nome do cliente.'; if (!v.endereco.trim()) return 'Informe o endereço.'; const dg = soDigitos(v.cpf); if (dg && !(dg.length === 11 ? validaCpf(dg) : dg.length === 14 ? validaCnpj(dg) : false)) return 'CPF ou CNPJ inválido.'; return v.taxa.trim() && !(centavos(v.taxa) >= 0) ? 'Taxa inválida.' : ''; }});
 if (!v) return;
 const dg = soDigitos(v.cpf), ent = {nome:v.nome.trim(), cpf:dg, nasc:v.nasc, cep:soDigitos(v.cep), endereco:v.endereco.trim(), uf:v.uf, cidade:v.cidade.trim(), numero:v.numero.trim(), complemento:v.complemento.trim(), bairro:v.bairro.trim(), tel1:v.tel1.trim(), tel2:v.tel2.trim(), taxa:v.taxa.trim() ? centavos(v.taxa) : 0, entregador:v.entregador};
 const existe = (dg && achaClienteDocPdv(dg)) || tabela('pessoas').todos().find(p => String(p.codigo) === String(v.codigo).trim() && v.codigo.trim());
 const pes = tabela('pessoas').salvar({...(existe ? {id:existe.id} : {codigo:String(tabela('pessoas').todos().reduce((m, x) => Math.max(m, Number(x.codigo) || 0), 0) + 1), fornecedor:false}), nome:ent.nome, documento:dg || existe?.documento || '', cliente:true, tel1:ent.tel1, tel2:ent.tel2, cep:ent.cep, endereco:ent.endereco, numero:ent.numero, complemento:ent.complemento, bairro:ent.bairro, cidade:ent.cidade, uf:ent.uf, nascimento:ent.nasc, ativo:true});
 pdv.venda.entrega = {...ent, clienteId:pes.id}; pdv.venda.cliente = {doc:dg, nome:ent.nome}; desenharPdv(); msgPdv(`Entrega para ${ent.nome}. Taxa ${brl(ent.taxa)}.`);
}
async function puxarVendaPdv() {
 const l = tabela('vendasSalvas').todos().sort((a, b) => b.data.localeCompare(a.data)), cols = [{t:'Data e hora'}, {t:'Total', n:true}, {t:'Cliente'}, {t:'Vendedor'}, {t:'Caixa'}];
 const linhas = l.map(s => ({c:[dataHoraBr(s.data), brl(s.total), s.venda.cliente?.nome || '', s.venda.vendedor?.nome || '', s.caixa || caixaNumero()]}));
 if (!l.length) { await listaPdv({titulo:'Vendas salvas', cols, linhas, ok:'Fechar', exigeSelecao:false, busca:false}); return; }
 if (ativosPdv().length && !(await confirmarPdv('Puxar venda salva', 'A venda atual será salva antes. Continuar?'))) return;
 const i = await listaPdv({titulo:'Vendas salvas', cols, linhas, ok:'Puxar', busca:false, acoes:[{t:'PDF', fn:ls => imprimirListaPdv('Vendas salvas', cols, ls)}, {t:'Imprimir', fn:ls => imprimirListaPdv('Vendas salvas', cols, ls)}, {t:'Enviar', fn:ls => enviarListaPdv('Vendas salvas', cols, ls)}]});
 if (i === null) return;
 if (ativosPdv().length) tabela('vendasSalvas').salvar({data:new Date().toISOString(), operador:nomeUsuario(), total:totalPdv(), caixa:caixaNumero(), venda:pdv.venda});
 const s = l[i]; pdv.venda = {...novaVendaPdv(), ...s.venda}; tabela('vendasSalvas').remover(s.id); pdv.sel = ativosPdv().length - 1; desenharPdv(); msgPdv('Venda puxada.');
}
async function consultarPrecoPdv() {
 await janelaPdv({titulo:'Consulta de preço', ok:'Fechar', semOk:true,
  corpo:'<label>Código, código de barras ou nome<input name="c" id="cpQ" autofocus autocomplete="off"></label><div id="cpRes" class="preco-tela"></div>',
  aoAbrir(d, sair) {
   d.classList.add('preco'); d.style.width = 'min(900px,96vw)';
   const des = p => { d.querySelector('#cpRes').innerHTML = `<div class="nome-p">${p ? esc(`${p.codigo} · ${p.descricao}`) : 'Passe o produto ou digite o código e tecle Enter'}</div><hr><div class="rot">Preço de varejo</div><div class="gr">${p ? brl(precoAtual(p)) : 'R$ 0,00'}</div><div class="rot">Preço 2 (atacado${p?.qtdAtacado ? ' a partir de ' + fmtQtd(p.qtdAtacado) : ''})</div><div class="md">${p ? brl(p.precoAtacado || 0) : 'R$ 0,00'}</div><div class="rot">Preço 3</div><div class="md">${p ? brl(p.preco3 || 0) : 'R$ 0,00'}</div>${p ? `<div class="rot">Estoque: ${fmtNum(p.estoque, 3)} ${esc(siglaUn(p))}</div>` : ''}`; };
   des(null); const q = d.querySelector('#cpQ');
   q.addEventListener('keydown', async e => { if (e.key === 'Enter') { e.preventDefault(); const t = q.value.trim(); const p = acharProdutoPdv(t) ?? todosProdutos().find(x => x.ativo && norm(x.descricao).includes(norm(t))); des(p ?? null); if (!p) d.querySelector('#cpRes .nome-p').textContent = 'Produto não encontrado.'; q.select(); } if (e.key === 'F2') { e.preventDefault(); const p = await escolherProdutoPdv(); if (p) { des(p); q.value = p.codigo; } q.focus(); } });
  }});
}

// ---------- configurações: impressora, balança, fiscal, caixa ----------
async function configImpressoraPdv() {
 const atual = impressoraCfg();
 await configPdv({titulo:'Configurações da impressora', chave:'2kstore.pdv.impressora', atual, aviso:'No navegador a impressão sai pela impressora padrão do Windows (diálogo de impressão). Largura, margens, linhas entre cupons e a opção de ativar/confirmar já valem. Corte, buffer e codificação ficam guardados para a impressão direta (ESC/POS).',
  campos:[{n:'ativa', r:'Ativar impressão', t:'chk'}, {n:'confirmar', r:'Confirmar impressão', t:'chk'}, {n:'tipo', r:'Tipo de impressão', t:'sel', op:['SPOOL', 'Porta serial', 'USB', 'Rede']}, {n:'impressora', r:'Impressora', t:'txt'}, {n:'modelo', r:'Modelo', t:'sel', op:['Texto', 'Epson', 'Bematech', 'Daruma', 'Elgin', 'Tanca', 'Diebold', 'Control iD']}, {n:'corte', r:'Tipo de corte', t:'sel', op:['Parcial', 'Total', 'Sem corte']},
   {n:'colunas', r:'Colunas', t:'num'}, {n:'espacoLinhas', r:'Espaço entre linhas', t:'num'}, {n:'buffer', r:'Linhas no buffer', t:'num'}, {n:'linhasEntre', r:'Linhas entre cupons', t:'num'}, {n:'mEsq', r:'Margem esquerda (mm)', t:'num'}, {n:'mDir', r:'Margem direita (mm)', t:'num'},
   {n:'codificacao', r:'Codificação', t:'sel', op:['850', '437', '1252', 'UTF-8']}, {n:'tipoFiscal', r:'Tipo de impressão fiscal', t:'sel', op:['Normal', 'Resumida', 'Detalhada']}, {n:'bobina', r:'Largura da bobina', t:'sel', op:['58mm', '65mm', '76mm', '80mm']},
   {n:'confEntrega', r:'Confirmar impressão de entrega', t:'chk'}, {n:'mostrarBarras', r:'Imprimir código de barras dos itens no cupom', t:'chk'}, {n:'confConta', r:'Confirmar impressão de conta', t:'chk'}, {n:'confRecibo', r:'Confirmar impressão de recibo de pagamento', t:'chk'}, {n:'pixImprimir', r:'Imprimir QR Code do PIX', t:'chk'}, {n:'pixLargura', r:'Largura do QR Code do PIX', t:'num'}]});
}
// Leitura, etiqueta e diagnóstico da balança: js/balanca.js
const lerBalancaPdv = () => lerPesoBalanca();
async function configFiscalPdv() {
 const c = fiscalPonte(), l = cfgLer('loja'), nota = armazem.ler('2kstore.cfg.fiscalInicio.65.' + c.serieNfce, 0);
 const v = await janelaPdv({titulo:'Configuração fiscal', ok:'Salvar', aviso:'A assinatura e o envio são feitos pelo ACBr (certificado digital instalado no ACBrMonitor). Dados da empresa, CSC e ambiente ficam em Configurações › Loja.',
  corpo:`<div class="grade2"><label>Tipo de emissão<select name="tipo"><option>NFC-e</option></select></label><label>Ambiente<input value="${esc(l.ambiente || 'Homologação')}" readonly tabindex="-1"></label><label>Série da NFC-e<input name="serie" value="${esc(c.serieNfce)}" maxlength="3" inputmode="numeric"></label><label>Último número utilizado<input name="ultimo" inputmode="numeric" value="${proximoNumero(65, c.serieNfce) - 1}"></label><label>Endereço da ponte do ACBr<input name="url" value="${esc(c.url)}"></label><label>Token da ponte<input name="token" type="password" value="${esc(c.token)}" autocomplete="off"></label></div><div class="linha"><button type="button" class="botao" id="cfTesta">Testar conexão com a SEFAZ</button><span class="mudo" id="cfRes"></span></div>`,
  aoAbrir(d) { d.querySelector('#cfTesta').onclick = async () => { const r = d.querySelector('#cfRes'); r.textContent = 'Consultando…'; try { const s = await statusSefaz(); r.textContent = `${s.ok ? 'Conectado' : 'Sem serviço'}: ${s.cstat} ${s.motivo}`; } catch (e) { r.textContent = e.message; } }; },
  validar: x => (/^https?:\/\//.test(x.url) ? '' : 'O endereço da ponte começa com http://')});
 if (!v) return; const serie = v.serie.trim() || '1', ult = Math.floor(numero(v.ultimo));
 armazem.gravar('2kstore.cfg.fiscalPonte', {...c, url:v.url.trim(), token:v.token, serieNfce:serie}); if (Number.isFinite(ult) && ult >= 0) armazem.gravar(`2kstore.cfg.fiscalInicio.65.${serie}`, ult);
 msgPdv('Configuração fiscal salva.');
}
async function configCaixaPdv() {
 const v = await janelaPdv({titulo:'Configuração de caixa', ok:'Salvar', corpo:`<label>Número deste caixa<input name="n" inputmode="numeric" maxlength="3" value="${esc(caixaNumero())}" autofocus></label><p class="mudo">Aparência, animações e mascote ficam em F12 › Aparência do PDV.</p>`, validar:x => (pdv.caixa && soDigitos(x.n) !== caixaNumero() ? 'Feche o caixa antes de trocar o número.' : (soDigitos(x.n) ? '' : 'Informe o número do caixa.'))});
 if (v) { pdvPrefs.gravar('caixa', soDigitos(v.n)); desenharPdv(); }
}

// ---------- lista de funcionalidades (F12) com os códigos do KStore ----------
const aindaNao = (nome, etapa) => () => { msgPdv(`${nome}: previsto para ${etapa}.`, true); };
const FUNCOES_PDV = [
 [8, 'ABERTURA DE CAIXA', () => abrirCaixaPdv()], [32, 'ABRIR GAVETA', aindaNao('Abrir gaveta', 'a etapa de periféricos')], [13, 'ACRÉSCIMO', aindaNao('Acréscimo', 'uma próxima versão')], [69, 'ALTERAR VENDA', () => alterarVendaPdv()],
 [21, 'CANCELAMENTO DE CUPOM', () => cancelarCupomPdv()], [20, 'CANCELAMENTO DE CUPOM ABERTO', () => cancelarVendaPdv()], [1, 'CANCELAMENTO DE ITEM', () => cancelarItemPdv()],
 [30, 'CONFIGURA BALANÇA', () => configBalancaPdv()], [39, 'CONFIGURA GAVETA', aindaNao('Configurar gaveta', 'a etapa de periféricos')], [23, 'CONFIGURA IMPRESSORA', () => configImpressoraPdv()], [25, 'CONFIGURAÇÃO DE CAIXA', () => configCaixaPdv()], [27, 'CONFIGURAÇÃO DE CUPOM FISCAL', () => configFiscalPdv()],
 [11, 'CONSULTA PREÇO', () => consultarPrecoPdv()], [12, 'DESCONTO', () => descontoItemPdv()], [81, 'EMISSÃO CUPOM LECHEFF', aindaNao('Emissão Lecheff', 'a etapa de integrações')], [72, 'EMITIR CUPOM', () => emitirCupomPdv()],
 [7, 'ENTRADA DE OPERADOR', aindaNao('Entrada de operador', 'o controle de acesso por operador')], [29, 'ENTREGA / CADASTRO DE CLIENTE', () => entregaPdv()], [19, 'FECHAMENTO DE CAIXA', () => fecharCaixaPdv()], [6, 'FINALIZAR VENDA', () => finalizarPdv(false)],
 [40, 'INFORMAR CLIENTE NO CUPOM', () => clientePdv()], [48, 'INFORMAR VENDEDOR', () => vendedorPdv()], [74, 'LISTAGEM DE DEVOLUÇÕES', () => listaTrocasPdv()], [59, 'PAGAMENTO', aindaNao('Pagamento de contas pelo caixa', 'o módulo financeiro no caixa')],
 [10, 'PESQUISA DE PRODUTO', () => pesquisarProdutoPdv()], [116, 'PUXAR COMANDA', aindaNao('Puxar comanda', 'a etapa de mesa e comanda')], [134, 'PUXAR DELIVERY', aindaNao('Puxar delivery', 'a etapa de delivery')], [102, 'PUXAR MESA', aindaNao('Puxar mesa', 'a etapa de mesa e comanda')],
 [43, 'PUXAR PEDIDO DE VENDA', aindaNao('Puxar pedido de venda', 'uma próxima versão')], [42, 'PUXAR VENDA SALVA', () => puxarVendaPdv()], [55, 'RECEBIMENTO DE CONTAS', aindaNao('Recebimento de contas pelo caixa', 'o módulo financeiro no caixa')],
 [15, 'REFORÇO DE CAIXA', () => reforcoPdv()], [26, 'REIMPRESSÃO DE CUPOM', () => reimprimirPdv()], [24, 'RESUMO DE CAIXA', () => resumoCaixaPdv()], [9, 'SAÍDA DE OPERADOR', async () => { location.hash = '#inicio'; }],
 [41, 'SALVAR VENDA', () => salvarVendaPdv()], [14, 'SANGRIA', () => sangriaPdv()], [128, 'TRANSFERIR VENDA PARA COMANDA', aindaNao('Transferir para comanda', 'a etapa de mesa e comanda')], [147, 'TRANSFERIR VENDA PARA MESA', aindaNao('Transferir para mesa', 'a etapa de mesa e comanda')], [73, 'TROCA / DEVOLUÇÃO', () => trocaDevolucaoPdv()],
 [90, 'APARÊNCIA DO PDV (CORES, MODELO, MASCOTE)', () => aparenciaPdv()], [91, 'NOTAS PENDENTES (NFC-E)', () => notasPendentesPdv()], [92, 'OBSERVAÇÃO NA VENDA', () => obsTotalPdv()], [93, 'DESCONTO NA VENDA', () => descontoTotalPdv()], [94, 'TROCAS (LISTA)', () => listaTrocasPdv()]
].sort((a, b) => a[1].localeCompare(b[1], 'pt-BR'));
const funcaoPdvPorCodigo = cod => funcoesPdvAtivas().find(f => f[0] === cod) ?? null;
async function executarFuncaoPdv(f) { await f[2](); }
async function menuPdv() {
 const i = await listaPdv({titulo:'Pesquisar funcionalidades do caixa', ok:'Executar', cols:[{t:'Código'}, {t:'Descrição'}], linhas:funcoesPdvAtivas().map(f => ({c:[String(f[0]), f[1]]})), largura:'min(820px,96vw)'});
 if (i !== null) await executarFuncaoPdv(funcoesPdvAtivas()[i]);
}

// ---------- reabrir caixa ----------
// Só reabre se este terminal não tiver caixa aberto e nenhum outro caixa com o mesmo número estiver aberto.
// A reabertura fica no histórico do caixa (quem, quando, motivo, valores do fechamento anterior) e na auditoria.
async function reabrirCaixaPdv() {
 if (pdv.caixa) { msgPdv('Feche o caixa atual antes de reabrir outro.', true); return; }
 if (tabela('caixas').todos().some(c => c.aberto && String(c.caixa) === caixaNumero())) { msgPdv(`O caixa ${caixaNumero()} já está aberto em outro lugar. Feche-o antes.`, true); return; }
 const l = tabela('caixas').todos().filter(c => !c.aberto && String(c.caixa) === caixaNumero()).sort((a, b) => b.data.localeCompare(a.data)).slice(0, 60);
 if (!l.length) { msgPdv('Não há caixa fechado para reabrir neste terminal.', true); return; }
 const i = await listaPdv({titulo:'Reabrir caixa', ok:'Reabrir', cols:[{t:'Abertura'}, {t:'Fechamento'}, {t:'Operador'}, {t:'Diferença', n:true}],
  linhas:l.map(c => ({c:[dataHoraBr(c.data), c.fechadoEm ? dataHoraBr(c.fechadoEm) : '—', c.operador || '', brl(c.diferenca || 0)]}))});
 if (i == null || i < 0) return;
 const c = l[i];
 const v = await janelaPdv({titulo:`Reabrir o caixa de ${dataBr(c.data)}`, ok:'Reabrir', aviso:'Use para cancelar ou corrigir uma venda daquele caixa. Ao terminar, feche de novo: o fechamento é refeito com os valores novos.', corpo:'<label>Motivo<input name="m" autofocus autocomplete="off" maxlength="120"></label>', validar:x => (x.m.trim().length < 3 ? 'Informe o motivo.' : '')});
 if (!v) return;
 const aut = await liberar('pdv', 'Reabrir caixa', `Caixa ${c.caixa} de ${dataBr(c.data)}`); if (!aut) return;
 const hist = [...(c.reaberturas ?? []), {em:new Date().toISOString(), por:nomeUsuario(), autorizadoPor:aut, motivo:v.m.trim(), fechadoEmAntes:c.fechadoEm || '', fechadoPorAntes:c.fechadoPor || '', diferencaAntes:c.diferenca ?? null, declaradoAntes:c.declarado ?? null}];
 pdv.caixa = tabela('caixas').salvar({id:c.id, aberto:true, reaberturas:hist, fechadoEm:'', fechadoPor:''});
 desenharPdv(); msgPdv(`Caixa de ${dataBr(c.data)} reaberto. As vendas e cancelamentos entram nele; feche de novo ao terminar.`);
}
FUNCOES_PDV.push([18, 'REABRIR CAIXA', () => reabrirCaixaPdv()]);

// ---------- fechamento de caixa: dados para a conferência impressa (modelos e seções em Configurações › Modelos de documentos) ----------
// Cancelamentos por módulo no período do caixa: vendas canceladas, mesas/comandas com todos os itens cancelados, deliveries cancelados
// e os itens cancelados (quantos, valor e quais), separados em Balcão, Mesa, Comanda e Delivery.
function cancelamentosPorModulo(c, d) {
 const ini = c.data, fim = c.fechadoEm || new Date().toISOString(), noPeriodo = t => t && t >= ini && t <= fim, atend = [];
 for (const v of d.cancelamentos?.vendas ?? []) atend.push({modulo:v.modulo || 'Balcão', numero:v.numero, nome:'', valor:v.total || 0, motivo:v.motivo || '', por:v.por || ''});
 const itensPorConta = new Map(); for (const i of tabela('contaItens').todos()) { if (i.transferidoPara) continue; const l = itensPorConta.get(i.contaId) ?? []; l.push(i); itensPorConta.set(i.contaId, l); }
 for (const ct of tabela('contas').todos()) {
  if (ct.juntadaCom) continue; const its = itensPorConta.get(ct.id) ?? [];
  if (!its.length || its.some(i => !i.cancelado)) continue;
  const quando = its.map(i => i.canceladoEm || '').sort().pop(); if (!noPeriodo(quando)) continue;
  atend.push({modulo:nomeTipoSalao(ct.tipo), numero:ct.numero, nome:ct.nome || '', valor:its.reduce((t, i) => t + Math.round(i.qtd * i.preco), 0), motivo:its[its.length - 1].motivoCancelamento || its[its.length - 1].motivo || '', por:its[its.length - 1].canceladoPor || its[its.length - 1].autorizadoPor || ''});
 }
 if (typeof tabDelivery === 'function') for (const p of tabDelivery().todos()) if (p.status === 'cancelado' && noPeriodo(p.canceladoEm)) atend.push({modulo:'Delivery', numero:p.numero, nome:p.clienteNome || '', valor:totalDelivery(p), motivo:p.motivo || '', por:p.canceladoPor || ''});
 const mods = new Map(), m = k => mods.get(k) ?? mods.set(k, {modulo:k, atendimentos:0, valorAtendimentos:0, itens:0, valorItens:0}).get(k);
 for (const a of atend) { const x = m(a.modulo); x.atendimentos++; x.valorAtendimentos += a.valor; }
 for (const i of d.cancelamentos?.itens ?? []) { const x = m(i.modulo || 'Balcão'); x.itens += Number(i.qtd) || 0; x.valorItens += i.valor || 0; }
 const ordem = ['Balcão', 'Mesa', 'Comanda', 'Delivery'];
 return {atendimentos:atend, porModulo:[...mods.values()].sort((a, b) => ordem.indexOf(a.modulo) - ordem.indexOf(b.modulo))};
}
function dadosFechamentoCaixa(c) { const d = dadosFechamentoBase(c); Object.assign(d.cancelamentos, cancelamentosPorModulo(c, d)); return d; }
function dadosFechamentoBase(c) {
 const r = dadosResumoPdv(c), todas = tabela('vendas').todos().filter(v => v.caixaSessao === c.id), hm = m => new Date(m.data).toLocaleTimeString('pt-BR', {hour:'2-digit', minute:'2-digit', timeZone:'America/Fortaleza'});
 const porChave = (l, k, val, q = () => 1) => { const m = new Map(); for (const x of l) { const n = k(x) || '—', a = m.get(n) ?? {nome:n, q:0, t:0}; a.q += q(x); a.t += val(x); m.set(n, a); } return [...m.values()].sort((a, b) => b.t - a.t); };
 const itens = r.vs.flatMap(v => (v.itens ?? []).filter(i => !i.cancelado).map(i => ({...i, v}))), liq = i => Math.round(i.qtd * i.preco) - (i.desconto || 0);
 const prods = porChave(itens, i => i.descricao, liq, i => i.qtd).map(x => ({descricao:x.nome, qtd:Math.round(x.q * 1000) / 1000, total:x.t}));
 const cats = porChave(itens, i => tabela('categorias').porId(i.categoriaId || porIdProduto(i.produtoId)?.categoriaId)?.nome || tabela('categorias').porId(i.categoriaId || porIdProduto(i.produtoId)?.categoriaId)?.descricao || 'Sem categoria', liq, i => i.qtd).map(x => ({nome:x.nome, qtd:Math.round(x.q * 1000) / 1000, total:x.t}));
 const datas = r.vs.map(v => v.data).sort();
 return {caixa:c.caixa, operador:c.operador, turno:c.turno || '1', abertura:c.data, fechamento:c.fechadoEm || '', fechadoPor:c.fechadoPor || '',
  resumo:{recebimentos:0, bruto:r.bruto, descontos:r.desc, acrescimos:[{nome:'Taxa de serviço', valor:r.servico}, {nome:'Couvert artístico', valor:r.couvert}, {nome:'Taxa de entrega', valor:r.taxas}], cancelados:r.cancelados, devolucoes:r.devol, fundo:r.fundo, fundoSoma:r.fundoSoma, reforco:r.reforco, sangria:r.sangria, liquido:r.liquido},
  formas:r.formas.map(f => ({forma:f.forma, calculado:f.calculado, informado:c.declarado && f.forma in c.declarado ? c.declarado[f.forma] : null})),
  movs:r.movs.filter(m => ['sangria', 'reforco', 'devolucao'].includes(m.tipo)).map(m => ({tipo:m.tipo, forma:m.forma || '', valor:m.valor, motivo:m.motivo || '', hora:hm(m), por:m.autorizadoPor || m.usuario || ''})),
  modulos:porChave(r.vs, v => CANAIS_PDV[v.canal] ?? v.canal ?? 'Balcão', v => v.total || 0), vendedores:porChave(r.vs, v => v.vendedor || v.operador, v => v.total || 0), garcons:garconsDoCaixa(r.vs),
  produtos:prods, categorias:cats,
  cancelamentos:{vendas:todas.filter(v => v.status === 'cancelada').map(v => ({numero:v.numero, modulo:CANAIS_PDV[v.canal] ?? 'Balcão', total:v.total, motivo:v.motivo || '', por:v.autorizadoPor || ''})), itens:[...r.vs.flatMap(v => (v.cancelados ?? []).map(i => ({venda:v.numero, modulo:CANAIS_PDV[v.canal] ?? 'Balcão', descricao:i.descricao, qtd:i.qtd, valor:i.valor, em:i.em, motivo:i.motivo || '', por:i.autorizadoPor || i.usuario || ''}))),
   ...tabela('contaItens').todos().filter(i => i.cancelado && !i.transferidoPara && i.canceladoEm && i.canceladoEm >= c.data && i.canceladoEm <= (c.fechadoEm || new Date().toISOString())).map(i => { const ct = tabela('contas').porId(i.contaId); return {venda:ct ? `${ct.numero}` : '', modulo:ct ? nomeTipoSalao(ct.tipo) : 'Mesa', descricao:i.descricao, qtd:i.qtd, valor:Math.round(i.qtd * i.preco), em:i.canceladoEm, motivo:i.motivoCancelamento || '', por:i.canceladoPor || i.autorizadoPor || ''}; })]},
  vendaForma:(() => { const m = new Map(); for (const v of r.vs) { let troco = v.troco || 0; for (const pg of v.pagamentos ?? []) { const a = m.get(pg.forma) ?? {forma:pg.forma, q:0, total:0}; a.q++; a.total += pg.valor || 0; m.set(pg.forma, a); } } return [...m.values()].sort((a, b) => b.total - a.total); })(),
  atendimentos:porChave(r.vs, v => CANAIS_PDV[v.canal] ?? v.canal ?? 'Balcão', v => v.total || 0).map(x => ({tipo:x.nome, q:x.q, total:x.t, media:x.q ? Math.round(x.t / x.q) : 0})),
  entregadores:porChave(r.vs.filter(v => v.entrega?.entregador), v => v.entrega.entregador, v => v.entrega.taxa || 0).map(x => ({nome:x.nome, q:x.q, taxa:x.t})),
  auditoria:tabela('auditoria').todos().filter(a => a.em >= c.data && a.em <= (c.fechadoEm || new Date().toISOString()) && (!a.caixa || String(a.caixa) === String(c.caixa)) && !/^(Caixa aberto|Login|Entrou)/i.test(a.acao || '')).sort((a, b) => a.em.localeCompare(b.em)).slice(-300)
   .map(a => ({hora:new Date(a.em).toLocaleTimeString('pt-BR', {hour:'2-digit', minute:'2-digit', timeZone:'America/Fortaleza'}), acao:a.acao, detalhe:a.detalhe || '', usuario:a.usuario || '', autorizadoPor:a.autorizadoPor || ''})),
  ...(() => { // canais (varejo × atacado pelo preço do item; mesa/comanda = restaurante), a prazo, delivery e mesas em aberto
   const atac = i => { const p = porIdProduto(i.produtoId); return p && Number(p.precoAtacado) > 0 && p.precoAtacado !== p.precoVarejo && i.preco === p.precoAtacado; };
   const can = {Varejo:0, Atacado:0, Restaurante:0, Delivery:0}; for (const v of r.vs) { const k = ['mesa', 'comanda'].includes(v.canal) ? 'Restaurante' : ['delivery', 'app'].includes(v.canal) ? 'Delivery' : null;
    if (k) { can[k] += v.total || 0; continue; } const it = (v.itens ?? []).filter(i => !i.cancelado), ta = it.filter(atac).reduce((t, i) => t + Math.round(i.qtd * i.preco) - (i.desconto || 0), 0); can.Atacado += Math.min(ta, v.total || 0); can.Varejo += (v.total || 0) - Math.min(ta, v.total || 0); }
   const prazo = new Set(formasAtivas().filter(f => f.geraReceber).map(f => f.descricao)), deliv = r.vs.filter(v => ['delivery', 'app'].includes(v.canal));
   const abertas = typeof contasAbertasSalao === 'function' ? [...contasAbertasSalao('mesa'), ...contasAbertasSalao('comanda')].reduce((t, x) => t + Math.max(0, x.total - x.parciais.reduce((a, y) => a + y.valor, 0)), 0) : 0;
   return {canais:Object.entries(can).map(([nome, valor]) => ({nome, valor})), aPrazo:r.vs.reduce((t, v) => t + (v.pagamentos ?? []).filter(p => prazo.has(p.forma)).reduce((a, p) => a + p.valor, 0), 0),
    deliveryOnline:deliv.filter(v => v.canal === 'app' || (v.pagamentos ?? []).some(p => p.online)).reduce((t, v) => t + (v.total || 0), 0), deliveryEntrega:deliv.filter(v => !(v.canal === 'app' || (v.pagamentos ?? []).some(p => p.online))).reduce((t, v) => t + (v.total || 0), 0), mesasAbertas:abertas}; })(),
  pendentes:c.pendentes ?? (c.aberto !== false ? atendimentosPendentes() : null), // o que estava em aberto na hora do fechamento
  terminal:typeof svcCfg === 'function' ? (svcCfg().rotulo || svcCfg().estacao || '') : '', sistema:`2kStore ${versao}`,
  descontos:r.vs.filter(v => (v.desconto || 0) > 0).map(v => ({numero:v.numero, valor:v.desconto, por:v.descontoPor || v.operador || ''})),
  estat:{vendas:r.vs.length, itens:itens.reduce((t, i) => t + (i.qtd || 0), 0), ticket:r.vs.length ? Math.round(r.liquido / r.vs.length) : 0, primeira:datas[0] || '', ultima:datas[datas.length - 1] || '', pessoas:r.vs.reduce((t, v) => t + (v.couvert?.h || 0) + (v.couvert?.m || 0), 0)}};
}
// noFechamento: chamado ao fechar o caixa (segue a opção "imprimir: automático / perguntar / não"); manual: botão Imprimir do resumo.
async function imprimirFechamentoCaixa(c, noFechamento = false, manual = false) {
 const p = docPrefs(), modo = p.fechImprimir || 'auto';
 if (noFechamento && modo === 'nao') return;
 if (noFechamento && modo === 'perguntar' && !(await confirmarPdv('Fechamento de caixa', 'Imprimir a conferência do fechamento de caixa?', 'Imprimir'))) return;
 const cfg = impressoraCfg(), mm = parseInt(cfg.bobina) || 80, doc = documentoImpressao('fechamento', dadosFechamentoCaixa(c), p.fechamento, {largura:mm - 8});
 const copias = manual ? 1 : Math.max(1, Math.min(3, Number(p.fechCopias) || 1));
 const pagina = doc.modelo.startsWith('a4') ? '@page{size:A4;margin:8mm}' : `@page{size:${mm}mm auto;margin:3mm}`;
 return imprimirHtml(Array.from({length:copias}, () => doc.html).join('<div style="break-after:page;height:8mm"></div>'), doc.titulo, doc.css, pagina);
}

// ---------- envio do fechamento aos administradores (e-mail, Telegram, WhatsApp pelo 2K Service) ----------
// Vai com o texto do fechamento e, se marcado, o PDF e a planilha do resumo. Sem o serviço no ar, fica na fila deste computador
// e sai sozinho quando ele voltar (a cada 5 minutos).
const FILA_FECH = '2kstore.fechamentos.envio';
function relatorioFechamento(d) {
 const linhas = [], sec = (t, l) => { if (l.length) { linhas.push([`— ${t} —`, '']); linhas.push(...l); } }, R = d.resumo || {};
 sec('Totais', [['Venda bruta', R.bruto], ...(R.acrescimos || []).filter(a => a.valor).map(a => [a.nome, a.valor]), ['Descontos', -R.descontos], ['Vendas canceladas (fora do total)', R.cancelados], ['Fundo de caixa', R.fundo], ['Reforços', R.reforco], ['Sangrias', -R.sangria], ['Devoluções', -R.devolucoes], ['Total líquido', R.liquido]]);
 sec('Formas de pagamento (calculado / informado / diferença)', (d.formas || []).filter(f => f.calculado || f.informado).flatMap(f => [[`${f.forma} · calculado`, f.calculado], [`${f.forma} · informado`, f.informado ?? 0], [`${f.forma} · diferença`, (f.informado ?? 0) - f.calculado]]));
 sec('Vendas por forma de pagamento', (d.vendaForma || []).map(f => [`${f.forma} (${f.q})`, f.total]));
 sec('Vendas por módulo', (d.modulos || []).map(m => [`${m.nome} (${m.q})`, m.t]));
 sec('Sangrias e reforços', (d.movs || []).map(m => [`${m.hora} ${m.tipo} ${m.forma} ${m.motivo}`.trim(), m.tipo === 'reforco' ? m.valor : -m.valor]));
 sec('Taxa de serviço e couvert por garçom', (d.garcons || []).flatMap(g => [[`${g.nome} · taxa de serviço (${g.contas} contas)`, g.servico], [`${g.nome} · couvert`, g.couvert]]));
 sec('Produtos vendidos', (d.produtos || []).map(x => [`${num4(x.qtd)}x ${x.descricao}`, x.total]));
 if (secoesFechamento(docPrefs()).pendentes && d.pendentes?.q) sec('Atendimentos pendentes no fechamento', [...d.pendentes.grupos.flatMap(g => [[`${g.nome} (${g.q})`, g.total], ...g.lista.slice(0, 40).map(x => [`   ${[x.numero, x.nome, x.status].filter(Boolean).join(' · ')}`, x.total])]), [`Total pendente (${d.pendentes.q})`, d.pendentes.total]]);
 const sf = secoesFechamento(docPrefs()), C = d.cancelamentos || {};
 if (sf.cancelamentos) {
  sec('Cancelamentos por módulo', (C.porModulo || []).flatMap(m => [[`${m.modulo} · atendimentos cancelados (${m.atendimentos})`, m.valorAtendimentos], [`${m.modulo} · itens cancelados (${num4(m.itens)})`, m.valorItens]]));
  sec('Atendimentos cancelados', (C.atendimentos || []).map(a => [[a.modulo, a.numero, a.nome, a.motivo, a.por].filter(Boolean).join(' · '), a.valor]));
  if ((C.porModulo || []).length) sec('Totais de cancelamento', [[`Total de vendas/atendimentos cancelados (${(C.atendimentos || []).length})`, (C.atendimentos || []).reduce((t, a) => t + (a.valor || 0), 0)], [`Total de itens cancelados (${num4((C.itens || []).reduce((t, x) => t + (Number(x.qtd) || 0), 0))})`, (C.itens || []).reduce((t, x) => t + (x.valor || 0), 0)]]);
  if (sf.cancelItens) sec('Itens cancelados', (C.itens || []).map(x => [`${num4(x.qtd)}x ${x.descricao} · ${x.modulo || 'Balcão'} ${x.venda} · ${x.motivo || ''} · ${x.por}`, x.valor]));
 }
 return {titulo:`Fechamento de caixa ${d.caixa}`, arquivo:`fechamento-caixa-${d.caixa}`, subtitulo:`Operador ${d.operador} · abertura ${dataHoraBr(d.abertura)}${d.fechamento ? ' · fechamento ' + dataHoraBr(d.fechamento) : ''}`,
  colunas:[{t:'Descrição'}, {t:'Valor', tipo:'moeda'}], linhas:linhas.map(([a, b]) => [a, b === '' ? null : b])};
}
const blobBase64 = b => new Promise((ok, erro) => { const f = new FileReader(); f.onload = () => ok(String(f.result).split(',')[1] || ''); f.onerror = () => erro(f.error); f.readAsDataURL(b); });
function textoFechamento(d) {
 const R = d.resumo || {}, l = DOC.loja() || {};
 return `🧾 *Fechamento de caixa ${d.caixa}* · ${l.nome || l.razao || config.empresa || ''}\nOperador: ${d.operador} · ${dataHoraBr(d.abertura)}${d.fechamento ? ' até ' + dataHoraBr(d.fechamento) : ''}\n\n`
  + `Venda bruta: ${brl(R.bruto)}\n${(R.acrescimos || []).filter(a => a.valor).map(a => `${a.nome}: ${brl(a.valor)}\n`).join('')}Descontos: ${brl(R.descontos)}\nCancelado: ${brl(R.cancelados)}\nSangrias: ${brl(R.sangria)}\n*Total líquido: ${brl(R.liquido)}*\n\n`
  + `*Conferência*\n${(d.formas || []).filter(f => f.calculado || f.informado).map(f => `${f.forma}: sistema ${brl(f.calculado)} · informado ${brl(f.informado ?? 0)} · dif. ${brl((f.informado ?? 0) - f.calculado)}`).join('\n')}\n`
  + `*Diferença total: ${brl((d.formas || []).reduce((t, f) => t + ((f.informado ?? 0) - f.calculado), 0))}*`
  + (secoesFechamento(docPrefs()).cancelamentos && (d.cancelamentos?.porModulo || []).length ? `\n\n❌ *Cancelamentos*\n${d.cancelamentos.porModulo.map(m => `${m.modulo}: ${[m.atendimentos ? `${m.atendimentos} ${({'Balcão':'venda(s) cancelada(s)', Mesa:'mesa(s) cancelada(s)', Comanda:'comanda(s) cancelada(s)', Delivery:'delivery(s) cancelado(s)'})[m.modulo] ?? 'cancelado(s)'} ${brl(m.valorAtendimentos)}` : '', m.itens ? `${num4(m.itens)} item(ns) cancelado(s) ${brl(m.valorItens)}` : ''].filter(Boolean).join(' · ')}`).join('\n')}\n*Total: ${(d.cancelamentos.atendimentos || []).length} venda(s)/atendimento(s) ${brl((d.cancelamentos.atendimentos || []).reduce((t, a) => t + (a.valor || 0), 0))} · ${num4((d.cancelamentos.itens || []).reduce((t, x) => t + (Number(x.qtd) || 0), 0))} item(ns) ${brl((d.cancelamentos.itens || []).reduce((t, x) => t + (x.valor || 0), 0))}*` : '')
  + (secoesFechamento(docPrefs()).pendentes && d.pendentes?.q ? `\n\n⚠️ *Atendimentos pendentes*\n${textoAtendPendentes(d.pendentes)}` : '');
}
async function enviarFechamentoCaixa(c, forcar = false) {
 const p = docPrefs(), env = {email:false, telegram:false, whatsapp:false, pdf:true, xlsx:true, ...(p.fechEnviar || {})};
 if (!forcar && !env.email && !env.telegram && !env.whatsapp && !p.fechCego) return null;
 const d = dadosFechamentoCaixa(c), l = DOC.loja() || {}, anexos = [], r = relatorioFechamento(d), nome = `fechamento-caixa-${d.caixa}-${diaDe(d.abertura).replace(/-/g, '')}`;
 if (env.pdf) anexos.push({nome:nome + '.pdf', tipo:'application/pdf', base64:await blobBase64(relatorioPdf(r))});
 if (env.xlsx) anexos.push({nome:nome + '.xlsx', tipo:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', base64:await blobBase64(relatorioXlsx(r))});
 const canais = p.fechCego && !env.email && !env.telegram && !env.whatsapp ? {email:true, telegram:true, whatsapp:true} : {email:env.email, telegram:env.telegram, whatsapp:env.whatsapp};
 const pedido = {id:c.id, titulo:`FECHAMENTO DE CAIXA - ${dataBr(diaDe(d.abertura))} - ${l.razao || l.nome || config.empresa || ''}`.trim(), texto:textoFechamento(d), anexos, canais};
 try { const x = await svcChamar('/avisos/documento', {corpo:pedido, tempoMs:30000}); if (x && x.ok === false) throw new Error(x.erro || 'O serviço não aceitou o envio.');
  auditar('caixa', 'Fechamento enviado aos administradores', `Caixa ${d.caixa} · ${Object.entries(canais).filter(([, s]) => s).map(([k]) => k).join(', ')}`); return x; }
 catch (e) { const f = armazem.ler(FILA_FECH, []); if (!f.some(x => x.id === c.id)) f.push({id:c.id, em:new Date().toISOString()}); armazem.gravar(FILA_FECH, f.slice(-30)); throw e; }
}
async function reenviarFechamentosPendentes() {
 const f = armazem.ler(FILA_FECH, []); if (!f.length) return;
 for (const x of f) { const c = tabela('caixas').porId(x.id); if (!c) continue; try { await enviarFechamentoCaixa(c, true); armazem.gravar(FILA_FECH, armazem.ler(FILA_FECH, []).filter(y => y.id !== x.id)); } catch { return; } }
}
setInterval(() => reenviarFechamentosPendentes().catch(() => {}), 5 * 60000);
