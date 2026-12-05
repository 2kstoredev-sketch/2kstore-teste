'use strict';
// Mercado Pago Point (maquininha Point Smart/Pro) pela API de Orders: https://api.mercadopago.com/v1/orders (type "point").
// Mesmas ações da ponte TEF (ativo, pagar, confirmar, desfazer, cancelar, pendentes), para o PDV não precisar saber qual é a maquininha.
// O Access Token fica só no ponte-tef.json deste computador; o navegador nunca vê.
const https = require('https'), http = require('http');

function criarAcoesMp(cfg, pend, salvarPend) {
 const mp = {url:'https://api.mercadopago.com', accessToken:'', terminalId:'', esperaMs:180000, intervaloMs:2000, ...(cfg.mp || {})};
 const dorme = ms => new Promise(r => setTimeout(r, ms));
 function pedir(metodo, caminho, corpo, idem) {
  return new Promise((ok, falha) => {
   if (!mp.accessToken) return falha(new Error('Falta o Access Token do Mercado Pago no ponte-tef.json (campo mp.accessToken).'));
   const u = new URL(caminho, mp.url), lib = u.protocol === 'http:' ? http : https, dados = corpo ? JSON.stringify(corpo) : '';
   const req = lib.request(u, {method:metodo, timeout:30000, headers:{'Authorization':'Bearer ' + mp.accessToken, 'Content-Type':'application/json', ...(idem ? {'X-Idempotency-Key':idem} : {}), ...(dados ? {'Content-Length':Buffer.byteLength(dados)} : {})}}, res => {
    let t = ''; res.on('data', d => { t += d; }); res.on('end', () => {
     let j = {}; try { j = t ? JSON.parse(t) : {}; } catch { j = {bruto:t}; }
     if (res.statusCode >= 400) { const det = (j.errors && j.errors[0] && (j.errors[0].message || j.errors[0].code)) || j.message || j.error || ('HTTP ' + res.statusCode); const e = new Error(traduzirErro(res.statusCode, det)); e.status = res.statusCode; return falha(e); }
     ok(j);
    });
   });
   req.on('timeout', () => req.destroy(new Error('O Mercado Pago não respondeu a tempo. Confira a internet deste computador.')));
   req.on('error', e => falha(e.code === 'ENOTFOUND' || e.code === 'ECONNREFUSED' ? new Error('Sem acesso ao Mercado Pago (' + e.code + '). A MP Point precisa de internet neste computador.') : e));
   if (dados) req.write(dados); req.end();
  });
 }
 function traduzirErro(st, det) {
  if (st === 401) return 'Access Token do Mercado Pago inválido ou vencido.';
  if (st === 403) return 'Esta maquininha não pertence à conta do Access Token (confira mp.terminalId). ' + det;
  if (st === 409) return 'A maquininha já tem uma cobrança esperando. Finalize ou cancele na própria Point e tente de novo.';
  return 'Mercado Pago: ' + det;
 }
 const pagamento = o => (o && o.transactions && o.transactions.payments && o.transactions.payments[0]) || {};
 const resumo = (id, o, valor, tipo) => {
  const p = pagamento(o), pm = p.payment_method || {};
  return {id, orderId:o.id, status:o.status, nsu:o.id, autorizacao:p.reference_id || p.id || '', rede:'MERCADO PAGO', tipoCartao:({credit_card:'CREDITO', debit_card:'DEBITO'}[pm.type] || String(tipo || '').toUpperCase()), bandeira:(pm.id || '').toUpperCase(), parcelas:pm.installments || 1, valor, data:new Date().toISOString().slice(0, 10).replace(/-/g, ''), hora:new Date().toTimeString().slice(0, 8).replace(/:/g, ''), comprovante:[]};
 };
 const FINAIS_RUINS = new Set(['canceled', 'failed', 'expired', 'refunded', 'charged_back']);
 async function acompanhar(orderId) {
  const fim = Date.now() + mp.esperaMs; let o;
  while (Date.now() < fim) {
   o = await pedir('GET', '/v1/orders/' + orderId);
   if (o.status === 'processed' || FINAIS_RUINS.has(o.status)) return o;
   await dorme(mp.intervaloMs);
  }
  return o;
 }
 return {
  async ativo() {
   const j = await pedir('GET', '/terminals/v1/list?limit=50&offset=0'), lista = (j.data && j.data.terminals) || j.terminals || [];
   const achou = !mp.terminalId || lista.some(t => t.id === mp.terminalId);
   return {ok:achou, ativo:achou, mensagem:achou ? `Mercado Pago OK (${lista.length} maquininha(s) na conta).` : `A maquininha ${mp.terminalId} não está na conta. Disponíveis: ${lista.map(t => t.id).join(', ') || 'nenhuma'}.`};
  },
  async pagar(b) {
   const valor = Math.round(Number(b.valor)); if (!(valor > 0)) throw new Error('Valor inválido.');
   if (!mp.terminalId) throw new Error('Falta o ID da maquininha no ponte-tef.json (campo mp.terminalId). Use "Testar comunicação" para ver os IDs da conta.');
   const id = String(b.id || Date.now()), tipo = /d[eé]bito/i.test(b.tipo || '') ? 'debit_card' : 'credit_card';
   const corpo = {type:'point', external_reference:id, expiration_time:'PT3M', description:String(b.descricao || 'Venda ' + (b.cupom || id)).slice(0, 60),
    transactions:{payments:[{amount:(valor / 100).toFixed(2)}]},
    config:{point:{terminal_id:mp.terminalId, ...(mp.print_on_terminal ? {print_on_terminal:mp.print_on_terminal} : {})}, payment_method:{default_type:tipo, ...(b.parcelas > 1 && tipo === 'credit_card' ? {default_installments:Number(b.parcelas)} : {})}}};
   const criada = await pedir('POST', '/v1/orders', corpo, id);
   let o = await acompanhar(criada.id);
   if (o.status !== 'processed') {
    if (o.status === 'created') { try { await pedir('POST', `/v1/orders/${o.id}/cancel`, null, 'C' + id); } catch { /* já saiu da fila */ } }
    const msg = o.status === 'at_terminal' ? 'O cliente não concluiu na maquininha a tempo. Cancele a cobrança na própria Point antes de tentar de novo.'
     : o.status === 'created' ? 'A maquininha não pegou a cobrança (está ligada, com internet e na tela inicial?).' : 'Pagamento não aprovado na Point (' + (pagamento(o).status_detail || o.status_detail || o.status) + ').';
    return {ok:false, negada:FINAIS_RUINS.has(o.status), erro:msg, ...resumo(id, o, valor, b.tipo)};
   }
   const x = resumo(id, o, valor, b.tipo); pend[id] = {...x, provedor:'mppoint', em:new Date().toISOString()}; salvarPend();
   return {ok:true, ...x};
  },
  async confirmar(b) { delete pend[b.id]; salvarPend(); return {ok:true}; }, // a Point não tem etapa de confirmação
  async desfazer(b) {
   const p = pend[b.id]; if (!p) return {ok:true, jaResolvida:true};
   await pedir('POST', `/v1/orders/${p.orderId}/refund`, null, 'R' + b.id);
   delete pend[b.id]; salvarPend(); return {ok:true};
  },
  async cancelar(b) { // estorno de venda já concluída: no Mercado Pago o NSU guardado é o ID da order
   const orderId = String(b.nsu || '').trim(); if (!orderId) throw new Error('Informe o NSU (ID da order do Mercado Pago) do comprovante.');
   const o = await pedir('POST', `/v1/orders/${orderId}/refund`, null, 'R' + orderId);
   return {ok:true, ...resumo('C' + Date.now(), {...o, id:orderId}, Math.round(Number(b.valor) || 0), 'cancelamento')};
  },
  async adm() { return {ok:true, comprovante:[], mensagem:'Na Mercado Pago Point, relatórios e fechamento ficam no app/site do Mercado Pago.'}; },
  async pendentes() { return {ok:true, pendentes:Object.values(pend)}; }
 };
}
module.exports = {criarAcoesMp};
