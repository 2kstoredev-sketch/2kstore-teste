'use strict';
// Pedidos normalizados: todo marketplace vira este mesmo formato, e o resto do sistema só conhece este formato.
// Pedido: {id, canal, idExterno, numero, status, tipo(entrega|retirada|local), agendadoPara, cliente{nome,fone,doc},
//   endereco{rua,numero,bairro,cidade,uf,cep,complemento,referencia,texto}, itens[{nome,qtd,unit,total,obs,codigo,opcoes[]}],
//   pagamentos[{forma,valor,online,troco}], subtotal, taxaEntrega, desconto, total, obs, criadoEm, historico[{status,em}], alerta, bruto}
const FLUXO = ['novo', 'confirmado', 'preparo', 'pronto', 'despachado', 'concluido'];
const STATUS = [...FLUXO, 'cancelado'];
function criar(armazem, emitir) {
 const d = armazem.dados;
 if (!d.lista) d.lista = [];
 const agora = () => new Date().toISOString();
 const achar = (canal, idExterno) => d.lista.find(p => p.canal === canal && p.idExterno === String(idExterno));
 function registrar(p) {
  const idExterno = String(p.idExterno), ja = achar(p.canal, idExterno);
  if (ja) { // reenvio do mesmo pedido: só completa o que faltava
   if (!ja.itens?.length && p.itens?.length) { Object.assign(ja, {...p, id:ja.id, status:ja.status, historico:ja.historico}); armazem.gravar(); emitir({tipo:'pedido:atualizado', pedido:ja}); }
   return {pedido:ja, novo:false};
  }
  const n = {itens:[], pagamentos:[], cliente:{}, endereco:{}, subtotal:0, taxaEntrega:0, desconto:0, total:0, ...p, idExterno, id:p.canal + ':' + idExterno, status:p.status || 'novo', criadoEm:p.criadoEm || agora(), recebidoEm:agora()};
  n.historico = [{status:n.status, em:n.recebidoEm}];
  d.lista.push(n); armazem.gravar(); emitir({tipo:'pedido:novo', pedido:n});
  return {pedido:n, novo:true};
 }
 function status(canal, idExterno, novo, nota) {
  const p = achar(canal, idExterno);
  if (!p || !STATUS.includes(novo) || p.status === novo) return p || null;
  if (p.status === 'cancelado' || p.status === 'concluido') return p; // estados finais não voltam
  if (novo !== 'cancelado' && FLUXO.indexOf(novo) < FLUXO.indexOf(p.status)) return p; // não retrocede
  p.status = novo; p.historico.push({status:novo, em:agora(), nota}); if (novo === 'cancelado' || novo === 'concluido') p.alerta = '';
  armazem.gravar(); emitir({tipo:'pedido:status', pedido:p}); return p;
 }
 function alerta(canal, idExterno, texto) { const p = achar(canal, idExterno); if (p) { p.alerta = texto; armazem.gravar(); emitir({tipo:'pedido:atualizado', pedido:p}); } return p; }
 function listar({desde, status: st} = {}) {
  return d.lista.filter(p => (!desde || p.recebidoEm > desde) && (!st || st.split(',').includes(p.status))).sort((a, b) => b.recebidoEm.localeCompare(a.recebidoEm));
 }
 function limpar(dias = 30) { const corte = new Date(Date.now() - dias * 864e5).toISOString(), antes = d.lista.length; d.lista = d.lista.filter(p => p.recebidoEm > corte); if (d.lista.length !== antes) armazem.gravar(); }
 return {registrar, status, alerta, listar, achar, limpar, porId:id => d.lista.find(p => p.id === id)};
}
const cent = v => { const x = typeof v === 'object' && v ? (v.value ?? v.amount ?? v.valor) : v; const n = Number(x); return Number.isFinite(n) ? Math.round(n * 100) : 0; };
module.exports = {criar, cent, STATUS, FLUXO};
