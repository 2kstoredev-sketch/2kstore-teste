'use strict';
// Open Delivery (padrão da Abrasel): usado pela 99Food, Keeta e outras plataformas que adotarem o padrão.
// O mesmo conector serve para todas; só muda o endereço (baseUrl) e as credenciais que cada plataforma entrega ao integrador.
const {cent} = require('../lib/pedidos');
const {criar} = require('../lib/conector-polling');
const EVENTOS = {PLACED:'novo', CREATED:'novo', CONFIRMED:'confirmado', PREPARATION_STARTED:'preparo', READY_FOR_PICKUP:'pronto', DISPATCHED:'despachado', CONCLUDED:'concluido', CANCELLED:'cancelado', CANCELED:'cancelado'};
const perfil = {
 rotulo:'Open Delivery', base:'',
 token:c => ({caminho:c.caminhoToken || '/v1/oauth/token', form:{grant_type:'client_credentials', client_id:c.clientId, client_secret:c.clientSecret}}),
 lerToken:j => ({token:j.access_token || j.accessToken, expiraS:j.expires_in || j.expiresIn}),
 polling:{caminho:'/v1/events:polling', cabecalhos:c => c.merchantId ? {'x-polling-merchants':c.merchantId} : {}},
 ack:{caminho:'/v1/events/acknowledgment', corpo:ids => ids.map(id => ({id}))},
 detalhe:id => '/v1/orders/' + encodeURIComponent(id),
 evento:e => {
  const t = String(e.eventType || e.type || e.fullCode || '').toUpperCase();
  return {id:e.id || e.eventId, orderId:e.orderId, tipo:EVENTOS[t] || null, alerta:/CANCELLATION_REQUEST|CANCEL_REQUEST/.test(t) ? 'O cliente pediu cancelamento' : '', nota:t};
 },
 acoes:{
  confirmar:{caminho:id => `/v1/orders/${id}/confirm`, status:'confirmado'},
  preparar:{caminho:id => `/v1/orders/${id}/startPreparation`, status:'preparo'},
  pronto:{caminho:id => `/v1/orders/${id}/readyForPickup`, status:'pronto'},
  despachar:{caminho:id => `/v1/orders/${id}/dispatch`, status:'despachado'},
  cancelar:{caminho:id => `/v1/orders/${id}/requestCancellation`, corpo:d => ({reason:d.motivo || 'Cancelado pelo estabelecimento', code:d.codigo || 'CLOSED'}), status:null}
 },
 normalizar(o) {
  const tipoMap = {DELIVERY:'entrega', TAKEOUT:'retirada', INDOOR:'local'}, e = o.delivery?.deliveryAddress || {}, t = o.total || {};
  const metodos = o.payments?.methods || [];
  return {
   idExterno:o.id, numero:String(o.displayId || o.id).slice(-6), tipo:tipoMap[o.type] || 'entrega', criadoEm:o.createdAt, agendadoPara:o.orderTiming === 'SCHEDULED' ? (o.schedule?.scheduledDateTimeStart || '') : '',
   cliente:{nome:o.customer?.name || '', fone:o.customer?.phone?.number || o.customer?.phone || '', doc:o.customer?.documentNumber || ''},
   endereco:{rua:e.street || e.streetName || '', numero:e.number || e.streetNumber || '', bairro:e.district || e.neighborhood || '', cidade:e.city || '', uf:e.state || '', cep:e.postalCode || '', complemento:e.complement || '', referencia:e.reference || '', texto:e.formattedAddress || ''},
   itens:(o.items || []).map(i => ({nome:i.name, qtd:Number(i.quantity) || 1, unit:cent(i.unitPrice), total:cent(i.totalPrice), obs:i.specialInstructions || i.observations || '', codigo:i.externalCode || '', opcoes:(i.options || []).map(x => `${x.quantity || 1}x ${x.name}`)})),
   pagamentos:metodos.map(m => ({forma:[m.method, m.methodInfo].filter(Boolean).join(' '), valor:cent(m.value), online:String(m.type).toUpperCase() === 'PREPAID', troco:cent(m.changeFor)})),
   subtotal:cent(t.items), taxaEntrega:cent(t.otherFees), desconto:cent(t.discount), total:cent(t.orderAmount), obs:o.extraInfo || o.notes || '', bruto:o
  };
 }
};
module.exports = {perfil, criar:(cfg, ctx, canal = 'ninenine') => criar(perfil, canal, cfg, ctx)};
