'use strict';
// Histórico de vendas do sistema antigo (KStore .FDB ou backup do RP Food/Le Chef), guardado no SERVIDOR da loja.
// É grande demais para ir aos caixas (centenas de milhares de itens), então fica fora da sincronização: um arquivo por origem,
// uma venda por linha (ordenadas por data), mais um resumo pronto (por mês, forma de pagamento, produto, cliente, hora).
// A retaguarda consulta sob demanda (lista filtrada e paginada, compras de um cliente, resumo).
const fs = require('fs'), path = require('path'), readline = require('readline');
const {LeitorFdb} = require('../../js/leitor-fdb.js'), {LeitorPgDump} = require('../../js/leitor-pgdump.js');

const txt = v => (v === null || v === undefined ? '' : String(v).trim());
const num = v => { const n = Number(v); return Number.isFinite(n) ? n : 0; };
const cent = v => Math.round(num(v) * 100);
const soDig = v => txt(v).replace(/\D/g, '');
const slug = s => txt(s).normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^A-Za-z0-9]+/g, '-').replace(/^-|-$/g, '').toLowerCase().slice(0, 40) || 'origem';
// Leituras longas cedem a vez de tempos em tempos, para o serviço continuar respondendo aos caixas durante a importação.
let contaPausa = 0; const pausa = () => (++contaPausa % 4000 === 0 ? new Promise(ok => setImmediate(ok)) : null);
const norm = s => txt(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

// ---------- leitura do sistema antigo ----------
// Cada leitor devolve {sistema, loja, vendas:[{k, numero, caixa, data, hora, status, tipo, mesa, cliente:{codigo,nome,doc}, vendedor,
//  subtotal, desconto, acrescimo, total, nfce, itens:[[codigo, descricao, qtd, preco(cent), total(cent), cancelado]], pag:[[forma, valor(cent)]]}], outros}
async function lerKStore(blob, prog) {
 const tabs = ['TRANSACAO', 'ITEM_VENDA', 'FINALIZACAO', 'CLIENTE', 'FUNCIONARIO', 'LOJA'];
 const L = await new LeitorFdb(blob, p => prog(p * 0.5), {tabelas:tabs, exigir:'TRANSACAO'}).abrir();
 const loja = [...L.linhasDe('LOJA', ['NOME_RAZAO_SOCIAL', 'NOME_FANTASIA', 'CPF_CNPJ'])][0] || {};
 const clis = new Map(); for (const c of L.linhasDe('CLIENTE', ['ID', 'NOME_RAZAO_SOCIAL', 'CPF_CNPJ'])) clis.set(c.ID, {codigo:txt(c.ID), nome:txt(c.NOME_RAZAO_SOCIAL), doc:soDig(c.CPF_CNPJ)});
 const funcs = new Map(); for (const f of L.linhasDe('FUNCIONARIO', ['ID', 'NOME'])) funcs.set(f.ID, txt(f.NOME));
 const vendas = new Map(); let outros = 0;
 // TIPO_TRANSACAO_ID: 1 = venda, 3 = venda cancelada; 4 a 7 são movimentos de caixa (sangria, abertura, fechamento...), que não são venda.
 for (const t of L.linhasDe('TRANSACAO', ['SEQUENCIAL', 'CAIXA_ID', 'DATA', 'HORA', 'FUNCIONARIO_ID', 'VENDEDOR_ID', 'CLIENTE_ID', 'NOME_CONSUMIDOR', 'CPF_CNPJ_CONSUMIDOR', 'DESCONTO', 'ACRESCIMO', 'SUBTOTAL', 'TOTAL', 'TIPO_TRANSACAO_ID', 'NUMERO_NFCE', 'SERIE_NFCE', 'DATA_SISTEMA', 'HORA_SISTEMA'])) {
  await pausa(); const tipo = t.TIPO_TRANSACAO_ID; if (tipo !== 1 && tipo !== 3) { outros++; continue; }
  const cl = clis.get(t.CLIENTE_ID), k = t.CAIXA_ID + ':' + t.SEQUENCIAL;
  vendas.set(k, {k, numero:txt(t.SEQUENCIAL), caixa:txt(t.CAIXA_ID), data:txt(t.DATA || t.DATA_SISTEMA).slice(0, 10), hora:txt(t.HORA || t.HORA_SISTEMA).slice(0, 8), status:tipo === 1 ? 'concluida' : 'cancelada', tipo:'', mesa:'',
   cliente:cl ? cl : (txt(t.NOME_CONSUMIDOR) || soDig(t.CPF_CNPJ_CONSUMIDOR) ? {codigo:'', nome:txt(t.NOME_CONSUMIDOR), doc:soDig(t.CPF_CNPJ_CONSUMIDOR)} : null),
   vendedor:funcs.get(t.VENDEDOR_ID) || funcs.get(t.FUNCIONARIO_ID) || '', subtotal:cent(t.SUBTOTAL), desconto:cent(t.DESCONTO), acrescimo:cent(t.ACRESCIMO), total:cent(t.TOTAL), nfce:t.NUMERO_NFCE ? `${txt(t.SERIE_NFCE)}-${txt(t.NUMERO_NFCE)}` : '', itens:[], pag:[]});
 }
 L.soltar('TRANSACAO'); prog(0.6);
 for (const f of L.linhasDe('FINALIZACAO', ['CAIXA_ID', 'SEQUENCIAL', 'FINALIZADORA', 'TOTAL'])) { await pausa(); const v = vendas.get(f.CAIXA_ID + ':' + f.SEQUENCIAL); if (v) v.pag.push([txt(f.FINALIZADORA) || 'Outra', cent(f.TOTAL)]); }
 L.soltar('FINALIZACAO'); prog(0.7);
 for (const i of L.linhasDe('ITEM_VENDA', ['CAIXA_ID', 'SEQUENCIAL', 'PRODUTO_ID', 'DESCRICAO', 'QUANTIDADE', 'PRECO', 'TOTAL', 'STATUS'])) {
  await pausa(); const v = vendas.get(i.CAIXA_ID + ':' + i.SEQUENCIAL); if (v) v.itens.push([txt(i.PRODUTO_ID), txt(i.DESCRICAO), num(i.QUANTIDADE), cent(i.PRECO), cent(i.TOTAL), i.STATUS === false ? 1 : 0]);
 }
 L.soltar('ITEM_VENDA'); prog(0.85);
 return {sistema:'KStore', loja:{nome:txt(loja.NOME_FANTASIA) && txt(loja.NOME_FANTASIA) !== 'A DEFINIR' ? txt(loja.NOME_FANTASIA) : txt(loja.NOME_RAZAO_SOCIAL), doc:soDig(loja.CPF_CNPJ)}, vendas:[...vendas.values()], outros};
}
async function lerRP(blob, prog) {
 const L = await new LeitorPgDump(blob, p => prog(p * 0.5), ['empresas', 'materiais', 'clientes', 'formapgto', 'usuarios', 'venda', 'vendaitem', 'encerravenda']).abrir();
 if (!L.tem('venda') || !L.tem('materiais')) throw Object.assign(new Error('Este backup do PostgreSQL não é do RP Food/Le Chef.'), {operacao:true});
 const emp = L.tabela('empresas')[0] || {};
 const mats = new Map(); for (const m of L.tabela('materiais')) mats.set(m.mat_001, {codigo:txt(m.mat_004) || txt(m.mat_001), desc:txt(m.mat_003)});
 const clis = new Map(); for (const c of L.tabela('clientes')) clis.set(c.cli_001, {codigo:txt(c.cli_001), nome:txt(c.cli_002), doc:soDig(c.cli_004)});
 const formas = new Map(); for (const f of L.tabela('formapgto')) formas.set(f.for_001, txt(f.for_002));
 const TIPO = {M:'mesa', C:'comanda', D:'delivery', B:'balcao'};
 const vendas = new Map(); let outros = 0;
 // sit_001 da venda: 1 = concluída, 2 = cancelada; as demais (8, 21...) ainda estavam abertas no backup.
 for (const v of L.tabela('venda')) {
  await pausa(); if (v.sit_001 !== '1' && v.sit_001 !== '2') { outros++; continue; }
  const quando = txt(v.dat_001_2 || v.ven_004 || v.dat_001_1), cl = v.cli_001 && v.cli_001 !== '0' ? clis.get(v.cli_001) : null;
  vendas.set(v.ven_001, {k:txt(v.ven_001), numero:txt(v.numero_cupom) || txt(v.ven_001), caixa:txt(v.id_caixa_abertura), data:quando.slice(0, 10), hora:quando.slice(11, 19), status:v.sit_001 === '1' ? 'concluida' : 'cancelada',
   tipo:TIPO[txt(v.ven_024)] || '', mesa:txt(v.ven_025), cliente:cl || (soDig(v.cpf_cliente) ? {codigo:'', nome:'', doc:soDig(v.cpf_cliente)} : null), vendedor:'',
   subtotal:0, desconto:cent(v.ven_007), acrescimo:cent(v.ven_008), total:cent(v.ven_009), nfce:'', itens:[], pag:[]});
 }
 prog(0.65);
 for (const i of L.tabela('vendaitem')) {
  await pausa(); const v = vendas.get(i.ven_001); if (!v) continue;
  const m = mats.get(i.mat_001) || {codigo:txt(i.mat_001), desc:`Produto ${txt(i.mat_001)}`}, tam = i.b_venda_tamanho === 't' && txt(i.tamanho) ? ` (${txt(i.tamanho)})` : '';
  const canc = i.sit_001 === '2' ? 1 : 0, tot = cent(i.ite_005);
  v.itens.push([m.codigo, m.desc + tam, num(i.ite_002), cent(i.ite_003), tot, canc]); if (!canc) v.subtotal += tot;
 }
 prog(0.75);
 for (const e of L.tabela('encerravenda')) { if (e.sit_001 === '2') continue; const v = vendas.get(e.ven_001); if (v) v.pag.push([formas.get(e.for_001) || 'Outra', cent(e.enc_003)]); }
 prog(0.85);
 return {sistema:'RP Food', loja:{nome:txt(emp.emp_003) || txt(emp.emp_002), doc:soDig(emp.emp_004)}, vendas:[...vendas.values()], outros};
}
async function detectar(blob) {
 const u = new Uint8Array(await blob.slice(0, 512).arrayBuffer()), t = (a, b) => Buffer.from(u.subarray(a, b)).toString('latin1');
 if (t(0, 2) === 'PK' || t(0, 5) === 'PGDMP' || t(257, 262) === 'ustar') return 'rp';
 if (u[0] === 1) return 'kstore';
 throw Object.assign(new Error('Arquivo não reconhecido: escolha o banco do KStore (.FDB) ou o backup do RP Food (.zip ou .backup).'), {operacao:true});
}

// ---------- armazenamento e consultas ----------
function criar(pasta, log) {
 const raiz = path.join(pasta, 'historico'); fs.mkdirSync(path.join(raiz, 'entrada'), {recursive:true});
 const estado = {rodando:false, fase:'', pct:0, erro:'', origem:'', arquivo:'', inicio:null, fim:null};
 const dirOrigem = o => path.join(raiz, slug(o));
 const lerJson = (f, padrao) => { try { return JSON.parse(fs.readFileSync(f, 'utf8')); } catch { return padrao; } };
 const origens = () => fs.readdirSync(raiz, {withFileTypes:true}).filter(d => d.isDirectory() && d.name !== 'entrada').map(d => lerJson(path.join(raiz, d.name, 'resumo.json'), null)).filter(Boolean)
  .map(({produtos, clientes, ...r}) => r).sort((a, b) => (b.importadoEm || '').localeCompare(a.importadoEm || ''));

 async function gravar(lido, arquivo) {
  const origem = slug(`${lido.sistema}-${lido.loja.nome || 'loja'}-${lido.loja.doc || ''}`), dir = dirOrigem(origem), tmp = dir + '.tmp';
  fs.rmSync(tmp, {recursive:true, force:true}); fs.mkdirSync(tmp, {recursive:true});
  const vendas = lido.vendas.filter(v => v.data).sort((a, b) => (a.data + a.hora).localeCompare(b.data + b.hora) || a.k.localeCompare(b.k));
  const r = {origem, sistema:lido.sistema, loja:lido.loja, arquivo, importadoEm:new Date().toISOString(), vendas:0, canceladas:0, totalCanceladas:0, faturamento:0, itens:0, de:'', ate:'', movimentosCaixa:lido.outros,
   porMes:{}, porForma:{}, porHora:Array(24).fill(0), porDiaSemana:Array(7).fill(0), porTipo:{}};
  const prods = new Map(), clis = new Map();
  const ws = fs.createWriteStream(path.join(tmp, 'vendas.ndjson'));
  for (const v of vendas) {
   await pausa();
   // "d" primeiro em cada linha: o filtro por período lê só o começo da linha, sem decodificar o JSON.
   const linha = JSON.stringify({d:v.data, h:v.hora, k:v.k, n:v.numero, cx:v.caixa, st:v.status, tp:v.tipo, me:v.mesa, cl:v.cliente, ve:v.vendedor, sub:v.subtotal || v.itens.reduce((s, i) => s + (i[5] ? 0 : i[4]), 0), de:v.desconto, ac:v.acrescimo, t:v.total, nf:v.nfce, it:v.itens, pg:v.pag});
   if (!ws.write(linha + '\n')) await new Promise(ok => ws.once('drain', ok));
   if (v.status !== 'concluida') { r.canceladas++; r.totalCanceladas += v.total; continue; }
   r.vendas++; r.faturamento += v.total; r.de ||= v.data; r.ate = v.data;
   const mes = v.data.slice(0, 7), pm = r.porMes[mes] ??= {vendas:0, total:0}; pm.vendas++; pm.total += v.total;
   const h = Number(v.hora.slice(0, 2)); if (h >= 0 && h < 24) r.porHora[h] += v.total;
   const dw = new Date(v.data + 'T12:00:00').getDay(); if (dw >= 0) r.porDiaSemana[dw] += v.total;
   if (v.tipo) r.porTipo[v.tipo] = (r.porTipo[v.tipo] || 0) + v.total;
   for (const [f, val] of v.pag) r.porForma[f] = (r.porForma[f] || 0) + val;
   for (const [cod, desc, q, , tot, canc] of v.itens) { if (canc) continue; r.itens++; const k = cod || desc, p = prods.get(k) ?? prods.set(k, {codigo:cod, descricao:desc, qtd:0, total:0, vendas:0}).get(k); p.qtd = Math.round((p.qtd + q) * 1000) / 1000; p.total += tot; p.vendas++; }
   if (v.cliente && (v.cliente.codigo || v.cliente.doc || v.cliente.nome)) {
    const k = v.cliente.codigo ? 'c' + v.cliente.codigo : v.cliente.doc ? 'd' + v.cliente.doc : 'n' + norm(v.cliente.nome), c = clis.get(k) ?? clis.set(k, {...v.cliente, vendas:0, total:0, primeira:v.data, ultima:v.data}).get(k);
    c.vendas++; c.total += v.total; c.ultima = v.data;
   }
  }
  await new Promise(ok => ws.end(ok));
  r.produtos = [...prods.values()].sort((a, b) => b.total - a.total);
  r.clientes = [...clis.values()].sort((a, b) => b.total - a.total);
  r.qtdProdutos = r.produtos.length; r.qtdClientes = r.clientes.length; r.ticketMedio = r.vendas ? Math.round(r.faturamento / r.vendas) : 0;
  fs.writeFileSync(path.join(tmp, 'resumo.json'), JSON.stringify(r));
  fs.rmSync(dir, {recursive:true, force:true}); fs.renameSync(tmp, dir); // troca de uma vez: reimportar a mesma loja substitui, sem duplicar
  return r;
 }
 async function importar(arquivoCaminho, nomeOriginal = '') {
  if (estado.rodando) throw Object.assign(new Error('Já tem uma importação de histórico em andamento.'), {operacao:true});
  Object.assign(estado, {rodando:true, fase:'Lendo o banco', pct:0, erro:'', origem:'', arquivo:nomeOriginal || path.basename(arquivoCaminho), inicio:new Date().toISOString(), fim:null});
  try {
   const blob = await fs.openAsBlob(arquivoCaminho), tipo = await detectar(blob), prog = p => { estado.pct = Math.round(p * 100); };
   const lido = tipo === 'rp' ? await lerRP(blob, prog) : await lerKStore(blob, prog);
   estado.fase = 'Gravando o histórico'; estado.pct = 90;
   const r = await gravar(lido, estado.arquivo);
   Object.assign(estado, {fase:'Concluído', pct:100, origem:r.origem});
   log.info('historico', `${r.sistema} ${r.loja.nome}: ${r.vendas} vendas, ${r.itens} itens, de ${r.de} a ${r.ate}`);
   return r;
  } catch (e) { estado.erro = e.message || String(e); estado.fase = 'Erro'; log.erro('historico', estado.erro); throw e; }
  finally { estado.rodando = false; estado.fim = new Date().toISOString(); }
 }
 // Varre o arquivo da origem aplicando os filtros. O período é conferido pelo começo da linha (rápido).
 async function vendas(origem, f = {}) {
  const arq = path.join(dirOrigem(origem), 'vendas.ndjson'); if (!fs.existsSync(arq)) throw Object.assign(new Error('Histórico não encontrado.'), {operacao:true});
  const de = txt(f.de), ate = txt(f.ate), st = txt(f.status), cli = txt(f.cliente), cliN = norm(cli), cliD = soDig(cli), prod = norm(f.produto), num = txt(f.numero), tipo = txt(f.tipo);
  const limite = Math.min(500, Math.max(1, Number(f.limite) || 50)), pagina = Math.max(0, Number(f.pagina) || 0), desc = f.ordem !== 'asc';
  const achadas = []; let total = 0, soma = 0;
  const rl = readline.createInterface({input:fs.createReadStream(arq, {encoding:'utf8'}), crlfDelay:Infinity});
  for await (const l of rl) {
   const d = l.slice(6, 16); if ((de && d < de) || (ate && d > ate)) continue;
   if (prod && !norm(l).includes(prod)) continue; if (cliN && !norm(l).includes(cliN) && !(cliD && l.includes(cliD))) continue;
   const v = JSON.parse(l);
   if (st && v.st !== st) continue; if (num && v.n !== num) continue; if (tipo && v.tp !== tipo) continue;
   if (cli && v.cl) { const ok = v.cl.codigo === cli || (cliD.length >= 11 && v.cl.doc === cliD) || norm(v.cl.nome).includes(cliN); if (!ok) continue; } else if (cli) continue;
   if (prod && !v.it.some(i => norm(i[1]).includes(prod) || norm(i[0]) === prod)) continue;
   total++; if (v.st === 'concluida') soma += v.t; achadas.push(v);
  }
  if (desc) achadas.reverse();
  return {total, soma, pagina, limite, vendas:achadas.slice(pagina * limite, pagina * limite + limite)};
 }
 const resumo = origem => { const r = lerJson(path.join(dirOrigem(origem), 'resumo.json'), null); if (!r) throw Object.assign(new Error('Histórico não encontrado.'), {operacao:true}); return r; };
 function remover(origem) { const d = dirOrigem(origem); if (!fs.existsSync(d)) return false; fs.rmSync(d, {recursive:true, force:true}); return true; }

 // Rotas HTTP (já autenticadas pelo token do serviço).
 function rota(req, res, u, resp) {
  const p = u.pathname, q = Object.fromEntries(u.searchParams);
  const falha = e => resp(res, e.operacao ? 400 : 500, {ok:false, erro:e.message || String(e)});
  if (req.method === 'POST' && p === '/historico/enviar') { // o arquivo vem no corpo; grava em disco e importa em segundo plano
   if (estado.rodando) return resp(res, 409, {ok:false, erro:'Já tem uma importação de histórico em andamento.'});
   const nome = txt(q.nome).replace(/[^\w.\- ]/g, '_').slice(0, 80) || 'banco', dest = path.join(raiz, 'entrada', Date.now().toString(36) + '-' + nome), ws = fs.createWriteStream(dest);
   let tot = 0, ruim = false;
   req.on('data', d => { tot += d.length; if (tot > 12e9) { ruim = true; req.destroy(); ws.destroy(); } else if (!ws.write(d)) { req.pause(); ws.once('drain', () => req.resume()); } });
   req.on('end', () => { if (ruim) return; ws.end(() => {
    resp(res, 200, {ok:true, recebido:tot});
    importar(dest, nome).catch(() => {}).finally(() => { try { fs.unlinkSync(dest); } catch {} });
   }); });
   req.on('close', () => { if (ruim || !req.complete) { ws.destroy(); try { fs.unlinkSync(dest); } catch {} } });
   return true;
  }
  if (req.method === 'POST' && p === '/historico/importar') { // caminho de um arquivo que já está no servidor
   const cam = txt(q.caminho); if (!cam || !fs.existsSync(cam)) { resp(res, 400, {ok:false, erro:'Arquivo não encontrado no servidor: ' + cam}); return true; }
   if (estado.rodando) { resp(res, 409, {ok:false, erro:'Já tem uma importação de histórico em andamento.'}); return true; }
   importar(cam).catch(() => {}); resp(res, 200, {ok:true}); return true;
  }
  if (req.method === 'GET' && p === '/historico/estado') { resp(res, 200, {ok:true, estado}); return true; }
  if (req.method === 'GET' && p === '/historico/origens') { resp(res, 200, {ok:true, origens:origens()}); return true; }
  if (req.method === 'GET' && p === '/historico/resumo') {
   try { const r = resumo(q.origem), n = Math.min(500, Number(q.top) || 50); resp(res, 200, {ok:true, resumo:{...r, produtos:r.produtos.slice(0, n), clientes:r.clientes.slice(0, n)}}); } catch (e) { falha(e); } return true;
  }
  if (req.method === 'GET' && p === '/historico/vendas') { vendas(q.origem, q).then(r => resp(res, 200, {ok:true, ...r}), falha); return true; }
  if (req.method === 'POST' && p === '/historico/remover') { resp(res, 200, {ok:remover(q.origem)}); return true; }
  return false;
 }
 return {estado, importar, vendas, resumo, origens, remover, rota};
}
module.exports = {criar, lerKStore, lerRP, detectar};
