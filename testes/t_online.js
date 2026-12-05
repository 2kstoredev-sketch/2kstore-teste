// Pedidos do iFood/99Food na produção (aceite, preparo, pronto avisado à plataforma, produto não vinculado, cancelamento).
// Precisa: MOCK_PORTA=3939 node servico-2k/mock/mock-plataformas.js  e  SERVICO_PASTA=/tmp/po/srv SERVICO_PORTA=3697 node servico-2k/servico.js
const http = require('http'), fs = require('fs');
const tok = fs.readFileSync('/tmp/po/srv/token.txt', 'utf8').trim();
const req = (port, m, p, c, h = {}) => new Promise(ok => { const d = c ? JSON.stringify(c) : ''; const r = http.request({host:'127.0.0.1', port, path:p, method:m, headers:{'x-token':tok, 'content-type':'application/json', ...h}}, res => { let t = ''; res.on('data', x => t += x); res.on('end', () => { try { ok(JSON.parse(t || '{}')); } catch { ok(t); } }); }); if (d) r.write(d); r.end(); });
const S = (m, p, c) => req(3697, m, p, c), M = (m, p) => req(3939, m, p);
const ch = (tabela, reg) => ({uid:Math.random().toString(36), tabela, id:reg.id, op:'salvar', reg:{...reg, atualizadoEm:new Date().toISOString()}, em:new Date().toISOString()});
const dorme = ms => new Promise(r => setTimeout(r, ms));
const espera = async (fn, ms = 15000) => { const fim = Date.now() + ms; while (Date.now() < fim) { const v = await fn(); if (v) return v; await dorme(500); } return null; };
(async () => {
 await S('POST', '/sync/enviar', {estacao:'CX1', lote:[ch('setores', {id:'s1', nome:'Cozinha', impressora:''}), ch('setores', {id:'s2', nome:'Bar', impressora:''}),
  ch('produtos', {id:'p1', codigo:'101', descricao:'X-Burger', setores:['s1'], precoVarejo:1850}), ch('produtos', {id:'p2', codigo:'102', descricao:'Refrigerante 2L', setores:[], precoVarejo:1200})]});
 const base = {clientId:'c', clientSecret:'ok', merchantId:'M1', intervaloS:1};
 console.log('config', (await S('POST', '/config', {conectores:{ifood:{ativo:true, baseUrl:'http://127.0.0.1:3939/ifood', ...base}, ninenine:{ativo:true, baseUrl:'http://127.0.0.1:3939/od', ...base}}})).ok);
 const {id} = await M('POST', '/_novo?p=ifood');
 const ped = await espera(async () => (await S('GET', '/pedidos')).pedidos.find(p => p.idExterno === id));
 console.log('pedido iFood recebido:', ped?.status);
 await dorme(1500); console.log('antes de aceitar, tickets:', (await S('GET', '/producao/tickets')).tickets.length);
 console.log('aceitar:', (await S('POST', `/pedidos/${encodeURIComponent(ped.id)}/acao`, {acao:'confirmar'})).ok);
 const tks = await espera(async () => { const t = (await S('GET', '/producao/tickets')).tickets; return t.length ? t : null; });
 console.log('tickets:', tks?.map(t => `${t.setorNome} | ${t.origem} | ${t.cliente} | ${t.itens.map(i => i.qtd + 'x ' + i.descricao + ' [' + i.obs + ']').join('; ')}`));
 const t1 = tks[0];
 await S('POST', '/producao/acao', {id:t1.id, acao:'preparar'}); await dorme(800);
 console.log('status após preparar:', (await S('GET', '/pedidos')).pedidos.find(p => p.id === ped.id).status);
 await S('POST', '/producao/acao', {id:t1.id, acao:'pronto'}); await dorme(800);
 console.log('status após pronto:', (await S('GET', '/pedidos')).pedidos.find(p => p.id === ped.id).status);
 const log = await M('GET', '/_log'); console.log('chamadas à plataforma:', log.filter(c => /confirm|startPreparation|readyToPickup/.test(c.p)).map(c => c.p.split('/').pop()));
 // 99Food: produto não cadastrado e cancelamento depois de aceito
 const od = (await M('POST', '/_novo?p=od')).id;
 const p2 = await espera(async () => (await S('GET', '/pedidos')).pedidos.find(p => p.idExterno === od));
 await S('POST', `/pedidos/${encodeURIComponent(p2.id)}/acao`, {acao:'confirmar'});
 const t2 = await espera(async () => (await S('GET', '/producao/tickets')).tickets.find(t => t.origem.startsWith('99Food')));
 console.log('99Food:', t2.setorNome, t2.origem, t2.itens.map(i => i.descricao + ' [' + i.obs + ']'));
 await M('POST', `/_evento?p=od&id=${od}&c=CANCELLED`);
 const c2 = await espera(async () => (await S('GET', '/producao/tickets')).tickets.find(t => t.origem.startsWith('99Food') && t.cancelamento));
 console.log('cancelamento chegou na cozinha:', !!c2, (await S('GET', '/pedidos')).pedidos.find(p => p.id === p2.id).status);
 process.exit(0);
})();
