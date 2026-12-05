'use strict';
// Pedido da mesa feito no QR Code do 2Kclick → conta da mesa no 2K Service (base central), sem passar pela tela de delivery;
// "pronto" e "servido" voltam ao 2Kclick. Usa um 2Kclick falso (API v1) e uma base central temporária.
// Uso: node testes/t_mesa_servico.js
const http = require('http'), fs = require('fs'), os = require('os'), path = require('path');
const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'mesa-svc-'));
const central = require('../servico-2k/lib/central').criar(path.join(pasta, 'central'), {info() {}, erro() {}, aviso() {}}); central.carregar(); central.abrirDiario();
let erros = 0; const ok = (c, t) => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + t); if (!c) erros++; };
const chamadas = [];
const pedido = {numero:1043, seq:1, criado:new Date().toISOString(), status:'preparo', tipo:'mesa', origem:'mesa', mesa:{tipo:'mesa', numero:'5'}, cliente:{nome:'Ana', whatsapp:'85999990000'},
 itens:[{nome:'Pizza grande', codigo:'500', quantidade:1, unitario:6090, total:6090, opcoes:[{nome:'Calabresa', fracao:0.5}, {nome:'Quatro queijos', fracao:0.5}], observacao:'sem cebola'},
  {nome:'Refri lata', codigo:'', quantidade:2, unitario:600, total:1200}], valores:{produtos:7290, total:7290}, integracao:{confirmado:false}};
const srv = http.createServer((req, res) => { let b = ''; req.on('data', d => b += d); req.on('end', () => { chamadas.push(req.method + ' ' + req.url + (b ? ' ' + b : ''));
 res.setHeader('Content-Type', 'application/json');
 if (req.url.startsWith('/api/v1/eventos')) return res.end(JSON.stringify({pedidos:req.url.includes('desde=0') ? [pedido] : [], temMais:false}));
 res.end('{"ok":true}'); }); });
srv.listen(0, async () => {
 const t = new Date().toISOString();
 central.enviar('RETAGUARDA', [{uid:'p1', tabela:'produtos', id:'P500', op:'salvar', em:t, reg:{id:'P500', codigo:'500', descricao:'PIZZA GRANDE', ativo:true, setores:['S1'], atualizadoEm:t}},
  {uid:'p2', tabela:'produtos', id:'P600', op:'salvar', em:t, reg:{id:'P600', codigo:'600', descricao:'REFRI LATA', ativo:true, atualizadoEm:t}}]);
 const registrados = [];
 const ctx = {pasta, central, emitir() {}, pedidos:{achar() { return null; }, registrar(p) { registrados.push(p); return {pedido:{...p, id:'x'}}; }, status() {}, alerta() {}}};
 const c = require('../servico-2k/conectores/2kclick').criar({ativo:true, baseUrl:`http://127.0.0.1:${srv.address().port}`, chave:'kc_teste', intervaloS:60, enviarPreco:false, enviarDisponibilidade:false}, ctx);
 try {
  // o ciclo de eventos roda dentro do testar()
  await c.testar().catch(() => {}); // /loja não devolve escopos aqui: o ciclo já rodou antes? garante rodando o ciclo de novo abaixo
  const conta = central.lista('contas').find(x => x.tipo === 'mesa' && String(x.numero) === '5' && x.status === 'aberta');
  if (!conta) { // testar() parou antes do ciclo (resposta /loja de mentira): roda o ciclo pelo caminho normal
   c.iniciar(); await new Promise(r => setTimeout(r, 600)); c.parar();
  }
  const cc = central.lista('contas').find(x => x.tipo === 'mesa' && String(x.numero) === '5' && x.status === 'aberta');
  ok(cc && cc.autoatendimento && cc.origem === 'autoatendimento', 'conta da Mesa 5 aberta como autoatendimento');
  const its = central.lista('contaItens').filter(i => i.contaId === cc?.id);
  ok(its.length === 2 && its[0].produtoId === 'P500' && its[0].preco === 6090 && its[0].sub.join(',').includes('Calabresa') && its[0].obs === 'sem cebola', 'itens na conta com o produto vinculado, preço do 2Kclick, sabores e observação');
  ok(its[1].produtoId === 'P600', 'item sem código ligado pelo nome do produto');
  ok(!registrados.length, 'não foi para a tela de delivery');
  ok(chamadas.some(x => x.startsWith('POST /api/v1/pedidos/1043/confirmar')), 'pedido confirmado no 2Kclick');
  ok(c.temMesa(cc.id), 'conta lembra o pedido do 2Kclick');
  await c.mesaStatus(cc.id, 'pronto');
  ok(chamadas.some(x => x.includes('/pedidos/1043/status') && x.includes('"pronto"')), 'produção pronta → 2Kclick "pronto" (cliente recebe no WhatsApp)');
  await c.mesaStatus(cc.id, 'entregue');
  ok(chamadas.some(x => x.includes('/pedidos/1043/status') && x.includes('"entregue"')) && !c.temMesa(cc.id), 'garçom serviu → 2Kclick "servido"');
  // de novo o mesmo pedido: não duplica
  c.iniciar(); await new Promise(r => setTimeout(r, 300)); c.parar();
  ok(central.lista('contaItens').filter(i => i.contaId === cc.id).length === 2, 'mesmo pedido de novo não duplica os itens');
 } catch (e) { console.error(e); erros++; }
 srv.close(); console.log(erros ? `\n${erros} falha(s)` : '\nOK: pedido da mesa pelo QR entra na conta e o status volta ao 2Kclick.'); process.exit(erros ? 1 : 0);
});
