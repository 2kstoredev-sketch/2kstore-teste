'use strict';
// Delivery: painel (kanban) que junta os pedidos feitos aqui na loja e os dos marketplaces (via 2K Service).
const tabDelivery = () => tabela('deliveryPedidos');
const deliveryEstado = {tmr:null, svc:[], sel:null, cliente:null, agendados:false, dia:hoje(), busca:'', erroSvc:''};
const COR_DELIVERY = m => m > 45 ? '#d64545' : m > 30 ? '#e0b422' : m > 15 ? '#4caf6a' : '#9aa0a6';
const minutosDelivery = iso => Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 60000));
const proximoNumeroDelivery = () => 'D' + (tabDelivery().todos().reduce((m, p) => Math.max(m, parseInt(String(p.numero).replace(/\D/g, '')) || 0), 0) + 1);
const pagoDelivery = p => (p.parciais ?? []).reduce((t, x) => t + x.valor, 0);
const totalDelivery = p => (p.itens ?? []).reduce((s, i) => s + Math.round(i.qtd * i.preco), 0) + (p.retirada ? 0 : (p.taxa || 0));
// Cartão normalizado: pedido próprio ou de marketplace.
function cartaoDelivery(p, origem) {
 if (origem === 'proprio') return {origem, id:p.id, numero:p.numero, cliente:p.clienteNome, tel:p.tel, total:totalDelivery(p), criadoEm:p.pedidoEm ?? p.criadoEm, agendadoPara:p.agendadoPara, retirada:!!p.retirada, coluna:p.status === 'transito' ? 'transito' : p.retirada ? 'retirada' : 'processo', canal:'', itens:p.itens.map(i => ({nome:i.descricao, qtd:i.qtd, total:Math.round(i.qtd * i.preco), obs:i.obs})), pagamentos:(p.pagamentos ?? []).map(g => ({forma:g.forma, valor:g.valor, troco:g.troco})), bruto:p};
 const ret = p.tipo !== 'entrega';
 return {origem, id:p.id, numero:p.numero, cliente:p.cliente?.nome ?? '', tel:p.cliente?.fone ?? '', total:p.total, criadoEm:p.criadoEm ?? p.recebidoEm ?? new Date().toISOString(), agendadoPara:p.agendadoPara ?? '', retirada:ret, coluna:p.status === 'despachado' ? 'transito' : ret ? 'retirada' : 'processo', canal:p.canal, status:p.status, alerta:p.alerta, itens:(p.itens ?? []).map(i => ({nome:i.nome, qtd:i.qtd, total:i.total, obs:i.obs})), pagamentos:(p.pagamentos ?? []).map(g => ({forma:g.forma + (g.online ? ' (pago online)' : ''), valor:g.valor, troco:g.troco})), bruto:p};
}
function cartoesDelivery() {
 const e = deliveryEstado, dia = e.dia, l = [];
 for (const p of tabDelivery().todos().filter(x => x.status === 'processo' || x.status === 'transito')) l.push(cartaoDelivery(p, 'proprio'));
 for (const p of e.svc.filter(x => !['concluido', 'cancelado'].includes(x.status))) l.push(cartaoDelivery(p, 'mercado'));
 const ag = c => (c.agendadoPara || '').slice(0, 10);
 return l.filter(c => e.agendados ? ag(c) === dia : !ag(c) || ag(c) <= hoje()).sort((a, b) => a.criadoEm.localeCompare(b.criadoEm));
}
// ----- tela -----
document.head.insertAdjacentHTML('beforeend', `<style>
#delivery{position:absolute;inset:0 0 var(--pdv-barra,46px) 0;background:var(--pdv-fundo);color:var(--pdv-tx);display:none;grid-template-columns:300px 1fr 150px;z-index:5}#delivery.aberto{display:grid}
#delivery button{border:1px solid var(--pdv-linha);background:var(--pdv-cartao);color:var(--pdv-tx);border-radius:8px;padding:9px 12px;font:600 13px inherit;cursor:pointer}#delivery button.on{background:var(--pdv-destaque);color:#fff;border-color:var(--pdv-destaque)}
#delivery .dl-esq,#delivery .dl-dir{background:var(--pdv-painel);padding:12px;display:flex;flex-direction:column;gap:8px;overflow:auto}#delivery input{padding:9px;border-radius:8px;border:1px solid var(--pdv-linha);background:var(--pdv-cartao);color:var(--pdv-tx);font:inherit;width:100%}
#delivery .dl-cols{display:grid;grid-template-columns:repeat(3,1fr);gap:10px;padding:12px;overflow:hidden}#delivery .dl-col{display:flex;flex-direction:column;min-height:0}#delivery .dl-col h3{margin:0 0 8px;text-align:center;font-size:13px;letter-spacing:.06em}#delivery .dl-lista{overflow:auto;display:flex;flex-direction:column;gap:8px}
.dl-card{border-radius:10px;padding:9px 11px;color:#fff;cursor:pointer;border:3px solid transparent}.dl-card.sel{border-color:#fff;box-shadow:0 0 0 2px var(--pdv-destaque)}.dl-card b{display:block}.dl-card small{opacity:.9}.dl-card .bt{display:flex;gap:6px;margin-top:6px}.dl-card .bt button{padding:3px 9px!important;background:rgba(255,255,255,.25)!important;color:#fff!important;border-color:rgba(255,255,255,.4)!important}
.dl-cli{padding:8px;border:1px solid var(--pdv-linha);border-radius:8px;cursor:pointer;background:var(--pdv-cartao)}.dl-cli.sel{border-color:var(--pdv-destaque);outline:2px solid var(--pdv-destaque)}
/* visuais do delivery: cards (padrão), balões e lista */
#delivery[data-vis="baloes"] .dl-lista{flex-direction:row;flex-wrap:wrap;align-content:flex-start;gap:12px}
#delivery[data-vis="baloes"] .dl-card{flex:1 1 150px;max-width:230px;border-radius:26px 26px 26px 6px;text-align:center;padding:12px 14px;box-shadow:0 3px 10px #0004}#delivery[data-vis="baloes"] .dl-card .bt{justify-content:center}
#delivery[data-vis="lista"] .dl-cols{grid-template-columns:1fr;overflow:auto;align-content:start;gap:4px}#delivery[data-vis="lista"] .dl-col{min-height:0}
#delivery[data-vis="lista"] .dl-col h3{text-align:left;padding:6px 4px;border-bottom:1px solid var(--pdv-linha);margin:6px 0}#delivery[data-vis="lista"] .dl-lista{gap:3px;overflow:visible}
#delivery[data-vis="lista"] .dl-card{display:grid;grid-template-columns:1fr 1.6fr .8fr .9fr auto;gap:10px;align-items:center;padding:6px 12px;border-radius:6px;border-width:2px}#delivery[data-vis="lista"] .dl-card .bt{margin:0}#delivery[data-vis="lista"] .dl-card>div:nth-of-type(n+5):not(.bt){grid-column:1/-1}
</style>`);
el('pdv').insertAdjacentHTML('beforeend', '<div id="delivery"></div>');
function deliveryFechar() { clearInterval(deliveryEstado.tmr); el('delivery').classList.remove('aberto'); }
async function carregarSvcDelivery() { if (typeof svcLigado === 'function' && svcLigado()) { try { deliveryEstado.svc = (await svcChamar('/pedidos')).pedidos || []; deliveryEstado.erroSvc = ''; } catch (e) { deliveryEstado.erroSvc = e.message; } } }
async function deliveryAbrir() {
 const e = deliveryEstado; clearInterval(e.tmr); el('delivery').classList.add('aberto'); desenharDelivery(true);
 await carregarSvcDelivery(); desenharDelivery(false);
 e.tmr = setInterval(async () => { if (document.querySelector('.pdv-dlg[open]')) return; await carregarSvcDelivery(); desenharDelivery(false); }, 10000);
}
function desenharDelivery(completo) {
 const e = deliveryEstado, box = el('delivery'), cs = cartoesDelivery();
 const cartao = c => { const m = minutosDelivery(c.criadoEm), cor = c.retirada ? '#3b82c4' : COR_DELIVERY(m); return `<div class="dl-card ${e.sel === c.origem + c.id ? 'sel' : ''}" style="background:${cor}" data-k="${esc(c.origem + c.id)}"><b>Pedido ${esc(c.numero)}${c.canal ? ' · ' + esc(rotuloCanal?.(c.canal) ?? c.canal) : ''}</b><div><b>${esc(c.cliente)}</b>${c.tel ? ' · ' + esc(c.tel) : ''}</div><div>Total ${brl(c.total)}</div><div style="opacity:.9">${dataBr(c.criadoEm.slice(0, 10))} · ${hhmm(m)}</div>${c.alerta ? '<div>⚠ ' + esc(c.alerta) + '</div>' : ''}<div class="bt"><button data-a="ver" title="Ver itens e pagamento">👁</button><button data-a="ed" title="Editar">✎</button><button data-a="av" title="Avançar">➜</button></div></div>`; };
 const col = (t, k) => `<div class="dl-col"><h3>${t} (${cs.filter(c => c.coluna === k).length})</h3><div class="dl-lista">${cs.filter(c => c.coluna === k).map(cartao).join('')}</div></div>`;
 if (completo || !el('dlCols')) {
  box.innerHTML = `<div class="dl-esq"><button id="dlNovoCli">NOVO CLIENTE</button><input id="dlBusca" placeholder="Buscar cliente (nome, telefone)" value="${esc(e.busca)}"><div id="dlClis" style="display:flex;flex-direction:column;gap:6px;overflow:auto"></div><button id="dlNovoPed" class="on">INICIAR NOVO PEDIDO</button><button id="dlZonas">ZONAS DE ENTREGA</button><div id="dlEnd" class="mudo" style="min-height:48px"></div>
   <div style="display:flex;gap:6px;align-items:center"><button id="dlAg" class="${e.agendados ? 'on' : ''}">AGENDADOS</button><input id="dlDia" type="date" value="${esc(e.dia)}"></div><div class="mudo" style="font-size:11px;line-height:1.5"><span style="color:#d64545">■</span> acima de 45 min <span style="color:#e0b422">■</span> 30–45 <span style="color:#4caf6a">■</span> 15–30 <span style="color:#9aa0a6">■</span> até 15 <span style="color:#3b82c4">■</span> retirada</div></div>
   <div class="dl-cols" id="dlCols"></div><div class="dl-dir"><button id="dlRep">R REIMPRIMIR PRODUÇÃO</button><button id="dlProc">F9 REPROCESSAR AÇÕES</button><button id="dlPar">PAGAMENTO PARCIAL</button><button id="dlFim" class="on">F7 FINALIZAR</button><button id="dlCan">C CANCELAR</button><p id="dlErro" class="mudo" style="font-size:11px"></p></div>`;
  el('dlNovoCli').onclick = () => executarPdv(() => clienteDelivery());
  el('dlBusca').oninput = ev => { e.busca = ev.target.value; listarClientesDelivery(); };
  el('dlNovoPed').onclick = () => executarPdv(() => pedidoDelivery(null));
  el('dlAg').onclick = () => { e.agendados = !e.agendados; desenharDelivery(true); };
  el('dlDia').onchange = ev => { e.dia = ev.target.value || hoje(); desenharDelivery(true); };
  el('dlRep').onclick = () => executarPdv(() => acaoDelivery('imprimir')); el('dlProc').onclick = () => executarPdv(async () => { await carregarSvcDelivery(); if (typeof svcAcordar === 'function') svcAcordar(); desenharDelivery(true); msgPdv('Pedidos reprocessados.'); });
  el('dlPar').onclick = () => executarPdv(() => acaoDelivery('parcial')); el('dlZonas').onclick = () => executarPdv(zonasDelivery);
  el('dlFim').onclick = () => executarPdv(() => acaoDelivery('finalizar')); el('dlCan').onclick = () => executarPdv(() => acaoDelivery('cancelar'));
  el('dlCols').onclick = ev => { const c = ev.target.closest('[data-k]'); if (!c) return; e.sel = c.dataset.k; const a = ev.target.closest('[data-a]')?.dataset.a; for (const x of el('dlCols').querySelectorAll('.dl-card')) x.classList.toggle('sel', x === c); if (a) executarPdv(() => acaoDelivery(a)); };
  listarClientesDelivery();
 }
 el('dlCols').innerHTML = col('EM PROCESSO', 'processo') + col('EM TRÂNSITO', 'transito') + col('RETIRADA', 'retirada'); el('dlErro').textContent = e.erroSvc ? 'Marketplaces: ' + e.erroSvc : '';
}
const hhmm = m => `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
const cartaoSelDelivery = () => cartoesDelivery().find(c => c.origem + c.id === deliveryEstado.sel) ?? null;
function listarClientesDelivery() {
 const e = deliveryEstado, t = norm(e.busca), d = soDigitos(e.busca);
 const l = tabela('pessoas').todos().filter(p => (p.cliente === true || p.cliente === 'true') && (!t || norm(p.nome).includes(t) || (d && soDigitos((p.tel1 || '') + (p.telefone || '')).includes(d)))).slice(0, 40);
 el('dlClis').innerHTML = l.map(p => `<div class="dl-cli ${e.cliente === p.id ? 'sel' : ''}" data-id="${esc(p.id)}"><b>${esc(p.nome)}</b><br><small>${esc(p.tel1 || p.telefone || '')}</small></div>`).join('') || '<p class="mudo">Nenhum cliente.</p>';
 for (const c of el('dlClis').querySelectorAll('[data-id]')) c.onclick = () => { e.cliente = c.dataset.id; listarClientesDelivery(); const p = tabela('pessoas').porId(e.cliente); el('dlEnd').textContent = p ? [p.endereco, p.numero, p.bairro, p.cidade].filter(Boolean).join(', ') : ''; };
}
async function clienteDelivery() {
 const v = await janelaPdv({titulo:'Novo cliente', ok:'Salvar', corpo:`<div class="grade2"><label>Nome<input name="nome" autofocus autocomplete="off"></label><label>Telefone<input name="tel1" inputmode="tel"></label><label>CEP<input name="cep" inputmode="numeric"></label><label>Endereço<input name="endereco"></label><label>Número<input name="numero"></label><label>Bairro<input name="bairro"></label><label>Complemento<input name="complemento"></label><label>Cidade<input name="cidade" value="${esc(cfgLer('loja').cidade || '')}"></label></div>`, validar:x => x.nome.trim() ? '' : 'Informe o nome.'});
 if (!v) return; const p = tabela('pessoas').salvar({...v, nome:v.nome.trim(), cliente:true, ativo:true, tel1:soDigitos(v.tel1)}); deliveryEstado.cliente = p.id; desenharDelivery(true); msgPdv('Cliente cadastrado.');
}
// ----- ações dos cartões -----
async function acaoDelivery(a) {
 const c = cartaoSelDelivery(); if (!c) { msgPdv('Selecione um pedido.', true); return; }
 if (a === 'ver') { await janelaPdv({titulo:`Pedido ${c.numero}`, semOk:true, corpo:`<h4>ITENS</h4><table class="sl-tab">${c.itens.map(i => `<tr><td>${fmtQtd(i.qtd)}x ${esc(i.nome)}${i.obs ? `<br><small class="mudo">${esc(i.obs)}</small>` : ''}</td><td class="n">${brl(i.total)}</td></tr>`).join('')}</table><h4>FORMAS DE PAGAMENTO</h4>${c.pagamentos.map(g => `<div>${esc(g.forma)} — ${brl(g.valor)}${g.troco ? ` (troco para ${brl(g.troco)})` : ''}</div>`).join('') || '<div class="mudo">Não informado.</div>'}<p><b>Total ${brl(c.total)}</b></p>`}); return; }
 if (a === 'ed') { if (c.origem === 'proprio') await pedidoDelivery(c.bruto); else await acaoDelivery('ver'); return; }
 if (a === 'parcial') { if (c.origem !== 'proprio') { msgPdv('Pedido de marketplace: pagamento é tratado pela plataforma.', true); return; } const x = await janelaParcial(`Pagamento parcial · pedido ${c.numero}`, c.total, pagoDelivery(c.bruto)); if (!x) return; tabDelivery().salvar({id:c.id, parciais:[...(c.bruto.parciais ?? []), x]}); desenharDelivery(false); msgPdv(`Recebido ${brl(x.valor)} em ${x.forma}.`); return; }
 if (a === 'imprimir') { if (c.origem === 'mercado' && typeof svcImprimirComanda === 'function') svcImprimirComanda(c.bruto); else imprimirDelivery(c.bruto); return; }
 if (a === 'av') {
  if (c.origem === 'proprio') { if (c.coluna === 'processo') { const ent = tabela('funcionarios').todos().filter(f => f.ativo !== false); const v = await janelaPdv({titulo:'Despachar pedido', ok:'Despachar', corpo:`<label>Entregador<select name="e" autofocus><option value="">(nenhum)</option>${ent.map(f => `<option>${esc(f.nome)}</option>`).join('')}</select></label>`}); if (!v) return; tabDelivery().salvar({id:c.id, status:'transito', entregador:v.e, saiuEm:new Date().toISOString()}); } else await acaoDelivery('finalizar'); }
  else { const prox = (typeof svcProximaAcao !== 'undefined' ? svcProximaAcao[c.status] : null)?.find(x => x[2]) ?? null; if (!prox) { msgPdv('Sem próxima etapa para este pedido.', true); return; } await acaoMercado(c, prox[0]); }
  desenharDelivery(false); return;
 }
 if (a === 'cancelar') {
  const v = await janelaPdv({titulo:`Cancelar pedido ${c.numero}`, ok:'Cancelar pedido', corpo:'<label>Motivo<input name="m" autofocus value="Cancelado pelo estabelecimento"></label>'}); if (!v) return;
  if (c.origem === 'proprio') tabDelivery().salvar({id:c.id, status:'cancelado', motivo:v.m, canceladoEm:new Date().toISOString()}); else await acaoMercado(c, 'cancelar', v.m);
  deliveryEstado.sel = null; desenharDelivery(false); return;
 }
 if (a === 'finalizar') {
  if (c.origem === 'mercado') { const prox = c.status === 'despachado' ? 'concluir' : null; if (prox) await acaoMercado(c, prox); else msgPdv('Avance o pedido do marketplace até a entrega antes de finalizar.', true); desenharDelivery(false); return; }
  await finalizarDeliveryNoCaixa(c.bruto);
 }
}
async function acaoMercado(c, acao, motivo = '') {
 try { const r = await svcChamar(`/pedidos/${encodeURIComponent(c.id)}/acao`, {corpo:{acao, motivo}, tempoMs:20000}); if (!r.ok) msgPdv(r.erro || 'A plataforma recusou.', true); } catch (e) { msgPdv(e.message, true); }
 await carregarSvcDelivery();
}
async function finalizarDeliveryNoCaixa(p) {
 if (!pdv.caixa) { await abrirCaixaPdv(); if (!pdv.caixa) return; }
 if (ativosPdv().length && !(await confirmarPdv('Finalizar pedido', 'A venda atual do caixa será salva antes. Continuar?'))) return;
 if (ativosPdv().length) tabela('vendasSalvas').salvar({data:new Date().toISOString(), operador:nomeUsuario(), total:totalPdv(), caixa:caixaNumero(), venda:pdv.venda});
 const itens = p.itens.map(i => ({uid:novoId(), produtoId:i.produtoId, codigo:i.codigo, descricao:i.descricao, categoriaId:i.categoriaId, un:'', qtd:i.qtd, preco:i.preco, desconto:0, custo:porIdProduto(i.produtoId)?.custo ?? 0, obs:i.obs ?? '', novo:true}));
 const e = p.endereco ?? {};
 pdv.venda = {...novaVendaPdv(), itens, deliveryId:p.id, obs:p.obs ?? '', parciais:(p.parciais ?? []).map(x => ({...x})), cliente:{doc:p.clienteDoc ?? '', nome:p.clienteNome}, entrega:p.retirada ? null : {...e, nome:p.clienteNome, tel1:p.tel, taxa:p.taxa || 0, entregador:p.entregador ?? '', responsavelTipo:p.entregadorTipo ?? 'Entregador'}};
 pdv.sel = itens.length - 1; await modoPdv('pdv'); desenharPdv(); msgPdv(`Pedido ${p.numero} carregado. F6 para receber${p.pagamentos?.length ? ' (' + p.pagamentos.map(g => g.forma).join(', ') + ')' : ''}.`);
}
function deliveryConcluido(id, venda) { tabDelivery().salvar({id, status:'concluido', vendaId:venda.id, vendaNumero:venda.numero, concluidoEm:new Date().toISOString()}); }
async function imprimirDelivery(p) {
 if (impressoraCfg().confEntrega && !(await confirmarPdv('Imprimir pedido', 'Imprimir a via do pedido?', 'Imprimir'))) return;
 const l = cfgLer('loja'), cfg = impressoraCfg(), mm = parseInt(cfg.bobina) || 80, e = p.endereco ?? {};
 const corpo = `<div class="c"><b>${esc(l.fantasia || l.razao || config.empresa)}</b><br><b>PEDIDO ${esc(p.numero)} · ${p.retirada ? 'RETIRADA' : 'ENTREGA'}</b><br>${dataHoraBr(p.pedidoEm ?? p.criadoEm)}<hr></div><b>${esc(p.clienteNome)}</b> ${esc(p.tel ?? '')}<br>${p.retirada ? '' : esc([e.endereco, e.numero, e.bairro, e.cidade].filter(Boolean).join(', ')) + (e.complemento ? '<br>' + esc(e.complemento) : '') + (e.referencia ? '<br>Ref.: ' + esc(e.referencia) : '')}<hr><table>${p.itens.map(i => `<tr><td>${fmtQtd(i.qtd)}x ${esc(i.descricao)}${i.obs ? `<br><small>» ${esc(i.obs)}</small>` : ''}</td><td class="d">${brl(Math.round(i.qtd * i.preco))}</td></tr>`).join('')}</table><hr>${p.taxa && !p.retirada ? 'Taxa de entrega: ' + brl(p.taxa) + '<br>' : ''}${p.entregador && !p.retirada ? esc(p.entregadorTipo ?? 'Entregador') + ': ' + esc(p.entregador) + '<br>' : ''}${p.zona ? 'Zona: ' + esc(p.zona) + '<br>' : ''}<b>TOTAL ${brl(totalDelivery(p))}</b><br>${(p.parciais ?? []).map(g => `Pago: ${esc(g.forma)} ${brl(g.valor)}`).join('<br>')}${(p.parciais ?? []).length ? '<br>' : ''}${(p.pagamentos ?? []).map(g => `${esc(g.forma)} ${brl(g.valor)}${g.troco ? ' (troco p/ ' + brl(g.troco) + ')' : ''}`).join('<br>')}${p.obs ? '<br>Obs.: ' + esc(p.obs) : ''}`;
 return imprimirHtml(corpo, 'Pedido ' + p.numero, `body{font:11px Arial;width:${mm - 8}mm;margin:0}table{width:100%;border-collapse:collapse}.c{text-align:center}.d{text-align:right}`, `@page{margin:3mm;size:${mm}mm auto}`);
}
// ----- janela do pedido -----
async function pedidoDelivery(existente) {
 const cli = existente ? null : tabela('pessoas').porId(deliveryEstado.cliente);
 if (!existente && !cli) { msgPdv('Escolha ou cadastre o cliente na coluna da esquerda.', true); return; }
 const p = existente ? JSON.parse(JSON.stringify(existente)) : {id:'', numero:proximoNumeroDelivery(), status:'processo', clienteId:cli.id, clienteNome:cli.nome, clienteDoc:cli.documento ?? '', tel:cli.tel1 || cli.telefone || '', endereco:{endereco:cli.endereco ?? '', numero:cli.numero ?? '', bairro:cli.bairro ?? '', cidade:cli.cidade ?? '', complemento:cli.complemento ?? '', referencia:''}, taxa:0, retirada:false, agendadoPara:'', itens:[], pagamentos:[], obs:'', entregador:'', pedidoEm:new Date().toISOString()};
 return new Promise(resolve => {
  const d = document.createElement('dialog'); d.className = 'pdv-dlg'; d.dataset.tema = el('pdv').dataset.tema; d.style.width = 'min(960px,96vw)';
  const formas = formasAtivas(); let aba = 'p', prod = null;
  d.innerHTML = `<form method="dialog" novalidate><h2>PEDIDO - DELIVERY ${esc(p.numero)} <small class="mudo">· Pendente</small></h2>
   <div class="grade2"><label>Cliente<input value="${esc(p.clienteNome)}" disabled></label><label>Telefone<input name="tel" value="${esc(p.tel)}"></label><label><input type="checkbox" name="ret" ${p.retirada ? 'checked' : ''} style="width:auto"> Retirada no balcão</label><label><input type="checkbox" name="ag" ${p.agendadoPara ? 'checked' : ''} style="width:auto"> Agendado <input type="datetime-local" name="agd" value="${esc((p.agendadoPara || '').slice(0, 16))}"></label></div>
   <div style="display:flex;gap:6px;margin:8px 0">${[['p', 'PRODUTOS'], ['e', 'ENTREGA'], ['o', 'OBSERVAÇÕES'], ['g', 'PAGAMENTO']].map(([k, t]) => `<button type="button" data-t="${k}">${t}</button>`).join('')}</div><div id="dlAba" style="min-height:240px;max-height:42vh;overflow:auto"></div>
   <p style="text-align:right;font-size:19px"><b id="dlTot"></b></p><p class="erro" role="alert"></p><div class="rodape"><button type="button" data-x>CANCELAR</button><button type="button" id="dlEnv">ENVIAR</button><button type="button" id="dlImp">IMPRIMIR</button><button type="button" id="dlSalvar" class="primario">SALVAR</button></div></form>`;
  document.body.append(d);
  const q = n => d.querySelector(`[name=${n}]`), erro = t => { d.querySelector('.erro').textContent = t; }, fechar = () => { d.close(); d.remove(); resolve(); };
  const ler = () => { if (!q('tel')) return; p.tel = q('tel').value; p.retirada = q('ret').checked; p.agendadoPara = q('ag').checked && q('agd').value ? new Date(q('agd').value).toISOString() : ''; };
  const campo = (n, r, v) => `<label>${r}<input data-e="${n}" value="${esc(v ?? '')}"></label>`;
  const desenhar = () => {
   for (const b of d.querySelectorAll('[data-t]')) b.classList.toggle('on', b.dataset.t === aba);
   const tot = totalDelivery(p), pago = p.pagamentos.reduce((s, g) => s + g.valor, 0); d.querySelector('#dlTot').textContent = `Total ${brl(tot)}${p.pagamentos.length ? ` · pagamento ${brl(pago)}` : ''}${pagoDelivery(p) ? ` · já pago ${brl(pagoDelivery(p))}` : ''}`;
   const A = d.querySelector('#dlAba');
   if (aba === 'p') { A.innerHTML = `<div class="grade2"><label>Produto (código ou nome)<input id="dlProd" autocomplete="off"></label><label>Quantidade<input id="dlQtd" value="1"></label></div><div id="dlRes" class="mudo"></div><button type="button" id="dlAdd">+ Adicionar</button><table class="sl-tab"><tbody>${p.itens.map((i, n) => `<tr><td>${fmtQtd(i.qtd)}x ${esc(i.descricao)}<br><input data-ob="${n}" placeholder="Observação" value="${esc(i.obs ?? '')}" style="padding:3px"></td><td class="n">${brl(Math.round(i.qtd * i.preco))}</td><td><button type="button" data-rm="${n}">✕</button></td></tr>`).join('') || '<tr><td class="mudo">Sem itens.</td></tr>'}</tbody></table>`;
    const lista = t => { const n = norm(t); return todosProdutos().filter(x => x.ativo && x.tipo !== 'insumo' && (x.codigo === t || x.barras === t || norm(x.descricao).includes(n))).slice(0, 30); };
    const mostrar = l => { A.querySelector('#dlRes').innerHTML = l.map((x, n) => `<div><a href="#" data-s="${n}">${esc(x.codigo)} · ${esc(x.descricao)} · ${brl(x.precoVarejo ?? x.venda ?? 0)}</a></div>`).join(''); for (const a of A.querySelectorAll('[data-s]')) a.onclick = ev => { ev.preventDefault(); prod = l[+a.dataset.s]; A.querySelector('#dlProd').value = prod.descricao; A.querySelector('#dlRes').innerHTML = ''; }; };
    A.querySelector('#dlProd').oninput = ev => { prod = null; const t = ev.target.value.trim(); mostrar(t.length > 1 ? lista(t) : []); };
    const add = async () => { const t = A.querySelector('#dlProd').value.trim(); if (!prod) { const l = lista(t); if (l.length === 1 || (l[0] && (l[0].codigo === t || l[0].barras === t))) prod = l[0]; else { mostrar(l); erro(l.length ? 'Escolha o produto na lista.' : 'Produto não encontrado.'); return; } } const qt = lerNumSalao(A.querySelector('#dlQtd').value); if (!(qt > 0)) { erro('Quantidade inválida.'); return; } erro(''); let rg; try { rg = await regrasItemCardapio(prod, 'delivery', Number(prod.precoOferta) > 0 ? prod.precoOferta : prod.precoVarejo ?? prod.venda ?? 0); } catch (err) { erro(err.message); return; } if (!rg) return; p.itens.push({produtoId:prod.id, codigo:prod.codigo, descricao:rg.descricao, categoriaId:prod.categoriaId ?? '', qtd:qt, preco:rg.preco, obs:'', ...(rg.tamanho ? {tamanho:rg.tamanho} : {}), ...(rg.hh ? {hh:true} : {})}); prod = null; ler(); desenhar(); };
    A.querySelector('#dlAdd').onclick = add; A.querySelector('#dlProd').onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); add(); } };
    for (const b of A.querySelectorAll('[data-rm]')) b.onclick = () => { p.itens.splice(+b.dataset.rm, 1); desenhar(); };
    for (const b of A.querySelectorAll('[data-ob]')) b.oninput = () => { p.itens[+b.dataset.ob].obs = b.value; };
   } else if (aba === 'e') { const e = p.endereco ?? (p.endereco = {}); A.innerHTML = `<div class="grade2">${campo('endereco', 'Endereço', e.endereco)}${campo('numero', 'Número', e.numero)}${campo('bairro', 'Bairro', e.bairro)}${campo('cidade', 'Cidade', e.cidade)}${campo('complemento', 'Complemento', e.complemento)}${campo('referencia', 'Referência', e.referencia)}<label>Zona de entrega<select data-zn><option value="">(nenhuma)</option>${tabela('zonasEntrega').todos().map(z => `<option value="${esc(z.id)}" ${z.nome === p.zona ? 'selected' : ''}>${esc(z.nome)} · ${brl(z.taxa)}</option>`).join('')}</select></label><label>Taxa de entrega (R$)<input data-tx value="${esc(p.taxa ? reais(p.taxa) : '')}" inputmode="decimal"></label><label>Responsável pela entrega<select data-rt><option ${p.entregadorTipo !== 'Motorista' ? 'selected' : ''}>Entregador</option><option ${p.entregadorTipo === 'Motorista' ? 'selected' : ''}>Motorista</option></select></label><label>Nome<select data-en><option value="">(nenhum)</option>${tabela('funcionarios').todos().filter(f => f.ativo !== false).map(f => `<option ${f.nome === p.entregador ? 'selected' : ''}>${esc(f.nome)}</option>`).join('')}</select></label></div>`; A.querySelector('[data-zn]').onchange = ev => { const z = tabela('zonasEntrega').porId(ev.target.value); p.zona = z?.nome ?? ''; if (z) { p.taxa = z.taxa; A.querySelector('[data-tx]').value = reais(z.taxa); d.querySelector('#dlTot').textContent = `Total ${brl(totalDelivery(p))}`; } }; A.querySelector('[data-rt]').onchange = ev => { p.entregadorTipo = ev.target.value; }; A.querySelector('[data-en]').onchange = ev => { p.entregador = ev.target.value; }; for (const i of A.querySelectorAll('[data-e]')) i.oninput = () => { e[i.dataset.e] = i.value; if (i.dataset.e === 'bairro' && !p.taxa) { const z = tabela('zonasEntrega').todos().find(x => (x.bairros ?? '').split(',').some(b => norm(b) === norm(i.value) && b.trim())); if (z) { p.zona = z.nome; p.taxa = z.taxa; A.querySelector('[data-tx]').value = reais(z.taxa); A.querySelector('[data-zn]').value = z.id; d.querySelector('#dlTot').textContent = `Total ${brl(totalDelivery(p))}`; } } }; A.querySelector('[data-tx]').oninput = ev => { p.taxa = centavos(ev.target.value) || 0; d.querySelector('#dlTot').textContent = `Total ${brl(totalDelivery(p))}`; }; }
   else if (aba === 'o') { A.innerHTML = `<label>Observações do pedido<input data-ob2 value="${esc(p.obs ?? '')}" maxlength="200"></label>`; A.querySelector('[data-ob2]').oninput = ev => { p.obs = ev.target.value; }; }
   else { A.innerHTML = `<div class="grade2"><label>Forma<select id="dlForma">${formas.map((f, n) => `<option value="${n}">${esc(f.descricao)}</option>`).join('')}</select></label><label>Valor (R$)<input id="dlVal" value="${reais(Math.max(0, totalDelivery(p) - pago))}" inputmode="decimal"></label><label>Troco para (R$)<input id="dlTroco" inputmode="decimal"></label></div><button type="button" id="dlPg">+ Incluir forma</button><table class="sl-tab"><tbody>${p.pagamentos.map((g, n) => `<tr><td>${esc(g.forma)}${g.troco ? ` · troco p/ ${brl(g.troco)}` : ''}</td><td class="n">${brl(g.valor)}</td><td><button type="button" data-rp="${n}">✕</button></td></tr>`).join('') || '<tr><td class="mudo">Sem forma de pagamento. Será definida no caixa.</td></tr>'}</tbody></table>`; A.querySelector('#dlPg').onclick = () => { const f = formas[+A.querySelector('#dlForma').value], v = centavos(A.querySelector('#dlVal').value); if (!f || !(v > 0)) { erro('Informe o valor.'); return; } erro(''); p.pagamentos.push({forma:f.descricao, tipo:f.tipo, valor:v, troco:centavos(A.querySelector('#dlTroco').value) || 0}); desenhar(); }; for (const b of A.querySelectorAll('[data-rp]')) b.onclick = () => { p.pagamentos.splice(+b.dataset.rp, 1); desenhar(); }; }
  };
  for (const b of d.querySelectorAll('[data-t]')) b.onclick = () => { ler(); aba = b.dataset.t; desenhar(); };
  d.addEventListener('keydown', ev => { ev.stopPropagation(); if (ev.key === 'Escape') { ev.preventDefault(); fechar(); } });
  d.querySelector('[data-x]').onclick = fechar;
  const gravar = () => { ler(); if (!p.itens.length) { erro('Inclua ao menos um produto.'); return null; } if (!p.retirada && !(p.endereco?.endereco || '').trim()) { aba = 'e'; desenhar(); erro('Informe o endereço de entrega ou marque retirada.'); return null; } const { id, ...resto } = p; return tabDelivery().salvar(p.id ? p : resto); };
  d.querySelector('#dlSalvar').onclick = () => { const s = gravar(); if (s) { desenharDelivery(true); fechar(); msgPdv(`Pedido ${s.numero} salvo.`); } };
  d.querySelector('#dlImp').onclick = () => { ler(); if (p.itens.length) imprimirDelivery(p); };
  d.querySelector('#dlEnv').onclick = () => { ler(); abrirEnvio({titulo:`Pedido ${p.numero}`, mensagem:`Pedido ${p.numero} - ${p.clienteNome}\n` + p.itens.map(i => `${fmtQtd(i.qtd)}x ${i.descricao}`).join('\n') + `\nTotal ${brl(totalDelivery(p))}`, canal:'whatsapp'}); };
  desenhar(); d.showModal();
 });
}
FUNCOES_PDV.push([96, 'PEDIDOS DE DELIVERY', () => modoPdv('delivery')]);
document.addEventListener('keydown', ev => {
 if (!pdv.aberto || document.querySelector('.pdv-dlg[open]')) return; const dl = el('delivery').classList.contains('aberto'), sl = el('salao').classList.contains('aberto'); if (!dl && !sl) return;
 const campo = /^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement?.tagName ?? '');
 if (ev.key === 'Escape') { ev.preventDefault(); executarPdv(() => modoPdv('pdv')); return; }
 if (dl && ev.key === 'F7') { ev.preventDefault(); el('dlFim').click(); } else if (dl && ev.key === 'F9') { ev.preventDefault(); el('dlProc').click(); }
 else if (dl && !campo && !ev.ctrlKey && !ev.altKey && ev.key.toLowerCase() === 'r') el('dlRep').click(); else if (dl && !campo && !ev.ctrlKey && !ev.altKey && ev.key.toLowerCase() === 'c') el('dlCan').click();
});

async function zonasDelivery() {
 for (;;) {
  const l = tabela('zonasEntrega').todos().sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
  const r = await janelaPdv({titulo:'Zonas de entrega', semOk:true, corpo:`<button type="button" data-novo>+ Nova zona</button><table class="sl-tab"><thead><tr><th>Zona</th><th class="n">Taxa</th><th>Bairros</th><th></th></tr></thead><tbody>${l.map(z => `<tr><td>${esc(z.nome)}</td><td class="n">${brl(z.taxa)}</td><td>${esc(z.bairros ?? '')}</td><td><button type="button" data-z="${esc(z.id)}">Editar</button></td></tr>`).join('') || '<tr><td colspan="4" class="mudo">Nenhuma zona cadastrada.</td></tr>'}</tbody></table>`, aoAbrir(d, sair) { d.querySelector('[data-novo]').onclick = () => sair({novo:true}); for (const x of d.querySelectorAll('[data-z]')) x.onclick = () => sair({id:x.dataset.z}); }});
  if (!r) return; const z = r.id ? tabela('zonasEntrega').porId(r.id) : null;
  const v = await janelaPdv({titulo:z ? 'Editar zona' : 'Nova zona', ok:'Salvar', aviso:'Bairros separados por vírgula: o pedido acha a zona sozinho pelo bairro.', corpo:`<div class="grade2"><label>Nome<input name="n" value="${esc(z?.nome ?? '')}" autofocus></label><label>Taxa (R$)<input name="t" value="${z ? reais(z.taxa) : ''}" inputmode="decimal"></label><label style="grid-column:1/-1">Bairros<input name="b" value="${esc(z?.bairros ?? '')}"></label></div>${z ? '<label class="chave"><input type="checkbox" name="x"><span class="trilho"></span>Excluir esta zona</label>' : ''}`, validar:x => x.n.trim() ? '' : 'Informe o nome.'});
  if (!v) continue; if (z && 'x' in v) tabela('zonasEntrega').remover(z.id); else tabela('zonasEntrega').salvar({...(z ? {id:z.id} : {}), nome:v.n.trim(), taxa:centavos(v.t) || 0, bairros:v.b.trim()});
 }
}
