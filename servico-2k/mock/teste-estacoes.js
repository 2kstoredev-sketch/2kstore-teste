'use strict';
// Teste de carga da rede de caixas. Simula N caixas vendendo ao mesmo tempo, com rede que cai, envios repetidos e reinício do serviço.
// Uso: node teste-estacoes.js <url> <token> [caixas=25] [vendas=150]   → confere: nenhuma venda perdida/duplicada, números únicos, estoque exato.
const {pedir} = require('../lib/http');
const url = process.argv[2] || 'http://127.0.0.1:3637', token = process.argv[3] || '', N = Number(process.argv[4]) || 25, V = Number(process.argv[5]) || 150;
const H = {'x-token':token};
const post = (c, corpo) => pedir('POST', url + c, {cabecalhos:H, corpo}).then(r => r.json);
const get = c => pedir('GET', url + c, {cabecalhos:H}).then(r => r.json);
const dorme = ms => new Promise(r => setTimeout(r, ms));
let falhasSimuladas = 0, reenviosForcados = 0;
async function caixa(i) {
 const est = 'C' + String(i).padStart(2, '0'), fila = []; let bloco = null, pendente = 0;
 const numero = async () => { if (!bloco || bloco.prox > bloco.ate) { for (;;) { try { const r = await post('/sequencia', {nome:'venda', bloco:50, estacao:est}); bloco = {prox:r.de, ate:r.ate}; break; } catch { await dorme(20); } } } return bloco.prox++; };
 async function despachar() {
  while (fila.length) {
   const lote = fila.slice(0, 40);
   try {
    if (Math.random() < 0.15) { falhasSimuladas++; throw new Error('rede caiu'); }           // rede caiu antes de enviar
    const r = await post('/sync/enviar', {estacao:est, lote});
    if (!r?.ok) throw new Error('recusado');
    if (Math.random() < 0.15) { reenviosForcados++; throw new Error('resposta perdida'); }   // servidor gravou, mas o caixa não soube: vai reenviar o mesmo lote
    fila.splice(0, lote.length);
   } catch { await dorme(10 + Math.random() * 30); }
  }
 }
 for (let v = 0; v < V; v++) {
  const n = await numero(), uidV = `${est}-v${v}`;
  fila.push({uid:uidV, tabela:'vendas', id:uidV, op:'salvar', reg:{id:uidV, numero:n, caixa:est, total:1000 + v, atualizadoEm:new Date().toISOString()}, em:new Date().toISOString()});
  fila.push({uid:uidV + '-m', tabela:'movEstoque', id:uidV + '-m', op:'salvar', reg:{id:uidV + '-m', produtoId:'P1', qtd:-2, atualizadoEm:new Date().toISOString()}, em:new Date().toISOString()});
  if (v % 10 === 9) await despachar();
  await dorme(Math.random() * 3);
 }
 await despachar();
}
(async () => {
 // produto com estoque inicial (como a "carga inicial" de um caixa)
 await post('/sync/enviar', {estacao:'SEED', lote:[{uid:'seed-p1', tabela:'produtos', id:'P1', op:'salvar', inicial:true, reg:{id:'P1', descricao:'Produto teste', estoque:100000, atualizadoEm:new Date().toISOString()}, em:new Date().toISOString()}]});
 const t0 = Date.now();
 await Promise.all(Array.from({length:N}, (_, i) => caixa(i + 1)));
 const seg = (Date.now() - t0) / 1000;
 const snap = await post('/sync/snapshot', {}), pg = async t => { let tudo = [], de = 0; for (;;) { const r = await get(`/sync/snapshot?id=${snap.id}&tabela=${t}&de=${de}`); tudo = tudo.concat(r.registros); if (r.proximo < 0) return tudo; de = r.proximo; } };
 const vendas = await pg('vendas'), prod = (await pg('produtos'))[0];
 const nums = new Set(vendas.map(v => v.numero)), ids = new Set(vendas.map(v => v.id));
 const esperado = N * V, estoqueEsp = 100000 - 2 * esperado;
 const ok = vendas.length === esperado && ids.size === esperado && nums.size === esperado && prod.estoque === estoqueEsp;
 console.log(JSON.stringify({caixas:N, vendasPorCaixa:V, esperado, recebidas:vendas.length, numerosUnicos:nums.size, estoque:prod.estoque, estoqueEsperado:estoqueEsp, falhasSimuladas, reenviosForcados, segundos:seg.toFixed(1), vendasPorSegundo:Math.round(esperado / seg), resultado:ok ? 'OK' : 'FALHOU'}));
 process.exit(ok ? 0 : 1);
})();
