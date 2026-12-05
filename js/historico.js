'use strict';
// Vendas › Histórico do sistema antigo: as vendas trazidas do KStore ou do RP Food/Le Chef ficam no servidor da loja (2K Service),
// fora dos caixas. Esta tela consulta o servidor sob demanda: resumo, vendas por mês, produtos, clientes e a lista filtrada.
const hist = {origens:null, origem:'', resumo:null, f:{de:'', ate:'', cliente:'', produto:'', numero:'', status:''}, lista:null, pagina:0, erro:'', carregando:false};
const histMes = m => { const [a, mm] = m.split('-'); return `${['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'][Number(mm) - 1]}/${a.slice(2)}`; };
const histTipo = {mesa:'Mesa', comanda:'Comanda', delivery:'Delivery', balcao:'Balcão'};

// Envia o arquivo do banco ao servidor e acompanha a importação (usado também pela tela de migração).
async function histEnviar(arquivo, aoEstado = () => {}) {
 const c = svcCfg(); if (!c.url || !c.token) throw new ErroOperacao('O histórico de vendas fica no servidor da loja, e este computador ainda não está ligado ao 2K Service.', 'Abra Configurações › Serviço 2K, informe o endereço e o token do servidor e tente de novo.');
 aoEstado({fase:'Enviando o arquivo ao servidor', pct:0});
 let r; try { r = await fetch(`${c.url.replace(/\/+$/, '')}/historico/enviar?nome=${encodeURIComponent(arquivo.name)}`, {method:'POST', headers:{'x-token':c.token}, body:arquivo}); }
 catch { throw new ErroOperacao('Sem conexão com o 2K Service (' + c.url + ').', 'Confira se o servidor está ligado e na mesma rede.'); }
 const j = await r.json().catch(() => ({})); if (!r.ok || !j.ok) throw new ErroOperacao(j.erro || `O servidor recusou o arquivo (HTTP ${r.status}).`);
 let lentas = 0;
 for (;;) {
  await new Promise(ok => setTimeout(ok, 1000));
  let e; try { e = (await svcChamar('/historico/estado', {tempoMs:30000})).estado; } catch (err) { if (++lentas > 20) throw err; continue; } // servidor ocupado lendo o banco: tenta de novo
  lentas = 0; aoEstado(e);
  if (!e.rodando) { if (e.erro) throw new ErroOperacao('O servidor não conseguiu ler o histórico: ' + e.erro); return e; }
 }
}
async function histCarregar() {
 hist.carregando = true; hist.erro = '';
 try {
  hist.origens = (await svcChamar('/historico/origens')).origens;
  if (!hist.origens.some(o => o.origem === hist.origem)) hist.origem = hist.origens[0]?.origem ?? '';
  hist.resumo = hist.origem ? (await svcChamar(`/historico/resumo?origem=${encodeURIComponent(hist.origem)}&top=20`)).resumo : null;
  await histBuscar();
 } catch (e) { hist.erro = textoOperacao(e); }
 finally { hist.carregando = false; }
}
async function histBuscar() {
 if (!hist.origem) { hist.lista = null; return; }
 const q = new URLSearchParams({origem:hist.origem, pagina:hist.pagina, limite:50, ...Object.fromEntries(Object.entries(hist.f).filter(([, v]) => v))});
 hist.lista = await svcChamar('/historico/vendas?' + q, {tempoMs:60000});
}
function telaHistorico() {
 const r = hist.resumo, L = hist.lista, barra = (v, max) => `<div style="height:8px;border-radius:4px;background:#ffffff1a"><div style="height:100%;width:${max ? Math.round(v / max * 100) : 0}%;background:var(--roxo-claro,#8b5cf6);border-radius:4px"></div></div>`;
 let h = cabecalho(ic.vendas, [['Vendas', '#vendas'], ['Histórico do sistema antigo']]) + `<p class="muted">Vendas trazidas do sistema anterior (KStore, RP Food/Le Chef). Ficam no servidor da loja e não pesam nos caixas. Para trazer, use Configurações › Migração de dados.</p>`;
 if (!svcCfg().url) h += `<div class="svc-sec" style="padding:12px">Este computador ainda não está ligado ao 2K Service. O histórico fica no servidor: configure em <a href="#configuracoes/servico-2k">Configurações › Serviço 2K</a>.</div>`;
 else if (hist.carregando && !hist.origens) h += '<p>Consultando o servidor…</p>';
 else if (hist.erro) h += `<p class="erro">${esc(hist.erro)}</p><button class="botao" id="hsDeNovo" type="button">Tentar de novo</button>`;
 else if (!hist.origens?.length) h += `<div class="svc-sec" style="padding:12px">Nenhum histórico importado ainda. Em <a href="#configuracoes/migracao">Configurações › Migração de dados</a>, escolha o banco do KStore ou o backup do RP e use “Enviar histórico de vendas ao servidor”.</div>`;
 else {
  h += `<div class="campos"><label>Origem<select id="hsOrigem">${hist.origens.map(o => `<option value="${esc(o.origem)}" ${o.origem === hist.origem ? 'selected' : ''}>${esc(o.sistema)} · ${esc(o.loja?.nome || '')} · ${dataBr(o.de)} a ${dataBr(o.ate)}</option>`).join('')}</select></label></div>`;
  if (r) {
   const meses = Object.entries(r.porMes).sort(), maxM = Math.max(...meses.map(([, m]) => m.total), 1), formas = Object.entries(r.porForma).sort((a, b) => b[1] - a[1]), totF = formas.reduce((s, x) => s + x[1], 0) || 1;
   h += `<div class="cartoes-resumo" style="display:grid;grid-template-columns:repeat(auto-fit,minmax(170px,1fr));gap:10px;margin:10px 0">${[['Vendas', fmtNum(r.vendas, 0)], ['Faturamento', brl(r.faturamento)], ['Ticket médio', brl(r.ticketMedio)], ['Período', `${dataBr(r.de)} a ${dataBr(r.ate)}`], ['Itens vendidos', fmtNum(r.itens, 0)], ['Canceladas', `${fmtNum(r.canceladas, 0)} · ${brl(r.totalCanceladas)}`]].map(([t, v]) => `<div class="svc-sec" style="padding:10px"><small class="muted">${t}</small><div style="font-size:19px;font-weight:700">${esc(v)}</div></div>`).join('')}</div>
   <div class="g2"><div class="bloco g1"><h3>Vendas por mês</h3><div class="tabela-area" style="max-height:320px;overflow:auto"><table><thead><tr><th>Mês</th><th class="num">Vendas</th><th class="num">Total</th><th style="width:35%"></th></tr></thead><tbody>${meses.slice().reverse().map(([m, x]) => `<tr><td>${histMes(m)}</td><td class="num">${fmtNum(x.vendas, 0)}</td><td class="num">${brl(x.total)}</td><td>${barra(x.total, maxM)}</td></tr>`).join('')}</tbody></table></div></div>
   <div class="bloco g1"><h3>Formas de pagamento</h3><div class="tabela-area"><table><tbody>${formas.slice(0, 10).map(([f, v]) => `<tr><td>${esc(f)}</td><td class="num">${brl(v)}</td><td class="num">${fmtNum(v / totF * 100, 1)}%</td></tr>`).join('')}</tbody></table></div></div></div>
   <div class="g2"><div class="bloco g1"><h3>Produtos mais vendidos</h3><div class="tabela-area" style="max-height:320px;overflow:auto"><table><thead><tr><th>Código</th><th>Produto</th><th class="num">Qtd.</th><th class="num">Total</th></tr></thead><tbody>${r.produtos.map(p => `<tr data-hp="${esc(p.codigo || p.descricao)}" style="cursor:pointer"><td>${esc(p.codigo)}</td><td>${esc(p.descricao)}</td><td class="num">${fmtNum(p.qtd, 3).replace(/,?0+$/, '')}</td><td class="num">${brl(p.total)}</td></tr>`).join('')}</tbody></table></div></div>
   <div class="bloco g1"><h3>Clientes que mais compraram</h3><div class="tabela-area" style="max-height:320px;overflow:auto"><table><thead><tr><th>Cliente</th><th class="num">Compras</th><th class="num">Total</th><th>Última</th></tr></thead><tbody>${r.clientes.length ? r.clientes.map(c => `<tr data-hc="${esc(c.codigo || c.doc || c.nome)}" style="cursor:pointer"><td>${esc(c.nome || c.doc)}</td><td class="num">${fmtNum(c.vendas, 0)}</td><td class="num">${brl(c.total)}</td><td>${dataBr(c.ultima)}</td></tr>`).join('') : '<tr><td colspan="4" class="muted">As vendas não tinham cliente identificado.</td></tr>'}</tbody></table></div></div></div>`;
  }
  const f = hist.f;
  h += `<h3>Vendas</h3><form id="hsFiltro" class="campos" novalidate><label>De<input type="date" name="de" value="${esc(f.de)}"></label><label>Até<input type="date" name="ate" value="${esc(f.ate)}"></label><label>Cliente (nome, código ou CPF/CNPJ)<input name="cliente" value="${esc(f.cliente)}"></label><label>Produto (nome ou código)<input name="produto" value="${esc(f.produto)}"></label><label>Nº da venda<input name="numero" value="${esc(f.numero)}" inputmode="numeric"></label>
   <label>Situação<select name="status"><option value="">Todas</option><option value="concluida" ${f.status === 'concluida' ? 'selected' : ''}>Concluídas</option><option value="cancelada" ${f.status === 'cancelada' ? 'selected' : ''}>Canceladas</option></select></label>
   <div class="acoes"><button class="botao primario">Pesquisar</button> <button class="botao" type="button" id="hsLimpar">Limpar</button></div></form>`;
  if (L) {
   const pags = Math.max(1, Math.ceil(L.total / L.limite));
   h += `<p><b>${fmtNum(L.total, 0)}</b> venda(s) · concluídas somam <b>${brl(L.soma)}</b></p><div class="tabela-area"><table><thead><tr><th>Data</th><th>Hora</th><th>Nº</th><th>Caixa</th><th>Cliente</th><th>Tipo</th><th class="num">Itens</th><th class="num">Total</th><th>Situação</th></tr></thead><tbody>${L.vendas.map((v, i) => `<tr data-hv="${i}" style="cursor:pointer${v.st !== 'concluida' ? ';opacity:.6' : ''}"><td>${dataBr(v.d)}</td><td>${esc(v.h.slice(0, 5))}</td><td>${esc(v.n)}</td><td>${esc(v.cx)}</td><td>${esc(v.cl?.nome || v.cl?.doc || '')}</td><td>${esc(histTipo[v.tp] ? histTipo[v.tp] + (v.me && v.me !== '0' ? ' ' + v.me : '') : '')}</td><td class="num">${v.it.filter(i => !i[5]).length}</td><td class="num">${brl(v.t)}</td><td>${v.st === 'concluida' ? 'Concluída' : 'Cancelada'}</td></tr>`).join('') || '<tr><td colspan="9" class="muted">Nenhuma venda com esses filtros.</td></tr>'}</tbody></table></div>
   <div class="acoes"><button class="botao" type="button" id="hsAnt" ${hist.pagina ? '' : 'disabled'}>‹ Anterior</button> <span class="muted">Página ${hist.pagina + 1} de ${pags}</span> <button class="botao" type="button" id="hsProx" ${hist.pagina + 1 < pags ? '' : 'disabled'}>Próxima ›</button></div>`;
  }
 }
 tela.innerHTML = h;
 const recarregar = async () => { await histCarregar(); telaHistorico(); };
 el('hsDeNovo')?.addEventListener('click', recarregar);
 el('hsOrigem')?.addEventListener('change', ev => { hist.origem = ev.target.value; hist.pagina = 0; recarregar(); });
 const buscar = async () => { try { await histBuscar(); } catch (e) { aviso(textoOperacao(e), true); } telaHistorico(); };
 el('hsFiltro')?.addEventListener('submit', ev => { ev.preventDefault(); hist.f = Object.fromEntries(new FormData(ev.target)); hist.pagina = 0; buscar(); });
 el('hsLimpar')?.addEventListener('click', () => { hist.f = {de:'', ate:'', cliente:'', produto:'', numero:'', status:''}; hist.pagina = 0; buscar(); });
 el('hsAnt')?.addEventListener('click', () => { hist.pagina--; buscar(); }); el('hsProx')?.addEventListener('click', () => { hist.pagina++; buscar(); });
 for (const t of tela.querySelectorAll('[data-hp]')) t.onclick = () => { hist.f = {...hist.f, produto:t.dataset.hp}; hist.pagina = 0; buscar(); };
 for (const t of tela.querySelectorAll('[data-hc]')) t.onclick = () => { hist.f = {...hist.f, cliente:t.dataset.hc}; hist.pagina = 0; buscar(); };
 for (const t of tela.querySelectorAll('[data-hv]')) t.onclick = () => histDetalhe(L.vendas[Number(t.dataset.hv)]);
 if (svcCfg().url && !hist.origens && !hist.carregando && !hist.erro) recarregar();
}
function histDetalhe(v) {
 const d = document.createElement('dialog'); d.className = 'janela'; d.style.maxWidth = '760px';
 d.innerHTML = `<div class="jan-topo"><h2>Venda ${esc(v.n)} · ${dataBr(v.d)} ${esc(v.h.slice(0, 5))}</h2><button type="button" class="jan-x" aria-label="Fechar">✕</button></div><div class="jan-corpo" style="padding:14px">
  <p>Caixa ${esc(v.cx || '-')} ${v.ve ? '· ' + esc(v.ve) : ''} ${histTipo[v.tp] ? '· ' + histTipo[v.tp] + (v.me && v.me !== '0' ? ' ' + esc(v.me) : '') : ''} ${v.cl ? '· Cliente: ' + esc(v.cl.nome || '') + (v.cl.doc ? ' (' + esc(v.cl.doc) + ')' : '') : ''} ${v.nf ? '· NFC-e ' + esc(v.nf) : ''} · <b>${v.st === 'concluida' ? 'Concluída' : 'Cancelada'}</b></p>
  <div class="tabela-area"><table><thead><tr><th>Código</th><th>Produto</th><th class="num">Qtd.</th><th class="num">Preço</th><th class="num">Total</th></tr></thead><tbody>${v.it.map(i => `<tr style="${i[5] ? 'text-decoration:line-through;opacity:.6' : ''}"><td>${esc(i[0])}</td><td>${esc(i[1])}${i[5] ? ' <small>(cancelado)</small>' : ''}</td><td class="num">${fmtNum(i[2], 3).replace(/,?0+$/, '')}</td><td class="num">${brl(i[3])}</td><td class="num">${brl(i[4])}</td></tr>`).join('')}</tbody></table></div>
  <p style="text-align:right">Subtotal ${brl(v.sub)}${v.de ? ' · desconto ' + brl(v.de) : ''}${v.ac ? ' · acréscimo/taxa ' + brl(v.ac) : ''} · <b>Total ${brl(v.t)}</b></p>
  ${v.pg.length ? `<p>Pagamento: ${v.pg.map(([f, x]) => `${esc(f)} ${brl(x)}`).join(' · ')}</p>` : ''}</div>`;
 document.body.append(d); d.querySelector('.jan-x').onclick = () => { d.close(); d.remove(); }; d.addEventListener('close', () => d.remove());
 d.addEventListener('keydown', e => e.stopPropagation()); // o Esc fecha só o detalhe, sem voltar a tela
 d.showModal();
}
rota('vendas/historico', {nome:'Histórico do sistema antigo', icone:'listagem', tipo:'custom', pai:'vendas', tela:() => { hist.origens = null; hist.erro = ''; telaHistorico(); }});
if (rotas.vendas && !rotas.vendas.itens.includes('vendas/historico')) rotas.vendas.itens.push('vendas/historico');
