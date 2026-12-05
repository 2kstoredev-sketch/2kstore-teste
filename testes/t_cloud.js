// Teste da 2Kcloud com dois 2K Service de verdade (base central + ligação com a Cloud), sem internet.
// node testes/t_cloud.js
'use strict';
const http = require('node:http'), fs = require('node:fs'), os = require('node:os'), path = require('node:path'), assert = require('node:assert');
const CALC = require('../js/calculos');
const bd = require('../cloud/servidor/bd'), S = require('../cloud/servidor/servidor');
const silencioso = {info() {}, erro() {}};
let ok = 0; const confere = (c, m) => { assert.ok(c, m); ok++; };
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 't-cloud-'));

async function main() {
 const db = bd.abrir(':memory:');
 S.garantirAdmin(db, 'kinfor@teste.com', 'senha-kinfor-1');
 const srv = http.createServer(S.criarApp(db)); await new Promise(r => srv.listen(0, '127.0.0.1', r));
 const base = 'http://127.0.0.1:' + srv.address().port;
 let cookie = '';
 async function api(m, p, corpo) {
  const r = await fetch(base + p, {method:m, headers:{'content-type':'application/json', 'x-2k':'1', cookie}, body:corpo ? JSON.stringify(corpo) : undefined});
  const sc = r.headers.get('set-cookie'); if (sc) cookie = sc.split(';')[0];
  const j = r.headers.get('content-type')?.includes('json') ? await r.json() : await r.text();
  if (!r.ok) throw new Error(m + ' ' + p + ': ' + (j.erro || j));
  return j;
 }
 await api('POST', '/api/entrar', {email:'kinfor@teste.com', senha:'senha-kinfor-1'});
 const rede = await api('POST', '/api/redes', {nome:'Atacadão das Redes', email:'dono@redes.com', dono:'Dono'});
 confere(rede.senhaDono, 'senha do dono');
 cookie = ''; await api('POST', '/api/entrar', {email:'dono@redes.com', senha:rede.senhaDono});
 const m = await api('POST', '/api/lojas', {nome:'Matriz', matriz:true, cnpj:'36244063000100'});
 const f = await api('POST', '/api/lojas', {nome:'Filial Itaperi', apelido:'Itaperi'});
 confere(m.token.startsWith('2ks_') && f.token, 'tokens');

 // Duas lojas com 2K Service (base central real + ligação com a Cloud).
 function loja(nome, token) {
  const pasta = path.join(tmp, nome); fs.mkdirSync(pasta);
  const central = require('../servico-2k/lib/central').criar(path.join(pasta, 'central'), silencioso); central.carregar(); central.abrirDiario();
  const cloud = require('../servico-2k/lib/cloud').criar({ativo:true, url:base, token, intervaloS:999}, {central, pasta, log:silencioso, versao:'teste'});
  let n = 0; const salvar = (tabela, reg, extra = {}) => central.enviar('caixa1', [{uid:nome + (++n), tabela, id:reg.id, op:'salvar', em:new Date().toISOString(), reg:{...reg, atualizadoEm:new Date().toISOString()}, ...extra}]);
  return {central, cloud, salvar};
 }
 const L1 = loja('matriz', m.token), L2 = loja('itaperi', f.token);
 for (const L of [L1, L2]) {
  L.salvar('categorias', {id:'cat1', nome:'Cama'});
  L.salvar('funcionarios', {id:'f1', nome:'Ana', comissao:2});
  L.salvar('produtos', {id:'p1', codigo:'100', descricao:'COBERTOR MICROFIBRA', categoriaId:'cat1', precoVarejo:1800, custo:900, estoque:50, minimo:10, comissaoPct:0, flags:{comissao:true}}, {inicial:true});
  L.salvar('produtos', {id:'p2', codigo:'200', descricao:'TAPETE VINIL', categoriaId:'cat1', precoVarejo:2748, custo:1200, estoque:5, minimo:10, comissaoPct:5, flags:{comissao:true}}, {inicial:true});
 }
 const venda = (L, id, data, itens, extra = {}) => L.salvar('vendas', {id, numero:Number(id.replace(/\D/g, '')), data, status:'concluida', caixa:'1', caixaSessao:'cx1', operador:'MARIA', vendedorId:'f1', vendedor:'Ana', clienteNome:'JHONNY', clienteDoc:'12345678909',
  total:itens.reduce((s, i) => s + CALC.liquidoItem(i), 0), desconto:0, pagamentos:[{forma:'Dinheiro', valor:itens.reduce((s, i) => s + CALC.liquidoItem(i), 0)}], itens, ...extra});
 // 22h30 em Fortaleza do dia 28 = 01h30 UTC do dia 29: tem que contar no dia 28.
 venda(L1, 'v1', '2026-11-29T01:30:00.000Z', [{produtoId:'p1', codigo:'100', descricao:'COBERTOR MICROFIBRA', qtd:2, preco:1800, desconto:0, custo:900}]);
 venda(L1, 'v2', '2026-11-28T15:00:00.000Z', [{produtoId:'p2', codigo:'200', descricao:'TAPETE VINIL', qtd:1, preco:2748, desconto:248, custo:1200}]);
 venda(L1, 'v3', '2026-11-28T16:00:00.000Z', [{produtoId:'p1', codigo:'100', descricao:'COBERTOR MICROFIBRA', qtd:1, preco:1800, desconto:0, custo:900}], {status:'cancelada'});
 venda(L2, 'v9', '2026-11-28T18:00:00.000Z', [{produtoId:'p1', codigo:'100', descricao:'COBERTOR MICROFIBRA', qtd:3, preco:1800, desconto:0, custo:900}], {clienteNome:'MARIA', clienteDoc:'', vendedor:'Beto', vendedorId:''});
 L1.salvar('caixas', {id:'cx1', data:'2026-11-28T12:00:00.000Z', caixa:'1', operador:'MARIA', aberto:false, abertura:10000, suprimentos:0, sangrias:2000, informado:15600, esperado:15600, diferenca:0, fechadoEm:'2026-11-29T02:00:00.000Z'});
 L1.salvar('notasFiscais', {id:'n1', modelo:65, serie:'1', numero:86, emissao:'2026-11-28T15:00:05.000Z', status:'autorizada', total:2500, chave:'23261165927804000186650010000000861000000086', vendaId:'v2', xml:'<nfeProc><qrCode><![CDATA[https://nfce.sefaz.ce.gov.br/qrcode?p=2326]]></qrCode></nfeProc>'});
 L1.salvar('movEstoque', {id:'m1', produtoId:'p2', qtd:-1, tipo:'venda', data:'2026-11-28T15:00:00.000Z'});

 await L1.cloud.agora(); await L2.cloud.agora();
 confere(L1.cloud.estado.conectado && !L1.cloud.estado.ultimoErro, 'matriz conectada: ' + L1.cloud.estado.ultimoErro);
 const lojas = await api('GET', '/api/lojas');
 confere(lojas.online === 2, 'duas lojas online');

 const q = '?de=2026-11-28&ate=2026-11-28';
 const r = (await api('GET', '/api/rel/resumo' + q)).dados;
 // Matriz: v1 (3600) + v2 (2500) = 6100; Itaperi: 5400. Cancelada fora.
 confere(r.vendas === 3 && r.receita === 11500, `resumo do dia 28 (fuso da loja): ${r.vendas} / ${r.receita}`);
 confere(r.canceladas === 1 && r.valorCanceladas === 1800, 'canceladas');
 const dia29 = (await api('GET', '/api/rel/resumo?de=2026-11-29&ate=2026-11-29')).dados;
 confere(dia29.vendas === 0, 'venda das 22h30 não foi para o dia 29');
 confere(r.lojas.find(x => x.nome === 'Itaperi').total === 5400, 'por loja');

 // Conferência: a loja mandou os totais; a Cloud bateu.
 const conf = (await api('GET', '/api/rel/conferencia?de=2026-11-28&ate=2026-11-28')).dados;
 confere(conf.length === 2 && conf.every(c => c.confere === 1), 'conferência do dia bateu nas duas lojas');
 // Simula perda na Cloud: apaga uma venda só aqui. A próxima conferência pede o dia de novo e a loja reenvia.
 db.prepare("DELETE FROM vendas WHERE id = 'v2'").run();
 L1.salvar('vendas', {id:'v4', numero:4, data:'2026-11-28T19:00:00.000Z', status:'concluida', caixaSessao:'cx1', total:100, operador:'MARIA', pagamentos:[{forma:'Pix', valor:100}], itens:[]});
 await L1.cloud.agora(); // envia v4, conferência acusa diferença e pede o dia
 await L1.cloud.agora(); // loja aplica "reenviar" e manda o dia de novo
 await L1.cloud.agora(); // confirma
 const r2 = (await api('GET', '/api/rel/resumo' + q + '&lojas=' + m.id)).dados;
 confere(r2.receita === 6200 && r2.vendas === 3, 'dia reenviado e corrigido: ' + r2.receita);
 const conf2 = (await api('GET', '/api/rel/conferencia?de=2026-11-28&ate=2026-11-28&lojas=' + m.id)).dados;
 confere(conf2[0].confere === 1, 'conferência voltou a bater');

 // Vendedores e comissão: Ana na matriz: v1 2% de 3600 = 72; v2 produto 5% de 2500 = 125 → 197.
 const vend = (await api('GET', '/api/rel/vendedores' + q)).dados;
 confere(vend.find(x => x.vendedor === 'Ana').comissao === 197, 'comissão: ' + JSON.stringify(vend));
 const cx = (await api('GET', '/api/rel/caixas' + q)).dados;
 confere(cx[0].total === 6200 && cx[0].formas.length === 2 && cx[0].canceladas === 1, 'resumo de caixa');
 const op = (await api('GET', '/api/rel/caixaPorOperador' + q)).dados;
 confere(op[0].operador === 'MARIA' && op[0].sangrias === 2000, 'caixa por operador');
 const cli = (await api('GET', '/api/rel/clientes' + q)).dados;
 confere(cli.find(c => c.doc === '12345678909').total === 6100, 'vendas por cliente');
 const cp = (await api('GET', '/api/rel/clientesDoProduto' + q + '&produto=100')).dados;
 confere(cp.clientes.length === 2 && cp.clientes.some(c => c.nome === 'MARIA'), 'quem comprou o produto 100');
 const abc = (await api('GET', '/api/rel/produtos' + q)).dados;
 confere(abc[0].codigo === '100' && abc[0].classe === 'A', 'curva ABC');
 const est = (await api('GET', '/api/rel/estoque?abaixoMinimo=1')).dados;
 confere(est.lista.some(x => x.codigo === '200' && x.saldo === 4), 'estoque mínimo com saldo vindo do movimento: ' + JSON.stringify(est.lista));
 const notas = (await api('GET', '/api/rel/notas' + q)).dados;
 confere(notas.lista.length === 1 && notas.lista[0].chave.length === 44, 'notas');
 const nota = await api('GET', `/api/notas/${m.id}/n1`);
 confere(nota.nota.qr.startsWith('https://nfce.sefaz.ce.gov.br') && nota.venda.id === 'v2', 'nota com QR e venda');
 const xml = await api('GET', `/api/notas/${m.id}/n1/xml`);
 confere(String(xml).includes('<nfeProc>'), 'baixar XML');
 const vd = await api('GET', `/api/vendas/${m.id}/v1`);
 confere(vd.venda.itens.length === 1, 'venda completa para reimprimir');

 // Reajuste de preço em massa com prévia, aplicação nas lojas e desfazer.
 const pv = await api('POST', '/api/precos/previa', {lojas:[m.id, f.id], codigos:['100'], tipo:'percentual', valor:10, arredondar:'90'});
 confere(pv.lista.length === 2 && pv.lista[0].depois === 1990, 'prévia do reajuste: ' + JSON.stringify(pv.lista[0]));
 const ap = await api('POST', '/api/precos/aplicar', {lojas:[m.id, f.id], codigos:['100'], tipo:'percentual', valor:10, arredondar:'90'});
 await L1.cloud.agora(); await L2.cloud.agora(); await L1.cloud.agora(); await L2.cloud.agora();
 confere(L2.central.lista('produtos').find(p => p.codigo === '100').precoVarejo === 1990, 'preço novo na filial');
 confere(L2.central.lista('produtos').find(p => p.codigo === '100').estoque === 50, 'estoque não mexido pelo reajuste');
 await api('POST', `/api/lotes/${ap.lote}/desfazer`);
 await L2.cloud.agora();
 confere(L2.central.lista('produtos').find(p => p.codigo === '100').precoVarejo === 1800, 'reajuste desfeito');

 // Promoção com data (o caixa respeita sozinho).
 await api('POST', '/api/promocoes', {nome:'Black Friday', inicio:'2026-11-27', fim:'2026-11-30', lojas:[f.id], itens:[{codigo:'200', percentual:20}]});
 await L2.cloud.agora();
 const t2 = L2.central.lista('produtos').find(p => p.codigo === '200');
 confere(t2.precoOferta === 2198 && t2.ofertaFim === '2026-11-30', 'promoção na filial: ' + t2.precoOferta);

 // Transferência: sai da matriz já; entra na filial só ao receber (com diferença registrada).
 const tr = await api('POST', '/api/transferencias', {origem:m.id, destino:f.id, itens:[{codigo:'100', qtd:10}]});
 await L1.cloud.agora(); await L1.cloud.agora();
 confere(L1.central.lista('produtos').find(p => p.codigo === '100').estoque === 40, 'saída na matriz');
 const rec = await api('POST', `/api/transferencias/${tr.id}/receber`, {itens:[{codigo:'100', qtd:9}]});
 confere(rec.divergencias.length === 1, 'divergência no recebimento');
 await L2.cloud.agora(); await L2.cloud.agora();
 confere(L2.central.lista('produtos').find(p => p.codigo === '100').estoque === 59, 'entrada na filial (9)');

 // Produto novo da matriz para a filial (com categoria) e pré-venda caindo no caixa.
 L1.salvar('produtos', {id:'p3', codigo:'300', descricao:'TOALHA SOCIAL', categoriaId:'cat1', precoVarejo:204, custo:100, estoque:30}, {inicial:true});
 await L1.cloud.agora();
 await api('POST', '/api/produtos/enviar', {origem:m.id, lojas:[f.id], codigos:['300']});
 await L2.cloud.agora();
 const nov = L2.central.lista('produtos').find(p => p.codigo === '300');
 confere(nov && nov.precoVarejo === 204 && nov.categoriaId === 'cat1', 'produto da matriz chegou na filial');
 await api('POST', '/api/prevendas', {loja:f.id, itens:[{codigo:'300', qtd:2}], cliente:{nome:'JHONNY'}, vendedorId:'f1'});
 await L2.cloud.agora();
 const pvd = L2.central.lista('vendasSalvas')[0];
 confere(pvd && pvd.total === 408 && pvd.venda.vendedor.nome === 'Ana', 'pré-venda no caixa da filial');
 const cmds = await api('GET', '/api/comandos');
 await L2.cloud.agora(); await L1.cloud.agora();
 confere((await api('GET', '/api/comandos')).comandos.every(c => c.status === 'aplicado'), 'todos os envios aplicados: ' + JSON.stringify(cmds.comandos.filter(c => c.status !== 'aplicado')));

 // Taxas: venda no crédito 3x com taxa e recebimento parcelado → formas com e sem taxa e agenda de recebíveis.
 L1.salvar('vendas', {id:'v5', numero:5, data:'2026-11-28T20:00:00.000Z', status:'concluida', caixaSessao:'cx1', total:30000, operador:'MARIA', itens:[],
  pagamentos:[{forma:'CREDITO', valor:30000, parcelas:3, taxa:1587, recebimentos:[{dia:'2026-12-28', valor:9471}, {dia:'2027-01-27', valor:9471}, {dia:'2027-02-26', valor:9471}]}]});
 await L1.cloud.agora(); await L1.cloud.agora();
 const fm = (await api('GET', '/api/rel/formas' + q + '&lojas=' + m.id)).dados.find(x => x.forma === 'CREDITO');
 confere(fm && fm.taxa === 1587 && fm.liquido === 28413, 'forma com e sem taxa: ' + JSON.stringify(fm));
 const ag = (await api('GET', '/api/rel/recebiveis' + q + '&lojas=' + m.id)).dados.filter(x => x.forma === 'CREDITO');
 confere(ag.length === 3 && ag[2].dia === '2027-02-26', 'agenda de recebíveis com as 3 parcelas');

 // Pedido de NF-e na 2Kcloud: chega à loja pela base central; a loja emite e o resultado volta.
 const ped = await api('POST', '/api/fiscal/solicitar', {loja:m.id, tipo:'nfe', dados:{origem:{tipo:'venda', id:'v1'}, natOp:'VENDA DE MERCADORIA'}});
 await L1.cloud.agora();
 const sol = L1.central.lista('solicitacoesFiscais').find(x => x.id === ped.id);
 confere(sol && sol.status === 'pendente' && sol.dados.origem.id === 'v1', 'pedido de NF-e chegou à loja');
 L1.salvar('solicitacoesFiscais', {...sol, status:'emitida', resultado:'NF-e 87: 100 Autorizado', numero:87});
 L1.salvar('mdfe', {id:'md1', numero:1, status:'autorizado', ufIni:'CE', ufFim:'PB', percurso:[], condutores:[{nome:'JOSE', cpf:'52998224725'}], valorCarga:6100, emitidoEm:'2026-11-28T16:00:00.000Z', ini:'[ide]\nmod=58\nnMDF=1\nUFIni=CE\nUFFim=PB\n[emit]\nxNome=MATRIZ\n[tot]\nqNFe=1', chave:'2326'.padEnd(44, '0')});
 await L1.cloud.agora(); await L1.cloud.agora();
 const pedidos = (await api('GET', '/api/fiscal/docs?tipo=solicitacoes')).lista;
 confere(pedidos.some(x => x.id === ped.id && x.status === 'emitida' && x.numero === 87), 'resultado do pedido voltou à 2Kcloud');
 const mds = (await api('GET', '/api/fiscal/docs?tipo=mdfe&de=2026-11-28&ate=2026-11-28')).lista;
 confere(mds.length === 1 && !mds[0].ini, 'lista de MDF-e (sem os dados brutos)');
 confere((await api('GET', `/api/fiscal/${m.id}/mdfe/md1`)).doc.ini.includes('nMDF=1'), 'MDF-e completo para o DAMDFE');
 await api('POST', '/api/fiscal/solicitar', {loja:m.id, tipo:'mdfe', dados:{notaIds:[]}}).then(() => confere(false, 'mdfe sem notas'), e => confere(/Escolha as NF-e/.test(e.message), 'pedido de MDF-e sem notas é recusado'));

 // Auditoria da loja na Cloud (no dia do fuso da loja), com filtro por assunto.
 L1.salvar('auditoria', {id:'au1', em:'2026-11-29T01:40:00.000Z', categoria:'venda', acao:'Venda cancelada', detalhe:'Venda 9: R$ 10,00', usuario:'MARIA', gravidade:'alta'});
 L1.salvar('auditoria', {id:'au2', em:'2026-11-28T14:00:00.000Z', categoria:'caixa', acao:'Sangria', detalhe:'R$ 50,00', usuario:'MARIA'});
 await L1.cloud.agora();
 const aud = (await api('GET', '/api/rel/auditoria' + q)).dados;
 confere(aud.length === 2 && aud[0].acao === 'Venda cancelada', 'auditoria das lojas na Cloud: ' + aud.length);
 confere((await api('GET', '/api/rel/auditoria' + q + '&categoria=caixa')).dados.length === 1, 'auditoria filtrada por assunto');

 // Usuário de uma loja só não vê a outra nem os relatórios sem permissão.
 const us = await api('POST', '/api/usuarios', {nome:'Gerente Itaperi', email:'ger@redes.com', permissoes:['dashboard', 'vendas'], lojas:[f.id]});
 cookie = ''; await api('POST', '/api/entrar', {email:'ger@redes.com', senha:us.senha});
 const rg = (await api('GET', '/api/rel/resumo' + q)).dados;
 confere(rg.receita === 5400 && rg.lojas.length === 1, 'gerente vê só a loja dele');
 await api('GET', '/api/rel/vendedores' + q).then(() => confere(false, 'sem permissão'), e => confere(/acesso/.test(e.message), 'bloqueio por permissão'));
 await api('GET', `/api/vendas/${m.id}/v1`).then(() => confere(false, 'outra loja'), e => confere(/não encontrada/.test(e.message), 'não abre venda de outra loja'));
 // Token errado da loja.
 const ruim = await fetch(base + '/api/loja/eu', {headers:{authorization:'Bearer 2ks_errado'}});
 confere(ruim.status === 401, 'token inválido recusado');

 srv.close(); L1.central.fechar(); L2.central.fechar();
 console.log(`OK: ${ok} conferências da 2Kcloud (lojas, relatórios iguais à loja, conferência e reenvio, preços, promoção, transferência, produto e pré-venda).`);
}
main().catch(e => { console.error('FALHOU:', e.message); process.exit(1); });
