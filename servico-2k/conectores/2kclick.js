'use strict';
// 2Kclick — cardápio digital da K'INFOR. Ligação completa e nos dois sentidos pela API de integração v1 do 2Kclick.
//
// Pedidos (2Kclick → 2kStore):
//  - Eventos com cursor (GET /api/v1/eventos?desde=): cada pedido novo ou alterado vem uma vez, em ordem. O cursor só avança
//    depois de o pedido estar gravado aqui; se o serviço ou a internet cair, volta de onde parou, sem perder nem repetir.
//  - Cada pedido recebido é confirmado no 2Kclick com o código daqui (idempotente: não duplica).
//  - Mudança feita no painel do 2Kclick (aceite, saiu, entregue, recusa) chega aqui; mudança feita aqui (2KPDV, KDS) vai para lá
//    e o cliente recebe no WhatsApp.
// Produtos (2kStore → 2Kclick):
//  - Preço e disponibilidade dos produtos vão para o item do cardápio com o mesmo código (vários de uma vez, só o que mudou).
//  - Tela de vínculo: liga cada item do cardápio a um produto daqui (grava o código no 2Kclick).
const path = require('path');
const {pedir} = require('../lib/http');
const {abrir} = require('../lib/armazem');
const log = require('../lib/log');

// Autoatendimento (QR Code da mesa/comanda no 2Kclick): o pedido não vai para a tela de delivery; entra direto na conta da
// mesa (como se o garçom tivesse lançado), a produção imprime por setor e o "pronto"/"servido" volta ao 2Kclick (aviso no WhatsApp).
// Status do 2Kclick → status único daqui.
const LOCAL = {novo:'novo', preparo:'preparo', pronto:'pronto', saiu:'despachado', entregue:'concluido', cancelado:'cancelado'};
// Caminho de status no 2Kclick (não pula etapa).
const CAMINHO = {entrega:['novo', 'preparo', 'saiu', 'entregue'], retirada:['novo', 'preparo', 'pronto', 'entregue'], mesa:['novo', 'preparo', 'pronto', 'entregue']};
// Ação daqui → status de destino no 2Kclick. null = só aqui (na entrega, "pronto" é da cozinha; o 2Kclick só tem "saiu").
const ALVO = {confirmar:() => 'preparo', preparar:() => 'preparo', pronto:p => p.tipo === 'retirada' ? 'pronto' : null,
 despachar:p => p.tipo === 'retirada' ? 'entregue' : 'saiu', concluir:() => 'entregue', cancelar:() => 'cancelado'};
const FRACAO = {0.5:'½', 0.333:'⅓', 0.25:'¼'};
const reais = c => 'R$ ' + (Number(c || 0) / 100).toFixed(2).replace('.', ',');
const normal = t => String(t || '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
const hoje = () => new Date().toLocaleDateString('sv');

// Pedido do 2Kclick (formato da API v1) → formato único dos pedidos online.
function normalizar(o) {
 const e = o.entrega || {}, v = o.valores || {};
 const opcoes = i => [i.tamanho, i.cor, i.tamanhoGrade ? 'Tam. ' + i.tamanhoGrade : '',
  ...(i.opcoes || []).map(x => `${x.fracao ? (FRACAO[x.fracao] || x.fracao) : '1x'} ${x.nome}${x.preco ? ` (+${reais(x.preco)})` : ''}`)].filter(Boolean);
 return {
  idExterno:String(o.numero), numero:String(o.numero), tipo:o.tipo === 'retirada' ? 'retirada' : o.tipo === 'mesa' ? 'local' : 'entrega', criadoEm:o.criado, agendadoPara:o.agendado || '',
  cliente:{nome:o.cliente?.nome || '', fone:o.cliente?.whatsapp || '', doc:o.cliente?.documento || ''},
  endereco:{rua:e.endereco || '', numero:'', bairro:e.bairro || '', cidade:e.cidade || '', uf:'', cep:'', complemento:'', referencia:'', texto:[e.endereco, e.bairro].filter(Boolean).join(' - ')},
  itens:(o.itens || []).map(i => ({nome:i.nome, qtd:Number(i.quantidade) || 1, unit:i.unitario, total:i.total, obs:i.observacao || '', codigo:i.codigo || '', opcoes:opcoes(i)})),
  pagamentos:[{forma:o.pagamento?.forma || '', valor:v.total || 0, online:false, troco:o.pagamento?.trocoPara || 0}],
  subtotal:v.produtos || 0, taxaEntrega:v.taxaEntrega || 0, desconto:v.desconto || 0, total:v.total || 0,
  obs:[o.mesa ? `${o.mesa.tipo === 'comanda' ? 'Comanda' : 'Mesa'} ${o.mesa.numero} (já pré-fechada: lance na conta ou reabra)` : '', o.observacao, v.cupom ? 'Cupom ' + v.cupom : '', v.fidelidade ? 'Desconto da fidelidade' : '', o.agendado ? 'Agendado' : ''].filter(Boolean).join(' · '),
  acompanhamento:o.acompanhamento || '', entregador:e.entregador || '', bruto:o
 };
}

// Preço de venda e disponibilidade de um produto da 2kStore (mesma regra da retaguarda: oferta vigente vale).
function precoDe(p) {
 const of = Number(p.precoOferta) > 0 && (!p.ofertaIni || p.ofertaIni <= hoje()) && (!p.ofertaFim || p.ofertaFim >= hoje());
 return Math.round(Number(of ? p.precoOferta : (p.precoVarejo ?? p.venda)) || 0);
}
function disponivelDe(p, cfg) {
 if (p.ativo === false || p.canais?.delivery === false) return false;
 if (cfg.estoqueZeradoIndisponivel && !(Number(p.estoque) > 0)) return false;
 return true;
}

function criar(cfg, ctx) {
 const estado = {ativo:false, ultimo:'', erro:'', falhas:0, eventos:0, produtosEnviados:0, naoVinculados:0};
 const E = abrir(path.join(ctx.pasta, '2kclick.json'), {cursor:0, remoto:{}});
 let tm = null, tmProd = null;
 const pendentes = new Set();
 const base = () => String(cfg.baseUrl || '').trim().replace(/\/+$/, '');

 async function chamar(metodo, caminho, corpo) {
  if (!base()) throw new Error('Informe o endereço do 2Kclick (ex.: https://pedidos.kinfor.com.br).');
  if (!String(cfg.chave || '').startsWith('kc_')) throw new Error('Informe a chave da API do 2Kclick (começa com kc_). Crie em 2Kclick › Painel › Integrações.');
  const r = await pedir(metodo, base() + '/api/v1' + caminho, {corpo, cabecalhos:{Authorization:'Bearer ' + cfg.chave}, tempoMs:20000});
  if (r.status === 401) throw new Error('O 2Kclick recusou a chave (errada ou revogada). Crie outra em 2Kclick › Painel › Integrações.');
  if (r.status === 403) throw new Error('A chave do 2Kclick não tem permissão: ' + (r.json?.erro || 'confira as permissões da chave.'));
  if (r.status === 429) throw new Error('O 2Kclick pediu para esperar (limite de chamadas). Aumente o intervalo.');
  return r;
 }
 const erroDe = (r, o) => new Error(`2Kclick: ${o} (HTTP ${r.status}${r.json?.erro ? ': ' + r.json.erro : ''}).`);

 // ---------- pedidos ----------
 // ---------- pedido da mesa (autoatendimento) → conta da mesa ----------
 if (!E.dados.mesas) E.dados.mesas = {};
 const agora = () => new Date().toISOString();
 const produtoDe = i => { const ps = ctx.central.lista('produtos').filter(p => p.ativo !== false), c = String(i.codigo || '').trim();
  return (c && ps.find(p => String(p.codigo) === c || String(p.codigoExterno || '') === c || String(p.barras || '') === c)) || ps.find(p => normal(p.descricao) === normal(i.nome)) || null; };
 function lancarNaMesa(o) {
  const ja = E.dados.mesas[o.numero]; if (ja) return ja;
  const tipo = o.mesa.tipo === 'comanda' ? 'comanda' : 'mesa', numero = String(o.mesa.numero), lote = [], t = agora();
  let c = ctx.central.lista('contas').filter(x => x.tipo === tipo && String(x.numero) === numero && x.status === 'aberta').sort((a, b) => String(a.abertaEm).localeCompare(String(b.abertaEm)))[0];
  if (c?.preFechada) return null; // conta já pré-fechada: vai para a tela de pedidos com alerta (alguém da loja decide)
  if (!c) { c = {id:`${tipo}-${numero}-${Date.now().toString(36)}`, tipo, numero, nome:String(o.cliente?.nome || '').slice(0, 40), status:'aberta', abertaEm:t, atendente:'Autoatendimento', origem:'autoatendimento', autoatendimento:true, semTaxaServico:!(Number(o.taxaServico) > 0), criadoEm:t, atualizadoEm:t, versao:1}; lote.push({uid:`kc-${o.numero}-c`, tabela:'contas', id:c.id, op:'salvar', reg:c, em:t}); }
  else if (!c.autoatendimento) lote.push({uid:`kc-${o.numero}-c`, tabela:'contas', id:c.id, op:'salvar', reg:{...c, autoatendimento:true, atualizadoEm:t, versao:(c.versao || 1) + 1}, em:t});
  const semVinculo = [];
  (o.itens || []).forEach((i, n) => { const p = produtoDe(i); if (!p) semVinculo.push(i.nome);
   const sub = [i.tamanho, i.cor, i.tamanhoGrade ? 'Tam. ' + i.tamanhoGrade : '', ...(i.opcoes || []).map(x => `${x.fracao ? (FRACAO[x.fracao] || x.fracao) : '1x'} ${x.nome}`)].filter(Boolean);
   const id = `${c.id}-kc${o.numero}-${n}`;
   lote.push({uid:id, tabela:'contaItens', id, op:'salvar', em:t, reg:{id, contaId:c.id, produtoId:p?.id || '', codigo:p?.codigo || i.codigo || '', descricao:p?.descricao || i.nome, categoriaId:p?.categoriaId || '', qtd:Number(i.quantidade) || 1,
    preco:Math.round(Number(i.unitario) || 0), obs:[i.observacao, o.observacao].filter(Boolean).join(' · ').slice(0, 80), sub, atendente:'Autoatendimento' + (o.cliente?.nome ? ' · ' + o.cliente.nome : ''), em:t, cancelado:false, origem:'2kclick',
    pedido2kclick:o.numero, criadoEm:t, atualizadoEm:t, versao:1}}); });
  ctx.central.enviar('2KCLICK', lote);
  E.dados.mesas[o.numero] = {contaId:c.id, em:t, status:'preparo', semVinculo}; E.gravar();
  log.info('2kclick', `pedido ${o.numero}: ${(o.itens || []).length} item(ns) na ${tipo} ${numero}${semVinculo.length ? ' (sem vínculo: ' + semVinculo.join(', ') + ')' : ''}`);
  return E.dados.mesas[o.numero];
 }
 // Produção terminou (todos os setores) ou o garçom serviu: avisa o 2Kclick dos pedidos dessa conta.
 async function mesaStatus(contaId, alvo) {
  for (const [numero, m] of Object.entries(E.dados.mesas)) {
   if (m.contaId !== contaId || ['entregue', 'cancelado'].includes(m.status)) continue;
   const c = CAMINHO.mesa, passos = c.slice(c.indexOf(m.status) + 1, c.indexOf(alvo) + 1);
   for (const st of passos) { const r = await chamar('POST', `/pedidos/${numero}/status`, {status:st}); if (r.status >= 300 && r.status !== 409) throw erroDe(r, `não aceitou "${st}"`); m.status = st; E.dados.remoto[numero] = st; }
   E.gravar();
  }
 }
 async function receber(o) {
  if (o.tipo === 'mesa' && o.mesa && !['cancelado'].includes(o.status)) {
   const m = lancarNaMesa(o);
   if (m) { E.dados.remoto[String(o.numero)] = o.status;
    if (!o.integracao?.confirmado) { const r = await chamar('POST', `/pedidos/${o.numero}/confirmar`, {codigoExterno:m.contaId}); if (r.status >= 300 && r.status !== 409) throw erroDe(r, `confirmação do pedido ${o.numero} falhou`); }
    if (o.status === 'novo') { const r = await chamar('POST', `/pedidos/${o.numero}/status`, {status:'preparo'}); if (r.status < 300) { m.status = 'preparo'; E.gravar(); } }
    return; }
  }
  const p = normalizar(o), st = LOCAL[o.status] || 'novo';
  let local = ctx.pedidos.achar('2kclick', p.idExterno);
  if (!local) local = ctx.pedidos.registrar({...p, canal:'2kclick', status:st}).pedido;
  else if (local.status !== st) ctx.pedidos.status('2kclick', p.idExterno, st, '2Kclick');
  if (st === 'cancelado' && o.motivoCancelamento) ctx.pedidos.alerta('2kclick', p.idExterno, 'Cancelado no 2Kclick: ' + o.motivoCancelamento);
  E.dados.remoto[p.idExterno] = o.status;
  if (!o.integracao?.confirmado) { // avisa o 2Kclick que o pedido chegou aqui (repetir não duplica)
   const r = await chamar('POST', `/pedidos/${o.numero}/confirmar`, {codigoExterno:local.id});
   if (r.status >= 300 && r.status !== 409) throw erroDe(r, `confirmação do pedido ${o.numero} falhou`);
  }
 }
 async function ciclo() {
  for (let voltas = 0; voltas < 20; voltas++) {
   const r = await chamar('GET', `/eventos?desde=${Number(E.dados.cursor) || 0}&limite=100`);
   if (r.status >= 300 || !r.json) throw erroDe(r, 'busca de pedidos falhou');
   for (const o of r.json.pedidos || []) { await receber(o); E.dados.cursor = o.seq; estado.eventos++; E.gravar(); }
   if (!r.json.temMais) break;
  }
 }
 const intervalo = () => Math.max(3, Number(cfg.intervaloS) || 10) * 1000;
 async function volta() {
  if (!estado.ativo) return;
  try { await ciclo(); estado.erro = ''; estado.falhas = 0; estado.ultimo = new Date().toISOString(); }
  catch (e) { estado.erro = e.message; estado.falhas++; if (estado.falhas <= 3 || estado.falhas % 20 === 0) log.erro('2kclick', e.message); }
  if (estado.ativo) tm = setTimeout(volta, Math.min(intervalo() * 2 ** Math.min(estado.falhas, 4), 300000));
 }

 async function acao(pedido, nome, dados = {}) {
  const f = ALVO[nome];
  if (!f) throw new Error(`O 2Kclick não aceita a ação "${nome}".`);
  const alvo = f(pedido);
  if (alvo === null) return nome === 'pronto' ? 'pronto' : null;
  const atual = E.dados.remoto[pedido.idExterno] || 'novo';
  if (atual === alvo) return LOCAL[alvo];
  let passos = [alvo];
  if (alvo !== 'cancelado') { const c = CAMINHO[pedido.tipo === 'retirada' ? 'retirada' : 'entrega'], i = c.indexOf(atual), j = c.indexOf(alvo); if (i >= 0 && j > i) passos = c.slice(i + 1, j + 1); }
  for (const st of passos) {
   const r = await chamar('POST', `/pedidos/${encodeURIComponent(pedido.idExterno)}/status`, {status:st, ...(st === 'cancelado' ? {motivo:dados.motivo || 'Cancelado pela loja'} : {})});
   if (r.status >= 300) throw erroDe(r, `não aceitou "${st}"`);
   E.dados.remoto[pedido.idExterno] = st; E.gravar();
  }
  return LOCAL[alvo];
 }

 // ---------- produtos → cardápio ----------
 let cacheCardapio = null, cacheEm = 0;
 async function cardapio(forcar) {
  if (!forcar && cacheCardapio && Date.now() - cacheEm < 300000) return cacheCardapio;
  const r = await chamar('GET', '/cardapio');
  if (r.status >= 300 || !r.json) throw erroDe(r, 'leitura do cardápio falhou');
  cacheCardapio = r.json; cacheEm = Date.now();
  return cacheCardapio;
 }
 const itensDoCardapio = c => c.categorias.flatMap(x => x.itens.map(i => ({...i, categoria:x.nome})));
 // Observa as mudanças que chegam à base central (cadastro de produto, venda, entrada de estoque).
 function observar(saidas) {
  if (!estado.ativo || (!cfg.enviarPreco && !cfg.enviarDisponibilidade)) return;
  for (const s of saidas || []) {
   if (s.tabela === 'produtos' && s.op === 'salvar') pendentes.add(s.id);
   if (s.tabela === 'movEstoque' && s.op === 'salvar' && cfg.estoqueZeradoIndisponivel && s.reg?.produtoId) pendentes.add(s.reg.produtoId);
  }
  if (pendentes.size && !tmProd) tmProd = setTimeout(() => { tmProd = null; enviarProdutos().catch(e => { estado.erro = e.message; log.erro('2kclick', 'produtos', e.message); }); }, 2500);
 }
 // Manda ao 2Kclick só o que mudou (preço e/ou disponibilidade), num lote só.
 async function enviarProdutos(todos) {
  const ids = todos ? null : new Set(pendentes); pendentes.clear();
  const c = await cardapio(true), porCodigo = new Map(itensDoCardapio(c).filter(i => i.codigo).map(i => [String(i.codigo), i]));
  const produtos = ctx.central.lista('produtos').filter(p => p.codigo && (!ids || ids.has(p.id)));
  const lote = [];
  for (const p of produtos) {
   const it = porCodigo.get(String(p.codigo));
   if (!it) continue;
   // Compara com o que está no cardápio agora: manda só a diferença.
   const x = {codigo:String(p.codigo)};
   if (cfg.enviarDisponibilidade && disponivelDe(p, cfg) !== it.disponivel) x.disponivel = disponivelDe(p, cfg);
   if (cfg.enviarPreco && !(it.tamanhos || []).length && precoDe(p) > 0 && precoDe(p) !== it.preco) x.preco = precoDe(p);
   if (Object.keys(x).length > 1) lote.push(x);
  }
  estado.naoVinculados = itensDoCardapio(c).filter(i => !i.codigo || !ctx.central.lista('produtos').some(p => String(p.codigo) === String(i.codigo))).length;
  if (!lote.length) return {enviados:0};
  for (let i = 0; i < lote.length; i += 500) {
   const r = await chamar('PATCH', '/cardapio/itens', {itens:lote.slice(i, i + 500), ignorarNaoEncontrados:true});
   if (r.status >= 300) throw erroDe(r, 'atualização do cardápio falhou');
  }
  estado.produtosEnviados += lote.length; cacheCardapio = null;
  log.info('2kclick', `${lote.length} item(ns) do cardápio atualizados (preço/disponibilidade)`);
  return {enviados:lote.length};
 }
 // Vínculo item do cardápio ↔ produto daqui: situação de cada item e sugestão pelo nome.
 async function vinculos() {
  const c = await cardapio(true), ps = ctx.central.lista('produtos').filter(p => p.ativo !== false && p.codigo);
  const porCod = new Map(ps.map(p => [String(p.codigo), p])), porNome = new Map(ps.map(p => [normal(p.descricao), p]));
  return itensDoCardapio(c).map(i => {
   const p = i.codigo ? porCod.get(String(i.codigo)) : null, sug = !p ? porNome.get(normal(i.nome)) : null;
   return {itemId:i.id, nome:i.nome, categoria:i.categoria, codigo:i.codigo || '', vinculado:!!p, produto:p ? {codigo:p.codigo, descricao:p.descricao, preco:precoDe(p)} : null,
    sugestao:sug ? {codigo:sug.codigo, descricao:sug.descricao, preco:precoDe(sug)} : null, precoCardapio:i.preco, tamanhos:(i.tamanhos || []).length};
  });
 }
 async function vincular(itens) {
  if (!Array.isArray(itens) || !itens.length) throw new Error('Escolha pelo menos um item para vincular.');
  const lote = itens.map(x => ({id:String(x.itemId), codigo:String(x.codigo || '')}));
  const r = await chamar('PATCH', '/cardapio/itens', {itens:lote});
  if (r.status >= 300) throw erroDe(r, 'não gravou o vínculo');
  cacheCardapio = null;
  return {vinculados:lote.length};
 }

 return {
  canal:'2kclick', rotulo:'2Kclick', estado,
  iniciar() { if (estado.ativo) return; estado.ativo = true; log.info('2kclick', 'iniciado'); volta(); },
  parar() { estado.ativo = false; clearTimeout(tm); clearTimeout(tmProd); tmProd = null; E.agora(); },
  async testar() {
   const r = await chamar('GET', '/loja');
   if (r.status >= 300) throw erroDe(r, 'não respondeu');
   const falta = ['pedidos.ler', 'pedidos.status'].filter(x => !r.json.chave.escopos.includes(x));
   if (falta.length) throw new Error(`A chave "${r.json.chave.nome}" está sem a permissão ${falta.join(' e ')}. Crie outra chave com essas permissões.`);
   if ((cfg.enviarPreco || cfg.enviarDisponibilidade) && !r.json.chave.escopos.includes('cardapio.escrever')) throw new Error('Para mandar preço e disponibilidade ao 2Kclick, a chave precisa da permissão "Mudar disponibilidade e preço dos itens".');
   await ciclo(); estado.ultimo = new Date().toISOString(); estado.erro = '';
   return `Conectado ao 2Kclick: loja ${r.json.nome} (${r.json.aberta ? 'aberta' : 'fechada'}). Chave "${r.json.chave.nome}". Pedidos sincronizados.`;
  },
  acao, observar, enviarProdutos:() => enviarProdutos(true), vinculos, vincular, mesaStatus, temMesa:contaId => Object.values(E.dados.mesas).some(m => m.contaId === contaId && !['entregue', 'cancelado'].includes(m.status)),
  normalizar
 };
}
module.exports = {criar, normalizar, precoDe, disponivelDe, LOCAL};
