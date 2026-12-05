'use strict';
// API do KStore Mobile (garçom no celular). Login por código do funcionário + senha (campo "Senha do mobile" no cadastro de funcionário).
// O celular nunca grava preço: o servidor busca produto e preço na base central. Tudo entra na base central como estação "MOBILE",
// e os caixas recebem pela sincronização normal.
const crypto = require('crypto');
const regras = require('../../js/regras-cardapio.js'); // mesmas regras de tamanho, happy hour e dia de venda da 2kStore
const sessoes = new Map(), falhas = new Map();
const novoUid = () => crypto.randomUUID();
const agora = () => new Date().toISOString();
function criar(central, avisar, log, extras = {}) {
 const lista = n => central.lista(n);
 const ofertaVigente = p => { if (!(Number(p.precoOferta) > 0)) return false; const h = agora().slice(0, 10); return (!p.ofertaIni || p.ofertaIni <= h) && (!p.ofertaFim || p.ofertaFim >= h); };
 const preco = p => Math.round(Number(ofertaVigente(p) ? p.precoOferta : (p.precoVarejo ?? p.venda)) || 0);
 const recursos = () => { const r = lista('parametrosLoja').find(x => x.id === 'recursos') || {}; return {tamanhos:r.tamanhos === true, happyHour:r.happyHour === true, mesa:r.mesa !== false, comanda:r.comanda !== false}; };
 const tipoLiberado = t => recursos()[t === 'comanda' ? 'comanda' : 'mesa'];
 const igual = (a, b) => { const x = Buffer.from(String(a)), y = Buffer.from(String(b)); return x.length === y.length && crypto.timingSafeEqual(x, y); };
 const func = codigo => lista('funcionarios').find(f => String(f.codigo) === String(codigo).trim() && f.ativo !== false);
 // Permissões da mesa por cargo (as mesmas de Configurações › Permissões da mesa na 2kStore). Sem configuração: tudo, menos o sensível.
 const ITENS_MESA = ['Abrir mesa', 'Lançar pedido', 'Cancelar item', 'Transferir mesa', 'Juntar mesas', 'Dividir conta', 'Pré-fechamento', 'Fechar mesa', 'Reabrir mesa', 'Remover taxa de serviço', 'Remover couvert', 'Dar desconto', 'Ver histórico de mesas'];
 function permissoes(f) {
  const cargo = f?.cargo || 'Operador', salvo = lista('permissoes').find(x => x.id === 'mesa')?.porCargo;
  if (salvo && Array.isArray(salvo[cargo])) return salvo[cargo];
  if (['Diretoria', 'Gerente'].includes(cargo)) return ITENS_MESA;
  return ITENS_MESA.filter(i => i !== 'Reabrir mesa');
 }
 const pode = (s, item) => permissoes(lista('funcionarios').find(f => f.id === s.id)).includes(item);
 const auditar = (s, acao, detalhe) => { const t = agora(), id = 'au-' + novoUid(); return {uid:novoUid(), tabela:'auditoria', id, op:'salvar', em:t, reg:{id, em:t, categoria:'mesa', acao, detalhe, usuario:s.nome + ' (mobile)', criadoEm:t, atualizadoEm:t, versao:1}}; };
 function sessao(req) { const t = req.headers['x-sessao'], s = sessoes.get(t); if (!s || s.ate < Date.now()) { sessoes.delete(t); return null; } return s; }
 const abertas = tipo => lista('contas').filter(c => c.tipo === tipo && c.status === 'aberta');
 const itensDe = id => lista('contaItens').filter(i => i.contaId === id && !i.cancelado);
 const total = id => itensDe(id).reduce((s, i) => s + Math.round(i.qtd * i.preco), 0);
 function contaAberta(tipo, numero) { return abertas(tipo).filter(c => String(c.numero) === String(numero)).sort((a, b) => a.abertaEm.localeCompare(b.abertaEm))[0] || null; }
 function gravar(lote) { const r = central.enviar('MOBILE', lote); if (r.aceitos) avisar({tipo:'sync', seq:r.seq, de:'MOBILE'}); return r; }
 const mudanca = (tabela, reg) => ({uid:novoUid(), tabela, id:reg.id, op:'salvar', reg, em:reg.atualizadoEm});
 return function rota(req, res, u, corpo, resp) {
  const m = req.method, p = u.pathname.replace(/^\/m\/api/, '');
  if (m === 'POST' && p === '/codigo') { const f = func(corpo.codigo || ''); return f ? resp(res, 200, {ok:true, nome:f.nome, codigo:f.codigo}) : resp(res, 404, {ok:false, erro:'Funcionário não encontrado.'}); }
  if (m === 'POST' && p === '/login') {
   const chave = (req.socket.remoteAddress || '') + '|' + corpo.codigo, f = falhas.get(chave);
   if (f && f.n >= 5 && f.ate > Date.now()) return resp(res, 429, {ok:false, erro:'Muitas tentativas. Aguarde um minuto.'});
   const fu = func(corpo.codigo || '');
   if (!fu || !String(fu.pin || '') || !igual(fu.pin, corpo.senha || '')) { const n = (f && f.ate > Date.now() ? f.n : 0) + 1; falhas.set(chave, {n, ate:Date.now() + 60000}); return resp(res, 401, {ok:false, erro:fu && !fu.pin ? 'Este funcionário não tem senha do mobile. Defina no cadastro.' : 'Senha incorreta.'}); }
   falhas.delete(chave); const t = crypto.randomBytes(18).toString('hex'); sessoes.set(t, {id:fu.id, nome:fu.nome, codigo:fu.codigo, ate:Date.now() + 12 * 3600e3});
   return resp(res, 200, {ok:true, sessao:t, nome:fu.nome, codigo:fu.codigo});
  }
  const s = sessao(req); if (!s) return resp(res, 401, {ok:false, erro:'Sessão expirada. Entre de novo.', sair:true});
  if (m === 'GET' && p === '/dados') {
   const catsOk = lista('categorias').filter(c => c.mobile !== false && c.ativo !== false), idsOk = new Set(catsOk.map(c => c.id)), proibidas = new Set(lista('categorias').filter(c => !idsOk.has(c.id)).map(c => c.id));
   const cats = catsOk.map(c => ({id:c.id, nome:c.nome || c.descricao || ''})).sort((a, b) => a.nome.localeCompare(b.nome, 'pt'));
   const rec = recursos();
   const prods = lista('produtos').filter(x => x.ativo !== false && preco(x) > 0 && !proibidas.has(x.categoriaId)).map(x => ({id:x.id, codigo:String(x.codigo || ''), barras:String(x.codigoBarras || x.barras || x.ean || ''), descricao:x.descricao, preco:regras.aplicarHH(x, preco(x), 'mesa', new Date(), rec.happyHour).preco, categoriaId:x.categoriaId || '', ...(regras.tamanhosDe(x, rec.tamanhos).length ? {tamanhos:regras.tamanhosDe(x, rec.tamanhos).map(t => ({...t, preco:regras.aplicarHH(x, t.preco, 'mesa', new Date(), rec.happyHour).preco}))} : {}), ...(regras.bloqueioDia(x, new Date(), rec.happyHour) ? {bloq:regras.bloqueioDia(x, new Date(), rec.happyHour)} : {})}));
   return resp(res, 200, {ok:true, categorias:cats, produtos:prods, modos:{mesa:rec.mesa, comanda:rec.comanda}, vendedor:{codigo:s.codigo, nome:s.nome}, permissoes:permissoes(lista('funcionarios').find(f => f.id === s.id))});
  }
  if (m === 'GET' && p === '/contas') { const tipo = u.searchParams.get('tipo'), por = new Map(); for (const c of abertas(tipo)) { const k = String(c.numero), x = por.get(k); if (!x || c.abertaEm < x.abertaEm) por.set(k, c); }
   const ord = (a, b) => (Number(a.numero) - Number(b.numero)) || String(a.numero).localeCompare(String(b.numero), 'pt', {numeric:true});
   return resp(res, 200, {ok:true, contas:[...por.values()].sort(ord).map(c => ({numero:c.numero, nome:c.nome || '', total:total(c.id), minutos:Math.round((Date.now() - Date.parse(c.abertaEm)) / 60000), preFechada:!!c.preFechada, mobile:c.origem === 'mobile'}))}); }
  if (m === 'GET' && p === '/conta') { const c = contaAberta(u.searchParams.get('tipo'), u.searchParams.get('numero')); return resp(res, 200, {ok:true, conta:c ? {numero:c.numero, nome:c.nome || '', preFechada:!!c.preFechada} : null, itens:c ? itensDe(c.id).sort((a, b) => a.em.localeCompare(b.em)).map(i => ({id:i.id, descricao:i.descricao, qtd:i.qtd, preco:i.preco, obs:i.obs || '', atendente:i.atendente})) : []}); }
  if (m === 'POST' && p === '/salvar') {
   if (!pode(s, 'Lançar pedido')) return resp(res, 403, {ok:false, erro:'Seu cargo não tem permissão para lançar pedido. Fale com o gerente.'});
   const tipo = corpo.tipo === 'comanda' ? 'comanda' : 'mesa', numero = String(corpo.numero || '').trim();
   if (!tipoLiberado(tipo)) return resp(res, 403, {ok:false, erro:`Esta loja não usa ${tipo}.`});
   if (!numero || numero.length > 12) return resp(res, 400, {ok:false, erro:'Número inválido.'});
   const proib = new Set(lista('categorias').filter(c => c.mobile === false || c.ativo === false).map(c => c.id));
   const novos = (Array.isArray(corpo.itens) ? corpo.itens : []).slice(0, 100).filter(i => i && lista('produtos').some(x => x.id === i.produtoId && !proib.has(x.categoriaId)) && Number(i.qtd) > 0);
   if (!novos.length) return resp(res, 400, {ok:false, erro:'Nenhum item para salvar.'});
   const rec = recursos(), quando = new Date(), calc = new Map();
   for (const i of novos) { const x = lista('produtos').find(pp => pp.id === i.produtoId), r = regras.precoItem(x, {canal:tipo, tamanho:i.tamanho, quando, recursos:rec, precoBase:preco(x)}); if (r.erro) return resp(res, 400, {ok:false, erro:r.erro}); calc.set(i, r); }
   const lote = []; let c = contaAberta(tipo, numero);
   if (c?.preFechada) return resp(res, 409, {ok:false, erro:'Esta ' + tipo + ' já foi pré-fechada. Peça ao caixa para reabrir.'});
   if (!c) { c = {id:`${tipo}-${numero}-${Date.now().toString(36)}`, tipo, numero, nome:String(corpo.nome || '').slice(0, 40), status:'aberta', abertaEm:agora(), atendente:s.nome, origem:'mobile', criadoEm:agora(), atualizadoEm:agora(), versao:1}; lote.push(mudanca('contas', c)); }
   for (const i of novos) { const x = lista('produtos').find(pp => pp.id === i.produtoId), uid = String(i.uid || novoUid()).replace(/[^\w-]/g, '').slice(0, 40), id = `${c.id}-${uid}`, t = agora();
    lote.push(mudanca('contaItens', {id, contaId:c.id, produtoId:x.id, codigo:x.codigo, descricao:calc.get(i).descricao, categoriaId:x.categoriaId || '', qtd:Math.min(Number(i.qtd), 999), preco:calc.get(i).preco, ...(calc.get(i).tamanho ? {tamanho:calc.get(i).tamanho} : {}), ...(calc.get(i).hh ? {hh:true} : {}), obs:String(i.obs || '').slice(0, 80), atendente:s.nome, em:t, cancelado:false, origem:'mobile', criadoEm:t, atualizadoEm:t, versao:1})); }
   gravar(lote); log.info('mobile', s.nome, tipo, numero, novos.length + ' item(ns)');
   return resp(res, 200, {ok:true, total:total(c.id)});
  }
  // Pedidos prontos na cozinha/bar para o garçom servir (vem da produção por setor).
  if (m === 'GET' && p === '/prontos') {
   const pr = extras.producao; if (!pr) return resp(res, 200, {ok:true, prontos:[]});
   const l = pr.tickets().filter(t => t.status === 'pronto').sort((a, b) => String(a.prontoEm || a.em).localeCompare(String(b.prontoEm || b.em)))
    .map(t => ({id:t.id, numero:t.numero, origem:t.origem, setor:t.setorNome, itens:t.itens.map(i => ({qtd:i.qtd, descricao:i.descricao, obs:i.obs || ''})), atendente:t.atendente || '', meu:!!t.atendente && t.atendente === s.nome, prontoEm:t.prontoEm || t.em, minutos:Math.max(0, Math.round((Date.now() - Date.parse(t.prontoEm || t.em)) / 60000))}));
   return resp(res, 200, {ok:true, prontos:l});
  }
  if (m === 'POST' && p === '/servido') {
   const pr = extras.producao; if (!pr) return resp(res, 404, {ok:false, erro:'Produção desligada.'});
   try { pr.acao(String(corpo.id || ''), 'entregar'); log.info('mobile', s.nome, 'serviu ticket', corpo.id); return resp(res, 200, {ok:true}); } catch (e) { return resp(res, 200, {ok:false, erro:e.message}); }
  }
  // Cancelar item já enviado (com motivo, auditado) e transferir a mesa: só com a permissão do cargo.
  if (m === 'POST' && p === '/cancelar') {
   if (!pode(s, 'Cancelar item')) return resp(res, 403, {ok:false, erro:'Seu cargo não tem permissão para cancelar item. Peça ao gerente.'});
   const i = lista('contaItens').find(x => x.id === String(corpo.id || '') && !x.cancelado), motivo = String(corpo.motivo || '').trim().slice(0, 80);
   if (!i) return resp(res, 404, {ok:false, erro:'Item não encontrado (já cancelado?).'});
   if (motivo.length < 3) return resp(res, 400, {ok:false, erro:'Informe o motivo do cancelamento.'});
   const c = lista('contas').find(x => x.id === i.contaId); if (c?.preFechada) return resp(res, 409, {ok:false, erro:'Conta pré-fechada: peça ao caixa para reabrir.'});
   gravar([mudanca('contaItens', {...i, cancelado:true, canceladoPor:s.nome, motivoCancel:motivo, canceladoEm:agora(), atualizadoEm:agora(), versao:(i.versao || 1) + 1}), auditar(s, 'Item cancelado no celular', `${c ? c.tipo + ' ' + c.numero : ''}: ${i.qtd}x ${i.descricao} · ${motivo}`)]);
   return resp(res, 200, {ok:true});
  }
  if (m === 'POST' && p === '/transferir') {
   if (!pode(s, 'Transferir mesa')) return resp(res, 403, {ok:false, erro:'Seu cargo não tem permissão para transferir mesa. Peça ao gerente.'});
   const tipo = corpo.tipo === 'comanda' ? 'comanda' : 'mesa', de = contaAberta(tipo, corpo.de), para = String(corpo.para || '').trim();
   if (!de) return resp(res, 404, {ok:false, erro:'Conta de origem não encontrada.'});
   if (!para || para.length > 12 || para === String(de.numero)) return resp(res, 400, {ok:false, erro:'Informe o número de destino.'});
   const dest = contaAberta(tipo, para), lote = [];
   if (dest) for (const i of lista('contaItens').filter(x => x.contaId === de.id)) lote.push(mudanca('contaItens', {...i, contaId:dest.id, atualizadoEm:agora(), versao:(i.versao || 1) + 1}));
   lote.push(mudanca('contas', dest ? {...de, status:'transferida', transferidaPara:dest.id, atualizadoEm:agora(), versao:(de.versao || 1) + 1} : {...de, numero:para, atualizadoEm:agora(), versao:(de.versao || 1) + 1}));
   lote.push(auditar(s, 'Transferência pelo celular', `${tipo} ${de.numero} → ${para}${dest ? ' (juntou com a conta aberta)' : ''}`));
   gravar(lote); return resp(res, 200, {ok:true, juntou:!!dest});
  }
  if (m === 'POST' && p === '/prefechar') {
   if (!pode(s, 'Pré-fechamento')) return resp(res, 403, {ok:false, erro:'Seu cargo não tem permissão para pedir a conta. Chame o gerente.'}); const c = contaAberta(corpo.tipo === 'comanda' ? 'comanda' : 'mesa', corpo.numero); if (!c) return resp(res, 404, {ok:false, erro:'Conta não encontrada.'}); gravar([mudanca('contas', {...c, preFechada:true, atualizadoEm:agora(), versao:(c.versao || 1) + 1})]); return resp(res, 200, {ok:true}); }
  return resp(res, 404, {ok:false, erro:'Caminho desconhecido.'});
 };
}
module.exports = {criar};
