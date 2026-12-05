'use strict';
// Plataformas de mentira para testar o serviço sem credenciais reais: imita iFood (/ifood) e Open Delivery (/od) e o Mais Delivery (/md).
// Uso: node mock-plataformas.js   (porta 3939).  Criar pedido de teste: POST /_novo?p=ifood|od|md   Ver chamadas: GET /_log
const http = require('http');
const porta = Number(process.env.MOCK_PORTA) || 3939;
const fila = {ifood:[], od:[]}, pedidos = {}, chamadas = []; let n = 1000;
const lerCorpo = req => new Promise(ok => { let t = ''; req.on('data', d => t += d); req.on('end', () => ok(t)); });
const json = (res, st, o) => { res.writeHead(st, {'Content-Type':'application/json'}); res.end(o === undefined ? '' : JSON.stringify(o)); };
const pedIfood = id => ({id, displayId:String(id).slice(-4), orderType:'DELIVERY', orderTiming:'IMMEDIATE', createdAt:new Date().toISOString(), customer:{name:'Maria Teste', phone:{number:'85999990000'}, documentNumber:'12345678909'},
 items:[{name:'X-Burger', quantity:2, unitPrice:18.5, totalPrice:37, externalCode:'101', observations:'sem cebola', options:[{name:'Bacon', quantity:1}]}, {name:'Refrigerante 2L', quantity:1, unitPrice:12, totalPrice:12}],
 total:{subTotal:49, deliveryFee:6, benefits:4, orderAmount:51}, payments:{methods:[{method:'CREDIT', type:'ONLINE', value:51, card:{brand:'VISA'}}]},
 delivery:{deliveryAddress:{streetName:'Rua das Flores', streetNumber:'120', neighborhood:'Centro', city:'Fortaleza', state:'CE', postalCode:'60000000', complement:'apto 2', reference:'perto da praça', formattedAddress:'Rua das Flores, 120'}}});
const pedOd = id => ({id, displayId:String(id).slice(-4), type:'DELIVERY', orderTiming:'INSTANT', createdAt:new Date().toISOString(), customer:{name:'João 99', phone:{number:'85988887777'}},
 items:[{name:'Pizza Calabresa', quantity:1, unitPrice:{value:42.9, currency:'BRL'}, totalPrice:{value:42.9, currency:'BRL'}, specialInstructions:'bem assada'}],
 total:{items:{value:42.9}, otherFees:{value:5}, discount:{value:0}, orderAmount:{value:47.9}}, payments:{methods:[{method:'CASH', type:'PENDING', value:47.9, changeFor:50}]},
 delivery:{deliveryAddress:{street:'Av. Brasil', number:'55', district:'Aldeota', city:'Fortaleza', state:'CE', postalCode:'60100000'}}});
http.createServer(async (req, res) => {
 const u = new URL(req.url, 'http://x'), p = u.pathname, corpo = await lerCorpo(req);
 chamadas.push({m:req.method, p, auth:!!req.headers.authorization, corpo:corpo.slice(0, 200), polling:req.headers['x-polling-merchants'] || ''});
 if (p === '/_log') return json(res, 200, chamadas);
 if (p === '/_novo') { const q = u.searchParams.get('p'), id = String(++n);
  if (q === 'ifood') { pedidos['ifood' + id] = pedIfood(id); fila.ifood.push({id:'ev' + id, code:'PLC', fullCode:'PLACED', orderId:id, merchantId:'M1'}); }
  else if (q === 'od') { pedidos['od' + id] = pedOd(id); fila.od.push({id:'ev' + id, eventType:'PLACED', orderId:id}); }
  return json(res, 200, {id}); }
 if (p === '/_evento') { const q = u.searchParams.get('p'), id = u.searchParams.get('id'), c = u.searchParams.get('c'); fila[q].push(q === 'ifood' ? {id:'ev' + (++n), code:c, orderId:id} : {id:'ev' + (++n), eventType:c, orderId:id}); return json(res, 200, {ok:1}); }
 if (p === '/ifood/authentication/v1.0/oauth/token') return /clientSecret=ok/.test(corpo) ? json(res, 200, {accessToken:'tk-ifood', expiresIn:3600}) : json(res, 401, {error:'invalid'});
 if (p === '/od/v1/oauth/token') return /client_secret=ok/.test(corpo) ? json(res, 200, {access_token:'tk-od', expires_in:3600}) : json(res, 401, {error:'invalid'});
 if (p === '/ifood/events/v1.0/events:polling' || p === '/od/v1/events:polling') { const q = p.startsWith('/ifood') ? 'ifood' : 'od'; if (req.headers.authorization !== 'Bearer tk-' + q) return json(res, 401, {}); return fila[q].length ? json(res, 200, fila[q].slice()) : json(res, 204); }
 if (p === '/ifood/events/v1.0/events/acknowledgment' || p === '/od/v1/events/acknowledgment') { const q = p.startsWith('/ifood') ? 'ifood' : 'od', ids = JSON.parse(corpo || '[]').map(x => x.id); fila[q] = fila[q].filter(e => !ids.includes(e.id)); return json(res, 202); }
 let m;
 if ((m = /^\/ifood\/order\/v1\.0\/orders\/(\w+)$/.exec(p))) return pedidos['ifood' + m[1]] ? json(res, 200, pedidos['ifood' + m[1]]) : json(res, 404, {});
 if ((m = /^\/od\/v1\/orders\/(\w+)$/.exec(p))) return pedidos['od' + m[1]] ? json(res, 200, pedidos['od' + m[1]]) : json(res, 404, {});
 if (/^\/(ifood\/order\/v1\.0|od\/v1)\/orders\/\w+\/(confirm|startPreparation|readyToPickup|readyForPickup|dispatch|requestCancellation)$/.test(p)) return json(res, 202);
 if (p === '/md/pedidos') return json(res, 200, [{id:77, tipo:'entrega', cliente:{nome:'Ana MD', telefone:'8599'}, itens:[{nome:'Açaí 500', quantidade:1, valorUnitario:'18,00'}], total:'23,00', taxaEntrega:'5,00', endereco:{logradouro:'Rua A', numero:'1', bairro:'B', cidade:'Fortaleza', uf:'CE'}, pagamentos:[{forma:'Dinheiro', valor:'23,00'}]}]);
 json(res, 404, {erro:'mock: ' + p});
}).listen(porta, '127.0.0.1', () => console.log('Plataformas de mentira em http://127.0.0.1:' + porta));
