'use strict';
// Mais Delivery: não há documentação pública. Este conector é GENÉRICO e fica pronto para ser ajustado quando soubermos como
// o KStore Service conversa hoje com eles: (a) recebe pedidos por webhook em POST /webhook/maisdelivery, ou
// (b) busca por polling em baseUrl + caminhoPedidos, com o token no cabeçalho informado. Os nomes de campos são procurados em
// variações comuns; o pedido original fica guardado em "bruto" para conferência.
const {pedir} = require('../lib/http');
const {cent} = require('../lib/pedidos');
const log = require('../lib/log');
const pega = (o, ...ks) => { for (const k of ks) { const v = k.split('.').reduce((a, c) => a?.[c], o); if (v !== undefined && v !== null && v !== '') return v; } return ''; };
function normalizar(o) {
 const e = pega(o, 'endereco', 'address', 'enderecoEntrega', 'delivery.address') || {};
 const itens = pega(o, 'itens', 'items', 'produtos') || [];
 const pags = pega(o, 'pagamentos', 'payments', 'formasPagamento') || [];
 const dec = v => typeof v === 'string' ? Number(v.replace(',', '.')) : v;
 const tipo = String(pega(o, 'tipo', 'tipoEntrega', 'type', 'modalidade')).toLowerCase();
 return {
  idExterno:String(pega(o, 'id', 'codigo', 'idPedido', 'numero', 'orderId')), numero:String(pega(o, 'numero', 'displayId', 'codigo', 'id')).slice(-6),
  tipo:/retir|take|balc/.test(tipo) ? 'retirada' : /mesa|local|indoor/.test(tipo) ? 'local' : 'entrega',
  criadoEm:pega(o, 'criadoEm', 'createdAt', 'data', 'dataHora') || undefined,
  cliente:{nome:pega(o, 'cliente.nome', 'cliente.name', 'customer.name', 'nomeCliente'), fone:pega(o, 'cliente.telefone', 'cliente.fone', 'customer.phone', 'telefone'), doc:pega(o, 'cliente.cpf', 'cliente.documento', 'customer.documentNumber')},
  endereco:{rua:pega(e, 'rua', 'logradouro', 'street'), numero:pega(e, 'numero', 'number'), bairro:pega(e, 'bairro', 'district'), cidade:pega(e, 'cidade', 'city'), uf:pega(e, 'uf', 'estado', 'state'), cep:pega(e, 'cep', 'postalCode'), complemento:pega(e, 'complemento', 'complement'), referencia:pega(e, 'referencia', 'reference'), texto:pega(e, 'texto', 'formatado', 'formattedAddress')},
  itens:itens.map(i => { const q = Number(pega(i, 'quantidade', 'qtd', 'quantity')) || 1, u = cent(dec(pega(i, 'valorUnitario', 'preco', 'unitPrice')));
   return {nome:pega(i, 'nome', 'descricao', 'name'), qtd:q, unit:u, total:cent(dec(pega(i, 'valorTotal', 'total', 'totalPrice'))) || u * q, obs:pega(i, 'observacao', 'obs', 'observations'), codigo:String(pega(i, 'codigo', 'externalCode')), opcoes:(pega(i, 'adicionais', 'opcoes', 'options') || []).map(x => `${pega(x, 'quantidade', 'quantity') || 1}x ${pega(x, 'nome', 'name')}`)}; }),
  pagamentos:pags.map(p => ({forma:pega(p, 'forma', 'descricao', 'method', 'nome'), valor:cent(dec(pega(p, 'valor', 'value'))), online:/online|pago|prepaid/i.test(String(pega(p, 'tipo', 'type', 'online'))), troco:cent(dec(pega(p, 'troco', 'changeFor')))})),
  subtotal:cent(dec(pega(o, 'subtotal', 'valorProdutos'))), taxaEntrega:cent(dec(pega(o, 'taxaEntrega', 'taxa_entrega', 'deliveryFee'))), desconto:cent(dec(pega(o, 'desconto', 'discount'))), total:cent(dec(pega(o, 'total', 'valorTotal', 'orderAmount'))),
  obs:pega(o, 'observacao', 'obs', 'notes'), bruto:o
 };
}
const MAPA = {confirmar:'confirmado', preparar:'preparo', pronto:'pronto', despachar:'despachado', cancelar:'cancelado'};
function criar(cfg, ctx) {
 const estado = {ativo:false, ultimo:'', erro:'', falhas:0, eventos:0};
 let tm = null;
 const cab = () => cfg.token ? {[cfg.cabecalhoToken || 'Authorization']:(cfg.cabecalhoToken ? '' : 'Bearer ') + cfg.token} : {};
 function receber(corpo) {
  const lista = Array.isArray(corpo) ? corpo : corpo?.pedidos || corpo?.orders || [corpo];
  let n = 0;
  for (const o of lista.filter(Boolean)) { const p = normalizar(o); if (!p.idExterno) continue; p.canal = 'maisdelivery'; ctx.pedidos.registrar(p); estado.eventos++; n++; }
  estado.ultimo = new Date().toISOString(); return n;
 }
 async function busca() {
  if (!cfg.baseUrl || !cfg.caminhoPedidos) return;
  const r = await pedir('GET', String(cfg.baseUrl).replace(/\/+$/, '') + cfg.caminhoPedidos, {cabecalhos:cab()});
  if (r.status >= 300) throw new Error('Mais Delivery respondeu HTTP ' + r.status + '.');
  if (r.json) receber(r.json);
 }
 async function volta() {
  if (!estado.ativo) return;
  try { await busca(); estado.erro = ''; estado.falhas = 0; estado.ultimo = new Date().toISOString(); }
  catch (e) { estado.erro = e.message; estado.falhas++; if (estado.falhas <= 3) log.erro('maisdelivery', e.message); }
  if (estado.ativo && cfg.caminhoPedidos) tm = setTimeout(volta, Math.min(Math.max(5, Number(cfg.intervaloS) || 30) * 1000 * 2 ** Math.min(estado.falhas, 4), 300000));
 }
 return {
  canal:'maisdelivery', rotulo:'Mais Delivery', estado, webhook:receber,
  iniciar() { if (estado.ativo) return; estado.ativo = true; log.info('maisdelivery', 'iniciado (webhook' + (cfg.caminhoPedidos ? ' + polling' : '') + ')'); volta(); },
  parar() { estado.ativo = false; clearTimeout(tm); },
  async testar() { if (!cfg.caminhoPedidos) return 'Sem endereço de busca: este canal recebe pedidos por webhook em /webhook/maisdelivery.'; await busca(); return 'Busca de pedidos do Mais Delivery respondeu normalmente.'; },
  async acao(pedido, acao, dados) {
   if (!cfg.baseUrl || !cfg.caminhoStatus) { return MAPA[acao] || null; }
   const r = await pedir('POST', String(cfg.baseUrl).replace(/\/+$/, '') + cfg.caminhoStatus.replace('{id}', encodeURIComponent(pedido.idExterno)), {cabecalhos:cab(), corpo:{acao, status:acao, motivo:dados?.motivo}});
   if (r.status >= 300) throw new Error('Mais Delivery recusou "' + acao + '" (HTTP ' + r.status + ').');
   return MAPA[acao] || null;
  }
 };
}
module.exports = {criar, normalizar};
