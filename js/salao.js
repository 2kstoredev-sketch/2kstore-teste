'use strict';
// Salão: mesas e comandas dentro do 2KPDV. Os itens ficam em registros próprios (contaItens), um por lançamento,
// para que vários caixas e os celulares dos garçons lancem na mesma conta sem sobrescrever uns aos outros.
const lerNumSalao = numero;
const tabContas = () => tabela('contas'), tabContaItens = () => tabela('contaItens');
const CFG_SALAO = '2kstore.salao.cfg';
const cfgSalao = tipo => ({justificar:false, imprimirTransf:false, justificarJuntar:false, imprimirJuntar:false, imprimirCanc:false, ...(armazem.ler(CFG_SALAO, {})[tipo] ?? {})});
// Histórico do item (transferências e junções): fica embaixo do produto na conta, no comprovante e no relatório, para quem for cancelar depois.
const horaSalao = iso => iso ? new Date(iso).toLocaleTimeString('pt-BR', {hour:'2-digit', minute:'2-digit', timeZone:'America/Fortaleza'}) : '';
const textoHistItem = h => `${h.tipo === 'juntar' ? 'Veio da junção de' : 'Transferido de'} ${h.de} · ${horaSalao(h.em)} · ${h.por}${h.autorizou && h.autorizou !== h.por ? ' (aut. ' + h.autorizou + ')' : ''}${h.motivo ? ' · motivo: ' + h.motivo : ''}`;
const histItemHtml = i => (i.historico ?? []).map(h => `<br><small class="hist-item">↪ ${esc(textoHistItem(h))}</small>`).join('');
function comprovanteSalao(titulo, linhas, quem) {
 if (typeof comprovanteHtml !== 'function') return;
 imprimirComprovantePdv(comprovanteHtml({titulo, subtitulo:dataHoraBr(new Date().toISOString()), corpo:linhas.map(l => `<div>${l}</div>`).join(''),
  rodape:`<br><br><div class="c">______________________________<br>${esc(quem || nomeUsuario())}</div>`}), titulo);
}
const travaQtdSalao = () => armazem.ler(CFG_SALAO, {}).travaQtd !== false;
const nomeTipoSalao = t => t === 'mesa' ? 'Mesa' : 'Comanda';
const salaoEstado = {tipo:'mesa', tmr:null};
const itensDaContaSalao = ids => tabContaItens().todos().filter(i => ids.includes(i.contaId) && !i.cancelado).sort((a, b) => (a.em ?? '').localeCompare(b.em ?? ''));
// De onde veio cada lançamento: caixa, garçom no celular ou o próprio cliente pelo QR Code da mesa (2Kclick).
const ORIGEM_SALAO = {caixa:['🖥', 'Caixa'], mobile:['📱', 'Garçom no celular'], '2kclick':['🔳', 'Cliente pelo QR Code'], autoatendimento:['🔳', 'Cliente pelo QR Code']};
const origemItemSalao = i => ORIGEM_SALAO[i.origem] ? i.origem : 'caixa';
// Taxa de serviço (Configurações da mesa): vale para mesa e comanda. A conta pode ficar sem a taxa quando o gerente tira
// (permissão "Remover taxa de serviço") ou quando foi aberta pelo cliente no QR Code do 2Kclick com a loja sem taxa no autoatendimento.
const cfgTaxaServico = () => { const c = cfgLer('mesa'); return {ativo:c.taxaServico ?? true, pct:Math.max(0, Math.min(100, Number(c.taxaPct ?? 10) || 0))}; };
const pctServicoConta = l => { const t = cfgTaxaServico(); if (!t.ativo || !t.pct) return 0; if (l.some(x => x.semTaxaServico)) return 0; return t.pct; };
// Couvert artístico (Configurações da mesa): valor por pessoa (masculino e feminino), informado na conta.
const cfgCouvert = () => { const c = cfgLer('mesa'), r = x => Math.round((Number(x) || 0) * 100); return {ativo:!!c.couvert, masc:r(c.couvertMasc ?? 8), fem:r(c.couvertFem ?? 8)}; };
const couvertConta = l => { const cf = cfgCouvert(); if (!cf.ativo || l.some(x => x.semCouvert)) return {h:0, m:0, valor:0}; const p = l.find(x => x.pessoas)?.pessoas ?? {}, h = Math.max(0, p.h | 0), m = Math.max(0, p.m | 0); return {h, m, valor:h * cf.masc + m * cf.fem}; };
const valorServico = (base, pct) => Math.round(Math.max(0, base) * (pct || 0) / 100);
const totalContaSalao = ids => itensDaContaSalao(ids).reduce((s, i) => s + Math.round(i.qtd * i.preco), 0);
// Duas estações podem abrir a mesma mesa ao mesmo tempo: tratamos todos os registros abertos do mesmo número como uma conta só.
function contasAbertasSalao(tipo) {
 const por = new Map(), totaisPorConta = new Map(); // uma passada pelos itens (antes era uma por conta)
 const origens = new Map();
 for (const i of tabContaItens().todos()) if (!i.cancelado) { totaisPorConta.set(i.contaId, (totaisPorConta.get(i.contaId) ?? 0) + Math.round(i.qtd * i.preco)); const o = origemItemSalao(i) === 'autoatendimento' ? '2kclick' : origemItemSalao(i); (origens.get(i.contaId) ?? origens.set(i.contaId, new Set()).get(i.contaId)).add(o); }
 for (const c of tabContas().todos().filter(x => x.tipo === tipo && x.status === 'aberta')) { const g = por.get(String(c.numero)) ?? []; g.push(c); por.set(String(c.numero), g); }
 return [...por.entries()].map(([numero, l]) => { l.sort((a, b) => a.abertaEm.localeCompare(b.abertaEm)); const ids = l.map(x => x.id), p = l[0];
  return {numero, ids, principal:p, nome:l.find(x => x.nome)?.nome ?? '', abertaEm:p.abertaEm, preFechada:l.some(x => x.preFechada), mobile:l.some(x => x.origem === 'mobile'), origens:[...new Set(ids.flatMap(id => [...(origens.get(id) ?? [])]).concat(l.some(x => x.autoatendimento) ? ['2kclick'] : []))], parciais:l.flatMap(x => x.parciais ?? []), ...(() => { const consumo = ids.reduce((t, id) => t + (totaisPorConta.get(id) ?? 0), 0), servicoPct = pctServicoConta(l), servico = valorServico(consumo, servicoPct), couvert = couvertConta(l); return {consumo, servicoPct, servico, couvert, total:consumo + servico + couvert.valor}; })()}; })
  .sort((a, b) => (Number(a.numero) - Number(b.numero)) || a.numero.localeCompare(b.numero));
}
const contaSalao = (tipo, numero) => contasAbertasSalao(tipo).find(c => c.numero === String(numero)) ?? null;
function garantirContaSalao(tipo, numero, nome = '') {
 let c = contaSalao(tipo, numero); if (c) return c;
 tabContas().salvar({id:`${tipo}-${numero}-${Date.now().toString(36)}${Math.random().toString(36).slice(2, 5)}`, tipo, numero:String(numero), nome, status:'aberta', abertaEm:new Date().toISOString(), atendente:nomeUsuario(), origem:'caixa', preFechada:false, parciais:[]});
 return contaSalao(tipo, numero);
}
function lancarItemSalao(conta, p, qtd, obs, atendente, extra = null) {
 tabContaItens().salvar({id:`${conta.principal.id}-${novoId().slice(0, 8)}`, contaId:conta.principal.id, produtoId:p.id, codigo:p.codigo, descricao:extra?.descricao ?? p.descricao, categoriaId:p.categoriaId ?? '', qtd, preco:extra?.preco ?? (Number(p.precoOferta) > 0 ? p.precoOferta : p.precoVarejo ?? p.venda ?? 0), obs, atendente:atendente || nomeUsuario(), em:new Date().toISOString(), cancelado:false, origem:'caixa', ...(extra?.tamanho ? {tamanho:extra.tamanho} : {}), ...(extra?.hh ? {hh:true, precoCheio:extra.precoCheio} : {})});
}
function salaoContaPaga(contaId, venda) {
 const c = tabContas().porId(contaId); if (!c) return;
 for (const x of tabContas().todos().filter(y => y.status === 'aberta' && y.tipo === c.tipo && y.numero === c.numero)) tabContas().salvar({id:x.id, status:'paga', fechadaEm:new Date().toISOString(), vendaId:venda.id, vendaNumero:venda.numero});
}
const minutosSalao = c => Math.max(0, Math.round((Date.now() - Date.parse(c.abertaEm)) / 60000));
const hhmmSalao = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
// ----- tela -----
document.head.insertAdjacentHTML('beforeend', `<style>
#salao{position:absolute;inset:0 0 var(--pdv-barra,46px) 0;background:var(--pdv-fundo);color:var(--pdv-tx);display:none;flex-direction:column;z-index:5}#salao.aberto{display:flex}
#salao .sl-topo{display:flex;gap:10px;align-items:center;padding:12px 16px;background:var(--pdv-painel);border-bottom:1px solid var(--pdv-linha);flex-wrap:wrap}
#salao .sl-topo input{padding:10px 12px;border-radius:8px;border:1px solid var(--pdv-linha);background:var(--pdv-cartao);color:var(--pdv-tx);font:inherit;width:240px}
#salao button,.pdv-modos button{border:1px solid var(--pdv-linha);background:var(--pdv-cartao);color:var(--pdv-tx);border-radius:8px;padding:9px 13px;font:600 13px inherit;cursor:pointer}
#salao button.on,.pdv-modos button.on{background:var(--pdv-destaque);color:#fff;border-color:var(--pdv-destaque)}
#salao .sl-grade{flex:1;overflow:auto;padding:16px;display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:12px;align-content:start}
#salao .sl-card{position:relative;background:var(--pdv-cartao);border:2px solid #d9b94a;border-radius:12px;padding:12px;text-align:center;cursor:pointer}#salao .sl-card.a{border-color:#e78a6b}#salao .sl-card.p{border-color:#5aa9e6}
#salao .sl-card b{display:block;font-size:22px}#salao .sl-card small{display:block;color:var(--pdv-mudo)}#salao .sl-card .ic{position:absolute;right:8px;top:6px;font-size:14px}#salao .sl-card .ic.l{right:auto;left:8px}
.pdv-modos{position:absolute;left:0;right:0;bottom:0;height:var(--pdv-barra,46px);display:flex;gap:6px;align-items:center;z-index:9;background:var(--pdv-esq,var(--pdv-painel));padding:0 10px;border-top:1px solid var(--pdv-linha);box-sizing:border-box}
.pdv-modos button{padding:6px 12px}.pdv-modos .vis{margin-left:auto;display:flex;gap:4px;align-items:center;font-size:12px;color:var(--pdv-mudo)}.pdv-modos .vis[hidden]{display:none}.pdv-modos .vis button{padding:5px 9px}
/* visuais de mesa/comanda: cards (padrão), balões e lista */
#salao[data-vis="baloes"] .sl-grade{grid-template-columns:repeat(auto-fill,minmax(132px,1fr));gap:16px;justify-items:center}
#salao[data-vis="baloes"] .sl-card{width:132px;height:132px;border-radius:50%;display:flex;flex-direction:column;align-items:center;justify-content:center;padding:6px}
#salao[data-vis="baloes"] .sl-card>div:first-of-type{font-size:16px!important}#salao[data-vis="baloes"] .sl-card b{font-size:19px;max-width:100px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
#salao[data-vis="lista"] .sl-grade{grid-template-columns:1fr;gap:6px}
#salao[data-vis="lista"] .sl-card{display:flex;align-items:center;gap:16px;text-align:left;padding:8px 16px;border-radius:8px;border-width:0 0 0 6px}
#salao[data-vis="lista"] .sl-card>div:first-of-type{font-size:20px!important}#salao[data-vis="lista"] .sl-card b{font-size:18px;flex:1;min-width:0}#salao[data-vis="lista"] .sl-card small{min-width:84px;text-align:right}
#salao[data-vis="lista"] .sl-card .ic,#salao[data-vis="lista"] .sl-card .ic.l{position:static}
.sl-tab{width:100%;border-collapse:collapse}.sl-tab td,.sl-tab th{padding:6px 8px;border-bottom:1px solid var(--pdv-linha);text-align:left}.sl-tab .n{text-align:right}
</style>`);
el('pdv').insertAdjacentHTML('beforeend', `<div id="salao"></div><div class="pdv-modos" id="pdvModos"><button data-m="pdv" class="on">PDV</button><button data-m="mesa">MESA</button><button data-m="comanda">COMANDA</button><button data-m="delivery">DELIVERY</button><span class="vis" id="pdvVis" hidden>Visual: <button data-v="cards" title="Cartões">▦ Cards</button><button data-v="baloes" title="Balões">⬭ Balões</button><button data-v="lista" title="Lista">☰ Lista</button></span></div>`);
let modoAtualPdv = 'pdv';
const VIS_PDV = ['cards', 'baloes', 'lista'];
const visPdv = m => { const v = pdvPrefs.ler('vis-' + m, 'cards'); return VIS_PDV.includes(v) ? v : 'cards'; };
function aplicarVisPdv() {
 const s = el('salao'), d = el('delivery'), m = modoAtualPdv;
 if (s) s.dataset.vis = visPdv(salaoEstado.tipo || 'mesa'); if (d) d.dataset.vis = visPdv('delivery');
 el('pdvVis').hidden = m === 'pdv'; if (m !== 'pdv') for (const b of el('pdvVis').querySelectorAll('[data-v]')) b.classList.toggle('on', b.dataset.v === visPdv(m));
}
const marcarModo = m => { modoAtualPdv = m; for (const b of el('pdvModos').querySelectorAll('[data-m]')) b.classList.toggle('on', b.dataset.m === m); aplicarVisPdv(); };
el('pdvModos').onclick = e => {
 const v = e.target.closest('[data-v]'); if (v) { pdvPrefs.gravar('vis-' + modoAtualPdv, v.dataset.v); aplicarVisPdv(); return; }
 const b = e.target.closest('[data-m]'); if (!b) return; executarPdv(() => modoPdv(b.dataset.m));
};
async function modoPdv(m) {
 clearInterval(salaoEstado.tmr); el('salao').classList.remove('aberto'); if (typeof deliveryFechar === 'function') deliveryFechar();
 marcarModo(m);
 if (m === 'mesa' || m === 'comanda') { salaoEstado.tipo = m; desenharSalao(); el('salao').classList.add('aberto'); salaoEstado.tmr = setInterval(() => { if (!document.querySelector('.pdv-dlg[open]')) desenharSalao(true); }, 15000); el('salaoNum')?.focus(); }
 else if (m === 'delivery') { if (typeof deliveryAbrir === 'function') deliveryAbrir(); else msgPdv('Delivery ainda não carregado.', true); }
 else el('pdvCodigo').focus();
}
function desenharSalao(leve = false) {
 const t = salaoEstado.tipo, nome = nomeTipoSalao(t), cs = contasAbertasSalao(t), box = el('salao');
 if (leve && el('salaoGrade')) { el('salaoGrade').innerHTML = cartoesSalao(cs, t); return; }
 box.innerHTML = `<div class="sl-topo"><input id="salaoNum" placeholder="Número ou nome da ${nome.toLowerCase()}" autocomplete="off"><button id="slAbrir" class="on">ABRIR / LANÇAR</button><span style="flex:1"></span><button id="slReimp">REIMPRIMIR</button><button id="slParc">PAGAMENTO PARCIAL</button><button id="slCfg">⚙ CONFIG</button><button id="slMob">📱 MOBILE</button></div><div class="sl-grade" id="salaoGrade">${cartoesSalao(cs, t)}</div>`;
 const abrir = () => { const n = el('salaoNum').value.trim(); if (!n) return; const c = contasAbertasSalao(t).find(x => x.numero === n) ?? contasAbertasSalao(t).find(x => x.nome && norm(x.nome).includes(norm(n))); executarPdv(() => editarContaSalao(t, c ? c.numero : n)); };
 el('slAbrir').onclick = abrir; el('salaoNum').oninput = ev => { const f = norm(ev.target.value); for (const c of el('salaoGrade').children) c.style.display = !f || norm(c.textContent).includes(f) ? '' : 'none'; };
 el('salaoNum').onkeydown = e => { e.stopPropagation(); if (e.key === 'Enter') abrir(); };
 el('salaoGrade').onclick = e => { const c = e.target.closest('[data-n]'); if (c) executarPdv(() => editarContaSalao(t, c.dataset.n)); };
 el('slReimp').onclick = () => executarPdv(() => escolherContaSalao('Reimprimir conta', c => imprimirContaSalao(c)));
 el('slParc').onclick = () => executarPdv(() => escolherContaSalao('Pagamento parcial', c => pagamentoParcialSalao(c)));
 el('slMob').onclick = () => executarPdv(mobileSalao); el('slCfg').onclick = () => executarPdv(configSalao);
}
function cartoesSalao(cs, t) {
 return cs.length ? cs.map(c => { const m = minutosSalao(c); return `<div class="sl-card ${m > 45 ? 'a' : ''} ${c.preFechada ? 'p' : ''}" data-n="${esc(c.numero)}"><span class="ic sl-origens" title="${esc((c.origens ?? []).map(o => ORIGEM_SALAO[o][1]).join(', '))}">${(c.origens ?? []).filter(o => o !== 'caixa' || c.origens.length > 1).map(o => ORIGEM_SALAO[o][0]).join('')}</span>${c.preFechada ? '<span class="ic l">$</span>' : ''}${c.nome && c.nome !== c.numero ? `<span class="sl-num">${t === 'mesa' ? 'Mesa' : 'Com.'} ${esc(c.numero)}</span>` : ''}<div style="font-size:26px;opacity:.6">${t === 'mesa' ? '◍' : '◒'}</div><b>${esc(c.nome || c.numero)}</b><small>${brl(c.total)}</small><small>${hhmmSalao(m)}</small></div>`; }).join('') : `<p style="grid-column:1/-1;text-align:center;color:var(--pdv-mudo)">Nenhuma ${nomeTipoSalao(t).toLowerCase()} aberta. Digite o número acima para abrir.</p>`;
}
async function escolherContaSalao(titulo, fn) {
 const cs = contasAbertasSalao(salaoEstado.tipo); if (!cs.length) { msgPdv('Não há conta aberta.', true); return; }
 const i = await listaPdv({titulo, cols:[{t:nomeTipoSalao(salaoEstado.tipo)}, {t:'Tempo'}, {t:'Total', n:true}], linhas:cs.map(c => ({c:[c.nome || c.numero, hhmmSalao(minutosSalao(c)), brl(c.total)]})), ok:'Escolher', busca:false});
 if (i !== null) await fn(cs[i]);
}
// ----- editor da conta -----
async function editarContaSalao(tipo, numero) {
 const nome = nomeTipoSalao(tipo);
 return new Promise(resolve => {
  let conta = contaSalao(tipo, numero), prod = null;
  const d = document.createElement('dialog'); d.className = 'pdv-dlg'; d.dataset.tema = el('pdv').dataset.tema; d.style.width = 'min(920px,96vw)';
  d.innerHTML = `<form method="dialog" novalidate><h2>${nome.toUpperCase()} ${esc(numero)}</h2><div class="grade2"><label>Nome (opcional)<input name="nome" maxlength="40"></label><label>Atendente (F2)<input name="aten" value="${esc(nomeUsuario())}"></label>
   <label>Produto (F2)<input name="prod" autocomplete="off" autofocus></label><label>Quantidade<input name="qtd" value="1" inputmode="decimal"></label><label style="grid-column:1/-1">Observações<input name="obs" maxlength="80"></label></div>
   <div id="slRes" class="mudo" style="max-height:130px;overflow:auto"></div><button type="button" id="slAdd" style="margin:6px 0">+ Lançar</button><div style="max-height:36vh;overflow:auto"><table class="sl-tab"><thead><tr><th>Código</th><th>Produto</th><th>Hora</th><th>Atendente</th><th class="n">Qtd.</th><th class="n">Preço</th><th class="n">Total</th><th></th></tr></thead><tbody id="slIt"></tbody></table></div>
   <p style="font-size:20px;text-align:right"><b id="slTot"></b></p><p class="erro" role="alert"></p><div class="rodape"><button type="button" data-x>Fechar (Esc)</button><button type="button" id="slJun">JUNTAR</button><button type="button" id="slTx" hidden></button><button type="button" id="slCv" hidden></button><button type="button" id="slPre"></button><button type="button" id="slPag">FECHAR CONTA NO CAIXA</button><button type="button" id="slImp">IMPRIMIR</button></div></form>`;
  document.body.append(d);
  const q = n => d.querySelector(`[name=${n}]`), erro = t => { d.querySelector('.erro').textContent = t; };
  const desenhar = () => { conta = contaSalao(tipo, numero); const ids = conta?.ids ?? [], its = itensDaContaSalao(ids);
   d.querySelector('#slIt').innerHTML = its.map(i => `<tr><td>${esc(i.codigo)}</td><td>${esc(i.descricao)}${i.obs ? `<br><small class="mudo">${esc(i.obs)}</small>` : ''}${histItemHtml(i)}</td><td>${(i.em ? new Date(i.em).toLocaleTimeString('pt-BR', {hour:'2-digit', minute:'2-digit', timeZone:'America/Fortaleza'}) : '')}</td><td title="${esc(ORIGEM_SALAO[origemItemSalao(i)][1])}">${ORIGEM_SALAO[origemItemSalao(i)][0]} ${esc(i.atendente ?? '')}</td><td class="n">${fmtQtd(i.qtd)}</td><td class="n">${brl(i.preco)}</td><td class="n">${brl(Math.round(i.qtd * i.preco))}</td><td style="white-space:nowrap"><button type="button" data-tr="${esc(i.id)}" title="Transferir item para outra conta">⇄</button> <button type="button" data-c="${esc(i.id)}" title="Cancelar item">✕</button></td></tr>`).join('') || '<tr><td colspan="8" class="mudo">Sem itens.</td></tr>';
   const parc = (conta?.parciais ?? []).reduce((s, x) => s + x.valor, 0), tot = conta?.total ?? 0;
   d.querySelector('#slTot').textContent = `${conta?.servico || conta?.couvert?.valor ? `Consumo ${brl(conta.consumo)} · ` : ''}${conta?.servico ? `serviço ${fmtNum(conta.servicoPct, conta.servicoPct % 1 ? 1 : 0)}% ${brl(conta.servico)} · ` : ''}${conta?.couvert?.valor ? `couvert ${conta.couvert.h + conta.couvert.m}p ${brl(conta.couvert.valor)} · ` : ''}Total ${brl(tot)}${parc ? ` · pago ${brl(parc)} · falta ${brl(Math.max(0, tot - parc))}` : ''}`;
   const bt = d.querySelector('#slTx'), cfgT = cfgTaxaServico(); bt.hidden = !cfgT.ativo || !cfgT.pct || !conta; bt.textContent = conta?.servicoPct ? 'TIRAR TAXA DE SERVIÇO' : `COBRAR TAXA (${fmtNum(cfgT.pct, cfgT.pct % 1 ? 1 : 0)}%)`;
   const bc = d.querySelector('#slCv'); bc.hidden = !cfgCouvert().ativo || !conta; bc.textContent = conta?.principal && contaSemCouvert(conta) ? 'COBRAR COUVERT' : `COUVERT (${(conta?.couvert?.h ?? 0) + (conta?.couvert?.m ?? 0)} pessoa${(conta?.couvert?.h ?? 0) + (conta?.couvert?.m ?? 0) === 1 ? '' : 's'})`;
   d.querySelector('#slPre').textContent = conta?.preFechada ? 'REABRIR (tirar pré-fechamento)' : '$ PRÉ-FECHAR'; if (conta && !q('nome').value) q('nome').value = conta.nome;
   for (const b of d.querySelectorAll('[data-tr]')) b.onclick = async () => { salvarNome(); if (await transferirItemSalao(tipo, numero, its.find(x => x.id === b.dataset.tr))) desenhar(); };
   for (const b of d.querySelectorAll('[data-c]')) b.onclick = async () => { const it = its.find(x => x.id === b.dataset.c); if (await confirmarPdv('Cancelar item', 'Cancelar este lançamento?', 'Cancelar item')) { const motivo = await motivoCancelamentoPdv(); if (motivo === null) return; const aut = await liberar('mesa', 'Cancelar item', `${it?.descricao ?? ''} · ${nomeTipoSalao(tipo)} ${numero}${motivo ? ' · ' + motivo : ''}`); if (!aut) return; tabContaItens().salvar({id:b.dataset.c, cancelado:true, canceladoPor:nomeUsuario(), canceladoEm:new Date().toISOString(), autorizadoPor:aut, motivoCancelamento:motivo});
 if (cfgSalao(tipo).imprimirCanc) comprovanteSalao('CANCELAMENTO DE ITEM', [`<b>${esc(nomeTipoSalao(tipo))} ${esc(numero)}</b>`, `${fmtQtd(it.qtd)} x ${esc(it.descricao)} · ${brl(Math.round(it.qtd * it.preco))}`, `Motivo: ${esc(motivo || '—')}`, ...(it.historico ?? []).map(h => `<small>${esc(textoHistItem(h))}</small>`), `Cancelado por: ${esc(nomeUsuario())}`, `Autorizado por: ${esc(aut)}`]);
 desenhar(); } }; };
  const fechar = () => { d.close(); d.remove(); resolve(); };
  const achar = t => { const l = todosProdutos().filter(p => p.ativo && p.tipo !== 'insumo'), n = norm(t); return l.filter(p => p.codigo === t || p.barras === t || norm(p.descricao).includes(n)).slice(0, 30); };
  const mostrar = l => { d.querySelector('#slRes').innerHTML = l.map((p, n) => `<div><a href="#" data-p="${n}">${esc(p.codigo)} · ${esc(p.descricao)} · ${brl(p.precoVarejo ?? p.venda ?? 0)}</a></div>`).join(''); for (const a of d.querySelectorAll('[data-p]')) a.onclick = e => { e.preventDefault(); prod = l[+a.dataset.p]; q('prod').value = prod.descricao; trava(); d.querySelector('#slRes').innerHTML = ''; q('qtd').focus(); q('qtd').select(); }; };
  const trava = () => { const fix = travaQtdSalao() && prod && !unidadeFracionavel(prod.unidadeId); q('qtd').readOnly = !!fix; if (fix) q('qtd').value = '1'; q('qtd').title = fix ? 'Quantidade manual só para produto fracionado. Lance de novo para somar.' : ''; };
  const lancar = async () => {
   erro(''); const t = q('prod').value.trim(); if (!prod && t) { const l = achar(t); if (l.length === 1 || (l[0] && (l[0].codigo === t || l[0].barras === t))) { prod = l[0]; trava(); } else { mostrar(l); erro(l.length ? 'Escolha o produto na lista.' : 'Produto não encontrado.'); return; } }
   const qt = lerNumSalao(q('qtd').value); if (!prod || !(qt > 0)) { erro('Informe produto e quantidade.'); return; }
   if (conta?.preFechada) { erro('Conta pré-fechada. Reabra para lançar.'); return; }
   let rg; try { rg = await regrasItemCardapio(prod, tipo, Number(prod.precoOferta) > 0 ? prod.precoOferta : prod.precoVarejo ?? prod.venda ?? 0); } catch (err) { erro(err.message); return; }
   if (!rg) return;
   const c = garantirContaSalao(tipo, numero, q('nome').value.trim()); lancarItemSalao(c, prod, qt, q('obs').value.trim(), q('aten').value.trim(), rg);
   prod = null; q('qtd').readOnly = false; q('prod').value = ''; q('qtd').value = '1'; q('obs').value = ''; q('prod').focus(); desenhar();
  };
  d.querySelector('#slAdd').onclick = lancar;
  q('prod').oninput = () => { prod = null; q('qtd').readOnly = false; const t = q('prod').value.trim(); mostrar(t.length > 1 ? achar(t) : []); };
  d.addEventListener('keydown', e => { e.stopPropagation(); if (e.key === 'Enter' && ['prod', 'qtd', 'obs'].includes(document.activeElement?.name)) { e.preventDefault(); lancar(); } if (e.key === 'F7') { e.preventDefault(); salvarNome(); fechar(); } if (e.key === 'Escape') { e.preventDefault(); fechar(); } });
  const salvarNome = () => { const c = contaSalao(tipo, numero); if (c && q('nome').value.trim() !== c.nome) tabContas().salvar({id:c.principal.id, nome:q('nome').value.trim()}); };
  d.querySelector('[data-x]').onclick = () => { salvarNome(); fechar(); };
  d.querySelector('#slPre').onclick = async () => { const c = contaSalao(tipo, numero); if (!c) { erro('Lance um item primeiro.'); return; } if (c.preFechada && !await liberar('mesa', 'Reabrir mesa', `${nomeTipoSalao(tipo)} ${numero} (tirar pré-fechamento)`)) return; if (!c.preFechada && !await liberar('mesa', 'Pré-fechamento')) return; for (const id of c.ids) tabContas().salvar({id, preFechada:!c.preFechada}); desenhar(); };
  d.querySelector('#slTx').onclick = async () => { const c = contaSalao(tipo, numero); if (!c) return; if (await alternarTaxaServicoSalao(c)) desenhar(); };
  d.querySelector('#slCv').onclick = async () => { const c = contaSalao(tipo, numero); if (!c) return; if (await couvertSalao(c)) desenhar(); };
  d.querySelector('#slJun').onclick = async () => { salvarNome(); const c = contaSalao(tipo, numero); if (!c) { erro('Conta vazia.'); return; } if (await juntarContaSalao(c)) { fechar(); } };
  d.querySelector('#slImp').onclick = () => { const c = contaSalao(tipo, numero); if (c) imprimirContaSalao(c); else erro('Conta vazia.'); };
  d.querySelector('#slPag').onclick = async () => { salvarNome(); const c = contaSalao(tipo, numero); if (!c || !c.total) { erro('Conta sem itens.'); return; } fechar(); await fecharContaNoCaixa(c); };
  desenhar(); d.showModal(); q('prod').focus();
 });
}
// Tirar (com permissão e motivo, auditado) ou voltar a cobrar a taxa de serviço da conta.
async function alternarTaxaServicoSalao(c) {
 const nome = `${nomeTipoSalao(c.principal.tipo)} ${c.numero}`;
 if (c.servicoPct) {
  const v = await janelaPdv({titulo:'Tirar a taxa de serviço', ok:'Tirar a taxa', aviso:`${nome}: taxa de ${brl(c.servico)} sobre o consumo de ${brl(c.consumo)}.`, corpo:'<label>Motivo<input name="m" maxlength="80" autofocus autocomplete="off" placeholder="Ex.: cliente não quis pagar, cortesia"></label>', validar:x => x.m.trim() ? '' : 'Informe o motivo.'});
  if (!v) return false; const aut = await liberar('mesa', 'Remover taxa de serviço', `${nome} · ${brl(c.servico)}`); if (!aut) return false;
  for (const id of c.ids) tabContas().salvar({id, semTaxaServico:true, taxaRemovida:{por:nomeUsuario(), autorizadoPor:aut, motivo:v.m.trim(), valor:c.servico, em:new Date().toISOString()}});
  if (typeof auditar === 'function') auditar('mesa', 'Taxa de serviço retirada', `${nome}: ${brl(c.servico)} · ${v.m.trim()}`, {autorizadoPor:aut});
  msgPdv(`Taxa de serviço retirada da ${nome}.`); return true;
 }
 for (const id of c.ids) tabContas().salvar({id, semTaxaServico:false});
 msgPdv(`${nome} volta a cobrar a taxa de serviço.`); return true;
}
const contaSemCouvert = c => (c.ids ?? []).some(id => tabContas().porId(id)?.semCouvert);
// Quantas pessoas pagam o couvert (masculino/feminino). Zerar ou tirar o couvert de quem já estava cobrando pede a permissão "Remover couvert".
async function couvertSalao(c) {
 const cf = cfgCouvert(), nome = `${nomeTipoSalao(c.principal.tipo)} ${c.numero}`;
 if (contaSemCouvert(c)) { for (const id of c.ids) tabContas().salvar({id, semCouvert:false}); msgPdv(`${nome} volta a cobrar o couvert.`); return true; }
 const igual = cf.masc === cf.fem, at = c.couvert ?? {h:0, m:0};
 const v = await janelaPdv({titulo:`Couvert artístico · ${nome}`, ok:'Salvar', aviso:igual ? `${brl(cf.masc)} por pessoa.` : `Masculino ${brl(cf.masc)} · feminino ${brl(cf.fem)} por pessoa.`,
  corpo:`<div class="grade2">${igual ? `<label>Pessoas<input name="h" inputmode="numeric" value="${at.h + at.m}" autofocus autocomplete="off"></label>` : `<label>Masculino<input name="h" inputmode="numeric" value="${at.h}" autofocus autocomplete="off"></label><label>Feminino<input name="m" inputmode="numeric" value="${at.m}" autocomplete="off"></label>`}
   <label style="grid-column:1/-1">Motivo (se for tirar ou diminuir)<input name="mo" maxlength="80" autocomplete="off"></label></div>`,
  validar:x => [x.h, x.m ?? '0'].some(n => !/^\d{1,3}$/.test(String(n).trim() || '0')) ? 'Informe a quantidade de pessoas.' : ''});
 if (!v) return false;
 const h = parseInt(v.h || '0', 10), m = igual ? 0 : parseInt(v.m || '0', 10), novo = h * cf.masc + m * cf.fem;
 if (novo < (c.couvert?.valor ?? 0)) { if (!String(v.mo || '').trim()) { msgPdv('Informe o motivo para tirar ou diminuir o couvert.', true); return false; }
  const aut = await liberar('mesa', 'Remover couvert', `${nome} · ${brl(c.couvert.valor)} → ${brl(novo)}`); if (!aut) return false;
  auditar('mesa', 'Couvert retirado ou diminuído', `${nome}: ${brl(c.couvert.valor)} → ${brl(novo)} · ${v.mo.trim()}`, {autorizadoPor:aut}); }
 tabContas().salvar({id:c.principal.id, pessoas:{h, m}}); msgPdv(`Couvert da ${nome}: ${brl(novo)}.`); return true;
}
// Garçom da conta: quem mais lançou (pelo valor); sem lançamento identificado, quem abriu a conta.
function garcomDaConta(c) { const m = new Map(); for (const i of itensDaContaSalao(c.ids)) { const a = String(i.atendente || '').split(' · ')[0].trim(); if (a) m.set(a, (m.get(a) || 0) + Math.round(i.qtd * i.preco)); }
 return [...m].sort((a, b) => b[1] - a[1])[0]?.[0] || c.principal.atendente || ''; }
async function fecharContaNoCaixa(c) {
 if (!pdv.caixa) { await abrirCaixaPdv(); if (!pdv.caixa) return; }
 if (ativosPdv().length && !(await confirmarPdv('Fechar conta', 'A venda atual do caixa será salva antes. Continuar?'))) return;
 if (ativosPdv().length) tabela('vendasSalvas').salvar({data:new Date().toISOString(), operador:nomeUsuario(), total:totalPdv(), caixa:caixaNumero(), venda:pdv.venda});
 const itens = itensDaContaSalao(c.ids).map(i => ({uid:novoId(), produtoId:i.produtoId, codigo:i.codigo, descricao:i.descricao, categoriaId:i.categoriaId, un:'', qtd:i.qtd, preco:i.preco, desconto:0, custo:porIdProduto(i.produtoId)?.custo ?? 0, obs:i.obs ?? '', novo:true}));
 pdv.venda = {...novaVendaPdv(), itens, servico:c.servicoPct ? {pct:c.servicoPct} : null, couvert:c.couvert?.valor ? {...c.couvert} : null, mesa:`${nomeTipoSalao(c.principal.tipo)} ${c.numero}`, tipoConta:c.principal.tipo, garcom:garcomDaConta(c), contaId:c.principal.id, origemConta:`${c.principal.tipo} ${c.numero}`, parciais:c.parciais.map(x => ({...x})), obs:`${nomeTipoSalao(c.principal.tipo)} ${c.numero}`};
 pdv.sel = itens.length - 1; await modoPdv('pdv'); desenharPdv(); msgPdv(`${nomeTipoSalao(c.principal.tipo)} ${c.numero} carregada. F6 para pagar.`);
}
async function transferirItemSalao(tipo, numero, item) {
 if (!item) return false; const cfg = cfgSalao(tipo);
 const v = await janelaPdv({titulo:`Transferir ${item.descricao}`, ok:'Transferir', aviso:'O item sai desta conta e entra na conta de destino.', corpo:`<div class="grade2"><label>Destino<select name="t"><option value="mesa" ${tipo === 'mesa' ? 'selected' : ''}>Mesa</option><option value="comanda" ${tipo === 'comanda' ? 'selected' : ''}>Comanda</option></select></label><label>Número<input name="n" autofocus autocomplete="off"></label><label>Quantidade a transferir<input name="q" value="${fmtQtd(item.qtd)}" ${!unidadeFracionavel(porIdProduto(item.produtoId)?.unidadeId) ? 'readonly' : ''}></label><label>Justificativa${cfg.justificar ? ' (obrigatória)' : ''}<input name="j" maxlength="80"></label></div>`,
  validar(x) { if (!x.n.trim()) return 'Informe o número de destino.'; if (x.t === tipo && x.n.trim() === String(numero)) return 'O destino é a própria conta.'; const q = lerNumSalao(x.q); if (!(q > 0) || q > item.qtd) return 'Quantidade inválida.'; if (cfg.justificar && !x.j.trim()) return 'Informe a justificativa da transferência.'; return ''; }});
 if (!v) return false; const autT = await liberar('mesa', 'Transferir mesa', `${item.descricao} · ${tipo} ${numero} → ${v.t} ${v.n.trim()}`); if (!autT) return false;
 const q = lerNumSalao(v.q), dest = garantirContaSalao(v.t, v.n.trim());
 if (dest.preFechada) { msgPdv('A conta de destino está pré-fechada.', true); return false; }
 if (q >= item.qtd) tabContaItens().salvar({id:item.id, cancelado:true, transferidoPara:`${v.t} ${v.n.trim()}`}); else tabContaItens().salvar({id:item.id, qtd:Math.round((item.qtd - q) * 1000) / 1000});
 const agoraT = new Date().toISOString(), hist = [...(item.historico ?? []), {tipo:'transferencia', de:`${tipo} ${numero}`, para:`${v.t} ${v.n.trim()}`, motivo:v.j.trim(), por:nomeUsuario(), autorizou:autT, em:agoraT}];
 if (q >= item.qtd) tabContaItens().salvar({id:item.id, motivoTransf:v.j.trim(), historico:hist});
 tabContaItens().salvar({id:`${dest.principal.id}-${novoId().slice(0, 8)}`, contaId:dest.principal.id, produtoId:item.produtoId, codigo:item.codigo, descricao:item.descricao, categoriaId:item.categoriaId ?? '', qtd:q, preco:item.preco, obs:item.obs ?? '', atendente:item.atendente, em:agoraT, cancelado:false, origem:'transferencia', historico:hist});
 const reg = tabela('contaTransf').salvar({de:`${tipo} ${numero}`, para:`${v.t} ${v.n.trim()}`, produto:item.descricao, qtd:q, justificativa:v.j.trim(), operador:nomeUsuario(), autorizadoPor:autT, em:new Date().toISOString()});
 if (cfg.imprimirTransf) comprovanteSalao('TRANSFERÊNCIA DE ITEM', [`<b>${esc(reg.de)} → ${esc(reg.para)}</b>`, `${fmtQtd(q)} x ${esc(item.descricao)} · ${brl(Math.round(q * item.preco))}`, `Motivo: ${esc(reg.justificativa || '—')}`, `Operador: ${esc(reg.operador)}`, `Autorizado por: ${esc(autT)}`], reg.operador);
 msgPdv('Item transferido.'); return true;
}
async function juntarContaSalao(c) {
 const t = c.principal.tipo, v = await janelaPdv({titulo:`Juntar ${nomeTipoSalao(t)} ${c.numero}`, ok:'Juntar', aviso:'Todos os itens (e pagamentos parciais) vão para a conta de destino e esta é encerrada.', corpo:`<label>Número de destino<input name="n" autofocus autocomplete="off"></label><label>Motivo${cfgSalao(t).justificarJuntar ? '' : ' (opcional)'}<input name="j" maxlength="120" autocomplete="off" placeholder="Ex.: grupo juntou as mesas"></label>`, validar:x => !x.n.trim() ? 'Informe o destino.' : x.n.trim() === c.numero ? 'O destino é a própria conta.' : cfgSalao(t).justificarJuntar && !String(x.j || '').trim() ? 'Informe o motivo da junção.' : ''});
 if (!v) return false; const autJ = await liberar('mesa', 'Juntar mesas', `${nomeTipoSalao(t)} ${c.numero} → ${v.n.trim()}`); if (!autJ) return false;
 const dest = garantirContaSalao(t, v.n.trim()); if (dest.preFechada) { msgPdv('A conta de destino está pré-fechada.', true); return false; }
 const agoraJ = new Date().toISOString(), motJ = String(v.j || '').trim(), itsJ = itensDaContaSalao(c.ids);
 for (const i of itsJ) tabContaItens().salvar({id:i.id, contaId:dest.principal.id, historico:[...(i.historico ?? []), {tipo:'juntar', de:`${t} ${c.numero}`, para:`${t} ${dest.numero}`, motivo:motJ, por:nomeUsuario(), autorizou:autJ, em:agoraJ}]});
 const parc = c.parciais; if (parc.length) tabContas().salvar({id:dest.principal.id, parciais:[...(dest.principal.parciais ?? []), ...parc]});
 for (const id of c.ids) tabContas().salvar({id, status:'cancelada', parciais:[], juntadaEm:new Date().toISOString(), juntadaCom:dest.numero});
 tabela('contaTransf').salvar({de:`${t} ${c.numero}`, para:`${t} ${dest.numero}`, produto:'(conta inteira)', qtd:0, justificativa:motJ || 'Contas juntadas', itens:itsJ.length, operador:nomeUsuario(), autorizadoPor:autJ, em:agoraJ});
 if (cfgSalao(t).imprimirJuntar) comprovanteSalao('JUNÇÃO DE CONTAS', [`<b>${esc(nomeTipoSalao(t))} ${esc(c.numero)} → ${esc(dest.numero)}</b>`, `${itsJ.length} item(ns) · ${brl(somar(itsJ, i => Math.round(i.qtd * i.preco)))}`, `Motivo: ${esc(motJ || '—')}`, `Operador: ${esc(nomeUsuario())}`, `Autorizado por: ${esc(autJ)}`]);
 msgPdv(`${nomeTipoSalao(t)} ${c.numero} juntada com ${dest.numero}.`); desenharSalao(); return true;
}
async function configSalao() {
 const c = armazem.ler(CFG_SALAO, {}), m = cfgSalao('mesa'), k = cfgSalao('comanda'), chk = (n, r, v) => `<label class="chave"><input type="checkbox" name="${n}" ${v ? 'checked' : ''}><span class="trilho"></span>${r}</label>`;
 const v = await janelaPdv({titulo:'Configurar mesa e comanda', ok:'Salvar', aviso:'Vale para este caixa.', corpo:`${[['m', 'Mesa', m], ['k', 'Comanda', k]].map(([p, n, x]) => `<h4>${n}</h4>${chk(p + 'j', 'Exigir motivo na transferência de item', x.justificar)}${chk(p + 'i', 'Imprimir comprovante da transferência', x.imprimirTransf)}${chk(p + 'J', 'Exigir motivo ao juntar contas', x.justificarJuntar)}${chk(p + 'I', 'Imprimir comprovante da junção', x.imprimirJuntar)}${chk(p + 'C', 'Imprimir comprovante do cancelamento de item', x.imprimirCanc)}`).join('')}<h4>Quantidade</h4>${chk('tq', 'Travar quantidade manual (só produto fracionado aceita digitar)', c.travaQtd !== false)}`});
 if (!v) return; const sv = p => ({justificar:p + 'j' in v, imprimirTransf:p + 'i' in v, justificarJuntar:p + 'J' in v, imprimirJuntar:p + 'I' in v, imprimirCanc:p + 'C' in v});
 armazem.gravar(CFG_SALAO, {...c, mesa:sv('m'), comanda:sv('k'), travaQtd:'tq' in v}); msgPdv('Configuração salva.');
}
// Recebimento parcial genérico (mesa, comanda, delivery e PDV). Devolve o lançamento ou null.
async function janelaParcial(titulo, tot, pago) {
 const formas = formasAtivas(); if (!formas.length) { msgPdv('Cadastre as formas de pagamento.', true); return null; }
 const v = await janelaPdv({titulo, ok:'Receber', aviso:`Total ${brl(tot)} · já pago ${brl(pago)} · falta ${brl(Math.max(0, tot - pago))}`, corpo:`<div class="grade2"><label>Valor (R$)<input name="v" inputmode="decimal" autofocus autocomplete="off"></label><label>Forma<select name="f">${formas.map((f, n) => `<option value="${n}">${esc(f.descricao)}</option>`).join('')}</select></label></div>`,
  validar(val) { const x = centavos(val.v); if (!(x > 0)) return 'Informe o valor.'; if (x > tot - pago) return 'Valor maior que o restante.'; return ''; }});
 if (!v) return null; const x = centavos(v.v), f = formas[Number(v.f)], prazo = /cr[eé]dito/i.test(f.tipo) ? 30 : /d[eé]bito/i.test(f.tipo) ? 1 : 0;
 return {forma:f.descricao, tipo:f.tipo, valor:x, previsto:somaDias(hoje(), prazo), recebido:prazo === 0 ? x : 0, em:new Date().toISOString()};
}
async function pagamentoParcialSalao(c) {
 const x = await janelaParcial(`Pagamento parcial · ${nomeTipoSalao(c.principal.tipo)} ${c.numero}`, c.total, c.parciais.reduce((t, y) => t + y.valor, 0)); if (!x) return;
 const p = c.principal; tabContas().salvar({id:p.id, parciais:[...(p.parciais ?? []), x]}); desenharSalao(); msgPdv(`Recebido ${brl(x.valor)} em ${x.forma}.`);
}
async function imprimirContaSalao(c) {
 if (impressoraCfg().confConta && !(await confirmarPdv('Imprimir conta', 'Imprimir a conta?', 'Imprimir'))) return;
 const its = itensDaContaSalao(c.ids), l = cfgLer('loja'), cfg = impressoraCfg(), mm = parseInt(cfg.bobina) || 80;
 const corpo = `<div class="c"><b>${esc(l.fantasia || l.razao || config.empresa)}</b><br>${nomeTipoSalao(c.principal.tipo).toUpperCase()} ${esc(c.numero)}${c.nome ? ' · ' + esc(c.nome) : ''}<br>${dataHoraBr(new Date().toISOString())}<hr></div><table>${its.map(i => `<tr><td colspan="3">${esc(i.descricao)}</td></tr><tr><td>${fmtQtd(i.qtd)} x ${brl(i.preco)}</td><td></td><td class="d">${brl(Math.round(i.qtd * i.preco))}</td></tr>`).join('')}</table><hr>${c.servico ? `<table><tr><td>Consumo</td><td class="d">${brl(c.consumo)}</td></tr><tr><td>Serviço (${fmtNum(c.servicoPct, c.servicoPct % 1 ? 1 : 0)}%, opcional)</td><td class="d">${brl(c.servico)}</td></tr></table>` : ''}${c.couvert?.valor ? `<table><tr><td>Couvert artístico (${c.couvert.h + c.couvert.m} pessoa${c.couvert.h + c.couvert.m === 1 ? '' : 's'})</td><td class="d">${brl(c.couvert.valor)}</td></tr></table>` : ''}<b>TOTAL ${brl(c.total)}</b>${c.parciais.length ? '<br>Pago: ' + brl(c.parciais.reduce((s, x) => s + x.valor, 0)) : ''}<br><small>Conferência, não é documento fiscal.</small>`;
 return imprimirHtml(corpo, 'Conta ' + c.numero, `body{font:11px Arial;width:${mm - 8}mm;margin:0}table{width:100%;border-collapse:collapse}.c{text-align:center}.d{text-align:right}`, `@page{margin:3mm;size:${mm}mm auto}`);
}
// ----- KStore Mobile: QR code e endereço -----
async function mobileSalao() {
 let ends = [], porta = 3636, aviso = '';
 try { const s = await svcChamar('/status'); ends = s.enderecos ?? []; porta = s.porta ?? 3636; } catch (e) { aviso = 'Serviço 2K não conectado: ' + e.message; }
 const urls = ends.map(ip => `http://${ip}:${porta}/m`);
 await janelaPdv({titulo:'KStore Mobile', ok:'Fechar', semOk:true, aviso:aviso || 'O garçom escaneia o QR com o celular no Wi-Fi da loja, entra com o código e a senha do funcionário e toca em “Instalar no celular” para não precisar escanear de novo. O que ele pode fazer (cancelar item, transferir, pedir a conta) segue as Permissões da mesa do cargo dele.',
  corpo:urls.length ? urls.map(u => `<div style="text-align:center;margin:10px 0"><img alt="QR code" width="190" height="190" src="${QR.png(u, 380)}"><br><b>${esc(u)}</b><br><button type="button" data-cp="${esc(u)}">Copiar</button> <button type="button" data-im="${esc(u)}">Imprimir</button></div>`).join('') : '<p class="mudo">Sem endereço de rede disponível.</p>',
  aoAbrir(d) { for (const b of d.querySelectorAll('[data-cp]')) b.onclick = () => { copiarTexto(b.dataset.cp); aviso_?.('Copiado'); }; for (const b of d.querySelectorAll('[data-im]')) b.onclick = () => imprimirHtml(`<div style="text-align:center"><h2>KStore Mobile</h2><img width="240" height="240" src="${QR.png(b.dataset.im, 480)}"><p>${esc(b.dataset.im)}</p></div>`, 'KStore Mobile', 'body{font-family:Arial}', '@page{margin:8mm}'); }});
}
const aviso_ = typeof aviso === 'function' ? aviso : null;
FUNCOES_PDV.push([204, 'MESAS', () => modoPdv('mesa')], [205, 'COMANDAS', () => modoPdv('comanda')], [95, 'DELIVERY', () => modoPdv('delivery')]);

// Pagamento parcial na venda aberta do PDV (F6 paga só o que falta).
async function parcialPdv() {
 if (!ativosPdv().length) { msgPdv('Não há item na venda.', true); return; }
 pdv.venda.parciais ??= []; const x = await janelaParcial('Pagamento parcial', totalPdv(), pdv.venda.parciais.reduce((t, y) => t + y.valor, 0)); if (!x) return;
 pdv.venda.parciais.push(x); msgPdv(`Recebido ${brl(x.valor)} em ${x.forma}. Faltam ${brl(Math.max(0, totalPdv() - pdv.venda.parciais.reduce((t, y) => t + y.valor, 0)))}.`);
}
FUNCOES_PDV.push([97, 'PAGAMENTO PARCIAL', () => parcialPdv()]);

// Taxa de serviço na venda do caixa (conta de mesa/comanda já carregada ou venda de balcão servida no salão).
async function taxaServicoPdv_() {
 if (!ativosPdv().length) { msgPdv('Não há item na venda.', true); return; }
 const cfg = cfgTaxaServico();
 if (pdv.venda.servico?.pct) {
  const v = await janelaPdv({titulo:'Tirar a taxa de serviço', ok:'Tirar a taxa', aviso:`Taxa de ${brl(taxaServicoPdv())} nesta venda.`, corpo:'<label>Motivo<input name="m" maxlength="80" autofocus autocomplete="off"></label>', validar:x => x.m.trim() ? '' : 'Informe o motivo.'});
  if (!v) return; const aut = await liberar('mesa', 'Remover taxa de serviço', `${pdv.venda.origemConta || 'Venda do caixa'} · ${brl(taxaServicoPdv())}`); if (!aut) return;
  auditar('mesa', 'Taxa de serviço retirada', `${pdv.venda.origemConta || 'Venda do caixa'}: ${brl(taxaServicoPdv())} · ${v.m.trim()}`, {autorizadoPor:aut});
  pdv.venda.servico = null; desenharPdv(); msgPdv('Taxa de serviço retirada.'); return;
 }
 if (!cfg.ativo || !cfg.pct) { msgPdv('A taxa de serviço está desligada em Configurações › Mesa.', true); return; }
 pdv.venda.servico = {pct:cfg.pct}; desenharPdv(); msgPdv(`Taxa de serviço de ${fmtNum(cfg.pct, cfg.pct % 1 ? 1 : 0)}% incluída: ${brl(taxaServicoPdv())}.`);
}
FUNCOES_PDV.push([207, 'TAXA DE SERVIÇO', () => taxaServicoPdv_()]);
async function couvertPdv_() {
 if (!pdv.venda.couvert?.valor) { msgPdv('Esta venda não tem couvert. O couvert é informado na conta da mesa ou comanda.', true); return; }
 const v = await janelaPdv({titulo:'Tirar o couvert artístico', ok:'Tirar', aviso:`Couvert de ${brl(pdv.venda.couvert.valor)} nesta venda.`, corpo:'<label>Motivo<input name="m" maxlength="80" autofocus autocomplete="off"></label>', validar:x => x.m.trim() ? '' : 'Informe o motivo.'});
 if (!v) return; const aut = await liberar('mesa', 'Remover couvert', `${pdv.venda.mesa || 'Venda do caixa'} · ${brl(pdv.venda.couvert.valor)}`); if (!aut) return;
 auditar('mesa', 'Couvert retirado ou diminuído', `${pdv.venda.mesa || 'Venda do caixa'}: ${brl(pdv.venda.couvert.valor)} → R$ 0,00 · ${v.m.trim()}`, {autorizadoPor:aut});
 pdv.venda.couvert = null; desenharPdv(); msgPdv('Couvert retirado.');
}
FUNCOES_PDV.push([208, 'TIRAR COUVERT', () => couvertPdv_()]);

// ---------- retaguarda: transferências, junções e cancelamentos de mesa/comanda (com os motivos) ----------
function telaTransfMesa() {
 const de = el('tmDe')?.value || CALC.diaLocal(new Date(Date.now() - 7 * 864e5).toISOString()), ate = el('tmAte')?.value || hoje(), dentro = iso => iso && CALC.diaLocal(iso) >= de && CALC.diaLocal(iso) <= ate;
 const contas = tabContas(), local = i => { const c = contas.porId(i.contaId); return c ? `${nomeTipoSalao(c.tipo)} ${c.numero}` : ''; };
 const tr = tabela('contaTransf').todos().filter(r => dentro(r.em)).map(r => ({em:r.em, tipo:r.produto === '(conta inteira)' ? 'Junção' : 'Transferência', de:r.de, para:r.para, item:r.produto === '(conta inteira)' ? `${r.itens ?? ''} item(ns)` : `${fmtQtd(r.qtd)} x ${r.produto}`, motivo:r.justificativa || '', por:r.operador || '', aut:r.autorizadoPor || '', hist:''}));
 const cc = tabContaItens().todos().filter(i => i.cancelado && !i.transferidoPara && dentro(i.canceladoEm)).map(i => ({em:i.canceladoEm, tipo:'Cancelamento', de:local(i), para:'', item:`${fmtQtd(i.qtd)} x ${i.descricao} · ${brl(Math.round(i.qtd * i.preco))}`, motivo:i.motivoCancelamento || '', por:i.canceladoPor || '', aut:i.autorizadoPor || '', hist:(i.historico ?? []).map(textoHistItem).join(' | ')}));
 const l = [...tr, ...cc].sort((a, b) => b.em.localeCompare(a.em));
 const rel = () => ({titulo:'Transferências, junções e cancelamentos (mesa e comanda)', arquivo:'transferencias-mesa', subtitulo:`${dataBr(de)} a ${dataBr(ate)}`, colunas:[{t:'Data'}, {t:'Tipo'}, {t:'De'}, {t:'Para'}, {t:'Item'}, {t:'Motivo'}, {t:'Operador'}, {t:'Autorizou'}, {t:'Histórico do item'}],
  linhas:l.map(x => [dataHoraBr(x.em), x.tipo, x.de, x.para, x.item, x.motivo, x.por, x.aut, x.hist]), resumo:[['Transferências', tr.filter(x => x.tipo === 'Transferência').length], ['Junções', tr.filter(x => x.tipo === 'Junção').length], ['Cancelamentos', cc.length]]});
 tela.innerHTML = cabecalho(ic.vendas, [['Vendas', '#vendas'], ['Transferências e cancelamentos de mesa']]) + `
 <p class="muted">Tudo o que foi transferido, juntado ou cancelado nas mesas e comandas, com o motivo, quem fez e quem autorizou. O histórico de transferências do item aparece no cancelamento.</p>
 <div class="bloco"><div class="campos"><label>De<input type="date" id="tmDe" value="${de}"></label><label>Até<input type="date" id="tmAte" value="${ate}"></label></div><div class="acoes"><button class="botao" id="tmPdf" type="button">PDF</button> <button class="botao" id="tmXlsx" type="button">Planilha</button></div></div>
 <div class="bloco"><h3>Movimentos (${l.length})</h3>${l.length ? `<div class="tabela-area"><table><thead><tr><th>Data</th><th>Tipo</th><th>De</th><th>Para</th><th>Item</th><th>Motivo</th><th>Operador</th><th>Autorizou</th></tr></thead><tbody>${l.map(x => `<tr><td>${dataHoraBr(x.em)}</td><td>${x.tipo}</td><td>${esc(x.de)}</td><td>${esc(x.para)}</td><td>${esc(x.item)}${x.hist ? `<br><small class="muted">${esc(x.hist)}</small>` : ''}</td><td>${esc(x.motivo)}</td><td>${esc(x.por)}</td><td>${esc(x.aut)}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted">Nada no período.</p>'}</div>`;
 el('tmDe').onchange = el('tmAte').onchange = () => telaTransfMesa();
 el('tmPdf').onclick = () => window.open(URL.createObjectURL(relatorioPdf(rel()))); el('tmXlsx').onclick = () => baixarBlob(relatorioXlsx(rel()), 'transferencias-mesa.xlsx');
}
rota('vendas/transferencias-mesa', {nome:'Transferências e cancelamentos de mesa', icone:'vendas', tipo:'custom', pai:'vendas', tela:telaTransfMesa});
if (rotas.vendas && !rotas.vendas.itens.includes('vendas/transferencias-mesa')) rotas.vendas.itens.push('vendas/transferencias-mesa');
