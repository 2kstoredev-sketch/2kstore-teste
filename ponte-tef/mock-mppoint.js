'use strict';
// Mercado Pago de mentira, só para testar a ponte no modo "mppoint" sem conta nem maquininha. NÃO cobra nada.
// Valor terminado em 13 centavos = recusado; terminado em 99 = cliente demora 4 s. Uso: MP_PORTA=3800 node mock-mppoint.js
// No ponte-tef.json de teste: {"modo":"mppoint","mp":{"url":"http://127.0.0.1:3800","accessToken":"TESTE","terminalId":"MOCK_POINT__0001","intervaloMs":300}}
const http = require('http');
const porta = Number(process.env.MP_PORTA || 3800), orders = {}, idem = {};
let seq = 1;
const responde = (res, st, obj) => { res.writeHead(st, {'Content-Type':'application/json'}); res.end(JSON.stringify(obj)); };
http.createServer((req, res) => {
 if (req.headers.authorization !== 'Bearer TESTE') return responde(res, 401, {message:'invalid access token'});
 let corpo = ''; req.on('data', d => { corpo += d; }); req.on('end', () => {
  const u = new URL(req.url, 'http://x'), b = corpo ? JSON.parse(corpo) : {}, k = req.headers['x-idempotency-key'];
  if (req.method === 'GET' && u.pathname === '/terminals/v1/list') return responde(res, 200, {data:{terminals:[{id:'MOCK_POINT__0001', operating_mode:'PDV'}]}});
  if (req.method === 'POST' && u.pathname === '/v1/orders') {
   if (k && idem[k]) return responde(res, 201, orders[idem[k]]);
   if (b.config.point.terminal_id !== 'MOCK_POINT__0001') return responde(res, 403, {errors:[{code:'forbidden_checking_terminal_owner', message:'terminal not owned'}]});
   const id = 'ORD' + String(seq++).padStart(10, '0'), cent = Math.round(Number(b.transactions.payments[0].amount) * 100);
   const o = orders[id] = {id, type:'point', status:'created', external_reference:b.external_reference, config:b.config, transactions:{payments:[{id:'PAY' + id.slice(3), amount:b.transactions.payments[0].amount, status:'created'}]}};
   if (k) idem[k] = id;
   setTimeout(() => { if (o.status === 'created') o.status = 'at_terminal'; }, 200);
   setTimeout(() => {
    if (o.status !== 'at_terminal') return;
    const p = o.transactions.payments[0];
    if (cent % 100 === 13) { o.status = 'failed'; p.status = 'rejected'; p.status_detail = 'insufficient_amount'; }
    else { o.status = 'processed'; p.status = 'processed'; p.reference_id = String(100000 + seq); p.payment_method = {id:'visa', type:b.config.payment_method.default_type, installments:b.config.payment_method.default_installments || 1}; }
   }, cent % 100 === 99 ? 4000 : 800);
   return responde(res, 201, o);
  }
  const m = u.pathname.match(/^\/v1\/orders\/([^/]+)(?:\/(cancel|refund))?$/), o = m && orders[m[1]];
  if (!o) return responde(res, 404, {message:'order not found'});
  if (req.method === 'GET') return responde(res, 200, o);
  if (m[2] === 'cancel') { if (o.status !== 'created') return responde(res, 409, {message:'order cannot be canceled'}); o.status = 'canceled'; return responde(res, 200, o); }
  if (m[2] === 'refund') { if (o.status !== 'processed') return responde(res, 409, {message:'order cannot be refunded'}); o.status = 'refunded'; return responde(res, 201, o); }
  responde(res, 404, {});
 });
}).listen(porta, '127.0.0.1', () => console.log('Mercado Pago MOCK na porta ' + porta));
