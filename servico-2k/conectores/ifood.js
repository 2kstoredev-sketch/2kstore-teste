'use strict';
// iFood (Merchant API). Caminhos conforme a documentação pública do portal do desenvolvedor do iFood;
// o app precisa estar homologado pelo iFood e a loja precisa autorizar o acesso.
const {cent} = require('../lib/pedidos');
const {criar} = require('../lib/conector-polling');
const STATUS = {PLC:'novo', CFM:'confirmado', SPS:'preparo', SPE:'preparo', RTP:'pronto', DSP:'despachado', CON:'concluido', CAN:'cancelado'};
const perfil = {
 rotulo:'iFood', base:'https://merchant-api.ifood.com.br',
 token:c => ({caminho:'/authentication/v1.0/oauth/token', form:{grantType:'client_credentials', clientId:c.clientId, clientSecret:c.clientSecret}}),
 lerToken:j => ({token:j.accessToken, expiraS:j.expiresIn}),
 polling:{caminho:'/events/v1.0/events:polling', cabecalhos:c => c.merchantId ? {'x-polling-merchants':c.merchantId} : {}},
 ack:{caminho:'/events/v1.0/events/acknowledgment', corpo:ids => ids.map(id => ({id}))},
 detalhe:id => '/order/v1.0/orders/' + encodeURIComponent(id),
 evento:e => {
  const cod = String(e.code || e.fullCode || '').toUpperCase(), tipo = STATUS[cod] || null;
  return {id:e.id, orderId:e.orderId, tipo, alerta:cod === 'CAR' ? 'O cliente pediu cancelamento' : '', nota:e.fullCode};
 },
 acoes:{
  confirmar:{caminho:id => `/order/v1.0/orders/${id}/confirm`, status:'confirmado'},
  preparar:{caminho:id => `/order/v1.0/orders/${id}/startPreparation`, status:'preparo'},
  pronto:{caminho:id => `/order/v1.0/orders/${id}/readyToPickup`, status:'pronto'},
  despachar:{caminho:id => `/order/v1.0/orders/${id}/dispatch`, status:'despachado'},
  cancelar:{caminho:id => `/order/v1.0/orders/${id}/requestCancellation`, corpo:d => ({reason:d.motivo || 'Cancelado pelo estabelecimento', cancellationCode:d.codigo || '501'}), status:null}
 },
 normalizar(o) {
  const tipoMap = {DELIVERY:'entrega', TAKEOUT:'retirada', INDOOR:'local'}, e = o.delivery?.deliveryAddress || {}, t = o.total || {};
  const metodos = o.payments?.methods || [];
  return {
   idExterno:o.id, numero:String(o.displayId || o.id).slice(-6), tipo:tipoMap[o.orderType] || 'entrega', criadoEm:o.createdAt, agendadoPara:o.orderTiming === 'SCHEDULED' ? (o.schedule?.deliveryDateTimeStart || '') : '',
   cliente:{nome:o.customer?.name || '', fone:[o.customer?.phone?.number, o.customer?.phone?.localizer ? 'cód. ' + o.customer.phone.localizer : ''].filter(Boolean).join(' '), doc:o.customer?.documentNumber || ''},
   endereco:{rua:e.streetName || '', numero:e.streetNumber || '', bairro:e.neighborhood || '', cidade:e.city || '', uf:e.state || '', cep:e.postalCode || '', complemento:e.complement || '', referencia:e.reference || '', texto:e.formattedAddress || ''},
   itens:(o.items || []).map(i => ({nome:i.name, qtd:Number(i.quantity) || 1, unit:cent(i.unitPrice), total:cent(i.totalPrice), obs:i.observations || '', codigo:i.externalCode || '', opcoes:(i.options || []).map(x => `${x.quantity || 1}x ${x.name}`)})),
   pagamentos:metodos.map(m => ({forma:[m.method, m.card?.brand].filter(Boolean).join(' '), valor:cent(m.value), online:String(m.type).toUpperCase() === 'ONLINE', troco:cent(m.cash?.changeFor)})),
   subtotal:cent(t.subTotal), taxaEntrega:cent(t.deliveryFee), desconto:cent(t.benefits), total:cent(t.orderAmount), obs:o.extraInfo || '', bruto:o
  };
 }
};
module.exports = {perfil, criar:(cfg, ctx) => criar(perfil, 'ifood', cfg, ctx)};
