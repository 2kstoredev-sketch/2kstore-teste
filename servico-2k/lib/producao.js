'use strict';
// Produção: separa por setor (Cozinha, Bar, Chapa...) tudo o que é lançado em mesa, comanda e delivery,
// imprime a comanda de produção na impressora do setor e alimenta o KDS (tela da cozinha).
// Funciona no servidor da loja: qualquer caixa, celular de garçom ou retaguarda que lançar item passa por aqui.
const fs = require('fs'), path = require('path'), net = require('net'), os = require('os'), {execFile} = require('child_process');

const ESC = '\x1b', GS = '\x1d';
const semAcento = t => String(t ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/[^\x20-\x7e\n]/g, '');
const qtdTxt = q => (Number.isInteger(Number(q)) ? String(Number(q)) : Number(q).toFixed(3).replace('.', ','));
const hora = iso => new Date(iso).toLocaleTimeString('pt-BR', {hour:'2-digit', minute:'2-digit'});

// Comanda de produção em ESC/POS (texto puro, sem acento para sair certo em qualquer modelo).
// Modelos (por setor): padrao; tabela (QTDE | DESCRIÇÃO, como o KStore); grande (letra dupla, para ler de longe);
// gigante (letra tripla e faixas invertidas, para quem usa óculos ou cozinha movimentada).
const MODELOS_COMANDA = ['padrao', 'tabela', 'grande', 'gigante', 'faixa'];
// Rodapé de toda comanda: quem fez o sistema, a versão e o telefone do suporte.
const rodapeKinfor = () => `2K Service ${process.env.SERVICO_VERSAO || ''} - K'INFOR (85) 98765-3651`.replace('  ', ' ');
function montarComanda(t, colunas = 48, modelo = 'padrao') {
 if (!MODELOS_COMANDA.includes(modelo)) modelo = 'padrao';
 const linha = (c = '-', n = colunas) => c.repeat(n), partes = [];
 const quebra = (txt, larg) => { const out = []; let s = semAcento(txt); while (s.length > larg) { let i = s.lastIndexOf(' ', larg); if (i <= 0) i = larg; out.push(s.slice(0, i)); s = s.slice(i).trimStart(); } if (s) out.push(s); return out; };
 const tam = n => GS + '!' + String.fromCharCode(n), neg = on => ESC + 'E' + (on ? '\x01' : '\x00'), inv = on => GS + 'B' + (on ? '\x01' : '\x00'), al = n => ESC + 'a' + String.fromCharCode(n);
 const dataHora = new Date(t.em).toLocaleString('pt-BR', {timeZone:'America/Fortaleza'}).replace(',', '');
 if (modelo === 'padrao') {
  partes.push(ESC + '@', al(1), tam(0x11), semAcento(t.cancelamento ? '*** CANCELADO ***' : t.setorNome.toUpperCase()) + '\n', tam(0));
  partes.push(tam(0x11), semAcento(t.origem) + '\n', tam(0));
  if (t.cliente) partes.push(semAcento(t.cliente) + '\n');
  partes.push(al(0), `${hora(t.em)}  ${semAcento(t.atendente || '')}`.slice(0, colunas) + (t.reimpressao ? '  (2a via)' : '') + '\n', linha() + '\n');
  for (const i of t.itens) {
   partes.push(tam(0x01));
   for (const l of quebra(`${qtdTxt(i.qtd)} x ${i.descricao}`, Math.floor(colunas))) partes.push(l + '\n');
   partes.push(tam(0));
   for (const x of i.sub || []) for (const l of quebra('   ' + x, colunas)) partes.push(l + '\n');
   if (i.obs) for (const l of quebra('  >> ' + i.obs, colunas)) partes.push(l + '\n');
  }
  partes.push(linha() + '\n', `Ticket ${t.numero}\n`, al(1), rodapeKinfor() + '\n', al(0), '\n\n\n', GS + 'V' + '\x42' + '\x00');
  return Buffer.from(partes.join(''), 'latin1');
 }
 // fator do tamanho dos itens: tabela 1x (negrito, altura dupla), grande e faixa 2x, gigante 3x. Faixa: cada produto numa tarja preta.
 const f = modelo === 'gigante' ? 3 : modelo === 'grande' || modelo === 'faixa' ? 2 : 1, cols = Math.floor(colunas / f), tamItem = modelo === 'gigante' ? 0x22 : modelo === 'grande' || modelo === 'faixa' ? 0x11 : 0x01, tamSub = modelo === 'gigante' ? 0x11 : modelo === 'grande' || modelo === 'faixa' ? 0x01 : 0x00;
 const q = f > 1 ? 2 : 4, desc = cols - q - 1, wSub = tamSub === 0x11 ? 2 : 1, recuo = Math.round((q + 1) * f / wSub), cSub = Math.floor(colunas / wSub) - recuo;
 partes.push(ESC + '@', al(0));
 if (t.cancelamento) partes.push(al(1), inv(1), tam(0x11), neg(1), ' *** CANCELADO *** \n', neg(0), tam(0), inv(0), al(0));
 if (modelo === 'gigante' || modelo === 'faixa') partes.push(al(1), inv(1), tam(0x11), ' ' + semAcento(t.setorNome.toUpperCase()) + ' \n', inv(0), tam(0), al(0));
 partes.push(neg(1), tam(modelo === 'tabela' ? 0x00 : 0x01), semAcento(`${t.numero} - ${t.origem}`).slice(0, colunas) + '\n', tam(0), neg(0));
 partes.push(semAcento(`EMISSAO: ${dataHora}`) + (t.reimpressao ? '  (2a VIA)' : '') + '\n');
 if (t.atendente) partes.push(semAcento('ATENDENTE: ' + t.atendente).slice(0, colunas) + '\n');
 if (t.cliente) partes.push(neg(1), tam(modelo === 'tabela' ? 0x00 : 0x01), semAcento('CLIENTE: ' + t.cliente).slice(0, colunas) + '\n', tam(0), neg(0));
 partes.push(linha('-') + '\n', neg(1), 'QTDE'.padEnd(Math.max(5, (q + 1) * f)) + 'DESCRICAO\n', neg(0), linha('-') + '\n');
 for (const i of t.itens) {
  const ls = quebra(i.descricao, desc), qt = qtdTxt(i.qtd);
  partes.push(neg(1), tam(tamItem));
  ls.forEach((l, k) => partes.push(modelo === 'faixa' ? inv(1) + ((k ? ''.padEnd(q) : qt.padEnd(q)) + ' ' + l).padEnd(cols) + inv(0) + '\n' : (k ? ''.padEnd(q) : qt.padEnd(q)) + ' ' + l + '\n'));
  partes.push(tam(0));
  if (i.sub?.length) { partes.push(tam(tamSub)); for (const x of i.sub) for (const l of quebra(x, cSub)) partes.push(''.padEnd(recuo) + l + '\n'); partes.push(tam(0)); }
  if (i.obs) { partes.push(tam(tamSub)); for (const l of quebra('OBS.: ' + i.obs, cSub - (modelo === 'gigante' ? 2 : 0))) partes.push(''.padEnd(recuo) + (modelo === 'gigante' ? inv(1) + ' ' + l + ' ' + inv(0) : l) + '\n'); partes.push(tam(0)); }
  partes.push(neg(0), ''.padEnd((q + 1) * f) + linha('_', colunas - (q + 1) * f) + '\n');
 }
 partes.push(linha('-') + '\n', semAcento(`SETOR: ${t.setorNome}`) + '\n', ...(t.impressora ? [semAcento(`IMPRESSORA: ${t.impressora}`) + '\n'] : []), `${dataHora}   Ticket ${t.numero}\n`, al(1), rodapeKinfor() + '\n', al(0), '\n\n\n', GS + 'V' + '\x42' + '\x00');
 return Buffer.from(partes.join(''), 'latin1');
}

function criar(central, pasta, emitir, log, publicar = () => {}, ganchos = {}) {
 const arq = path.join(pasta, 'producao.json');
 let dados = {vistos:{}, tickets:[], numero:0, online:{}};
 const novo = !fs.existsSync(arq);
 try { if (!novo) dados = {...dados, ...JSON.parse(fs.readFileSync(arq, 'utf8'))}; } catch (e) { log.erro('producao', 'producao.json ilegível, começando vazio: ' + e.message); }
 let tmrGravar = null;
 const gravar = () => { clearTimeout(tmrGravar); tmrGravar = setTimeout(() => { try { const tmp = arq + '.tmp'; fs.writeFileSync(tmp, JSON.stringify(dados)); fs.renameSync(tmp, arq); } catch (e) { log.erro('producao', 'gravar: ' + e.message); } }, 300); };
 const lista = n => central.lista(n);
 const setorPorId = id => lista('setores').find(s => s.id === id && s.ativo !== false);
 const produto = id => lista('produtos').find(p => p.id === id);
 const avisar = () => emitir({tipo:'producao'});
 const subDe = i => (i.sub || i.adicionais || i.complementos || []).map(a => typeof a === 'string' ? a : `${qtdTxt(a.qtd || 1)}x ${a.descricao || a.nome || ''}`).filter(Boolean);

 // Na primeira vez, tudo o que já existe conta como visto (não reimprime o histórico ao ligar).
 if (novo) {
  for (const i of lista('contaItens')) dados.vistos[i.id] = i.cancelado ? 'c' : 1;
  for (const p of lista('deliveryPedidos')) (p.itens || []).forEach((it, n) => { dados.vistos[chaveDelivery(p, it, n)] = 1; });
  gravar();
 }
 function chaveDelivery(p, it, n) { return `dl:${p.id}:${it.uid || n}:${it.produtoId || it.codigo || ''}`; }

 // ----- agrupamento: itens lançados juntos para o mesmo setor viram um só ticket -----
 const espera = new Map();
 function enfileirar({origemId, origem, cliente, atendente, setor, item, cancelamento = false}) {
  const k = `${origemId}|${setor.id}|${cancelamento ? 'c' : 'n'}`;
  let g = espera.get(k);
  if (!g) { g = {origemId, origem, cliente, atendente, setor, cancelamento, itens:[], tmr:null}; espera.set(k, g); }
  g.itens.push(item); clearTimeout(g.tmr); g.tmr = setTimeout(() => fechar(k), 1200);
 }
 function fechar(k) {
  const g = espera.get(k); espera.delete(k); if (!g || !g.itens.length) return;
  const t = {id:'T' + Date.now().toString(36) + Math.random().toString(36).slice(2, 5), numero:++dados.numero, setorId:g.setor.id, setorNome:g.setor.nome || 'Produção', origemId:g.origemId, origem:g.origem, cliente:g.cliente || '',
   atendente:g.atendente || '', itens:g.itens, em:new Date().toISOString(), status:g.cancelamento ? 'cancelado' : 'novo', cancelamento:g.cancelamento, impressao:{status:'pendente', tentativas:0}};
  dados.tickets.push(t); limpar(); gravar(); avisar();
  imprimir(t);
 }
 function limpar() { const corte = Date.now() - 36 * 3600e3; dados.tickets = dados.tickets.filter(t => Date.parse(t.em) > corte); }

 // ----- impressão -----
 const impressoraDoSetor = setor => { const n = String(setor.impressora || '').trim(); if (!n) return null; return lista('impressoras').find(i => i.ativo !== false && String(i.nome).trim().toLowerCase() === n.toLowerCase()) || {nome:n, tipo:/^\d+\.\d+\.\d+\.\d+(:\d+)?$/.test(n) ? 'Rede (IP)' : 'SPOOL (Windows)', destino:n}; };
 function enviarBytes(imp, bytes) {
  return new Promise((ok, falha) => {
   const tipo = String(imp.tipo || ''), destino = String(imp.destino || imp.nome || '').trim();
   if (/rede/i.test(tipo)) {
    const [host, porta] = destino.split(':'); if (!host) return falha(new Error('Informe o IP da impressora (ex.: 192.168.0.50:9100).'));
    const s = net.createConnection({host, port:Number(porta) || 9100});
    const tm = setTimeout(() => { s.destroy(); falha(new Error(`A impressora ${destino} não respondeu (ligada, com papel e na rede?).`)); }, 6000);
    s.on('connect', () => s.end(bytes)); s.on('close', e => { clearTimeout(tm); if (!e) ok(); }); s.on('error', e => { clearTimeout(tm); falha(new Error(`Impressora ${destino}: ${e.code || e.message}`)); });
    return;
   }
   if (/arquivo/i.test(tipo)) { try { fs.mkdirSync(destino, {recursive:true}); fs.writeFileSync(path.join(destino, `comanda-${Date.now()}.prn`), bytes); return ok(); } catch (e) { return falha(e); } }
   if (process.platform !== 'win32') return falha(new Error('Impressora USB/compartilhada só funciona com o serviço rodando no Windows.'));
   const tmp = path.join(os.tmpdir(), `2k-comanda-${Date.now()}.prn`); fs.writeFileSync(tmp, bytes);
   if (/serial/i.test(tipo)) { try { fs.writeFileSync('\\\\.\\' + destino.toUpperCase(), bytes); return ok(); } catch (e) { return falha(new Error(`Porta ${destino}: ${e.message}`)); } finally { try { fs.unlinkSync(tmp); } catch {} } }
   // SPOOL / USB: a impressora precisa estar COMPARTILHADA no Windows; "destino" é o nome do compartilhamento.
   execFile('cmd', ['/c', 'copy', '/b', tmp, `\\\\127.0.0.1\\${destino}`], {windowsHide:true, timeout:15000}, (e, so, se) => { try { fs.unlinkSync(tmp); } catch {} if (e) return falha(new Error(`Não consegui imprimir em "${destino}". Ela está compartilhada no Windows com esse nome? ${String(se || so || e.message).trim()}`)); ok(); });
  });
 }
 async function imprimir(t, reimpressao = false) {
  const setor = setorPorId(t.setorId) || {nome:t.setorNome}, imp = impressoraDoSetor(setor);
  if (!imp) { t.impressao = {status:'so-kds', tentativas:0}; gravar(); avisar(); return; }
  try {
   await enviarBytes(imp, montarComanda({...t, reimpressao, impressora:imp.nome}, Number(imp.colunas) || 48, setor.modelo || 'padrao'));
   t.impressao = {status:'ok', tentativas:(t.impressao?.tentativas || 0) + 1, em:new Date().toISOString(), impressora:imp.nome};
  } catch (e) {
   t.impressao = {status:'falha', tentativas:(t.impressao?.tentativas || 0) + 1, erro:e.message, impressora:imp.nome};
   log.erro('producao', `ticket ${t.numero} (${t.setorNome}): ${e.message}`);
  }
  gravar(); avisar();
 }
 // Reenvia o que falhou (impressora desligada, sem papel) a cada 30 s, até 20 tentativas.
 setInterval(() => { for (const t of dados.tickets) if (t.impressao?.status === 'falha' && t.impressao.tentativas < 20 && Date.now() - Date.parse(t.em) < 3 * 3600e3) imprimir(t); }, 30000).unref();

 // ----- o que chega dos caixas, celulares e retaguarda -----
 function itemProduzido(produtoId) { const p = produto(produtoId); return p ? (p.setores || []).map(setorPorId).filter(Boolean) : []; }
 function observar(saidas) {
  let mudou = false;
  for (const s of saidas || []) {
   if (s.op !== 'salvar' || !s.reg) continue;
   if (s.tabela === 'contaItens') {
    const i = s.reg, visto = dados.vistos[i.id];
    if (visto && !(i.cancelado && visto !== 'c')) continue;
    const conta = lista('contas').find(c => c.id === i.contaId) || {}, origem = `${conta.tipo === 'comanda' ? 'Comanda' : 'Mesa'} ${conta.numero ?? '?'}`;
    if (i.cancelado && !visto) { dados.vistos[i.id] = 'c'; mudou = true; continue; } // lançado e cancelado antes de chegar: nada a fazer
    for (const setor of itemProduzido(i.produtoId)) enfileirar({origemId:conta.id || i.contaId, origem, cliente:conta.nome, atendente:i.atendente, setor, cancelamento:!!i.cancelado, item:{qtd:i.qtd, descricao:i.descricao, obs:i.obs || '', sub:subDe(i)}});
    dados.vistos[i.id] = i.cancelado ? 'c' : 1; mudou = true;
   } else if (s.tabela === 'deliveryPedidos') {
    const p = s.reg, origem = `${p.retirada ? 'Retirada' : 'Delivery'} ${p.numero ?? ''}`.trim();
    if (p.status === 'cancelado') {
     if (!dados.vistos['dlc:' + p.id] && (p.itens || []).some((it, n) => dados.vistos[chaveDelivery(p, it, n)])) {
      for (const [n, it] of (p.itens || []).entries()) if (dados.vistos[chaveDelivery(p, it, n)]) for (const setor of itemProduzido(it.produtoId)) enfileirar({origemId:p.id, origem, cliente:p.clienteNome, setor, cancelamento:true, item:{qtd:it.qtd, descricao:it.descricao || it.nome, obs:''}});
      dados.vistos['dlc:' + p.id] = 1; mudou = true;
     }
     continue;
    }
    if (p.status === 'concluido') continue;
    for (const [n, it] of (p.itens || []).entries()) {
     const k = chaveDelivery(p, it, n); if (dados.vistos[k]) continue;
     for (const setor of itemProduzido(it.produtoId)) enfileirar({origemId:p.id, origem, cliente:p.clienteNome, atendente:p.atendente, setor, item:{qtd:it.qtd, descricao:it.descricao || it.nome, obs:it.obs || '', sub:subDe(it)}});
     dados.vistos[k] = 1; mudou = true;
    }
   }
  }
  if (mudou) gravar();
 }

 // ----- pedidos das plataformas (iFood, 99Food, Mais Delivery) -----
 // Entram na produção quando são aceitos (status confirmado ou em preparo). O item é ligado ao produto pelo código externo
 // (cadastrado no portal da plataforma igual ao código do produto) ou pelo nome; sem vínculo, vai para o setor padrão.
 const ROTULO = {ifood:'iFood', ninenine:'99Food', maisdelivery:'Mais Delivery', '2kclick':'2Kclick'};
 const normal = t => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/\s+/g, ' ').trim();
 function setorPadraoOnline() { const l = lista('setores').filter(s => s.ativo !== false); return l.find(s => /cozinha/i.test(s.nome)) || l[0] || null; }
 function produtoOnline(i) {
  const ps = lista('produtos').filter(p => p.ativo !== false), c = String(i.codigo || '').trim();
  return (c && ps.find(p => String(p.codigo) === c || String(p.codigoExterno || '') === c || String(p.barras || '') === c)) || ps.find(p => normal(p.descricao) === normal(i.nome)) || null;
 }
 function observarPedidoOnline(p) {
  if (!p || !p.id) return;
  const k = 'on:' + p.id, origem = `${ROTULO[p.canal] || p.canal}${p.tipo === 'retirada' ? ' Retirada' : ''} #${p.numero || String(p.idExterno).slice(-4)}`, origemId = 'online:' + p.id;
  if (p.status === 'cancelado') {
   if (dados.vistos[k] !== 1) return;
   for (const it of dados.online[p.id] || []) { const setor = setorPorId(it.setorId) || {id:it.setorId, nome:it.setorNome}; enfileirar({origemId, origem, cliente:p.cliente?.nome, setor, cancelamento:true, item:{qtd:it.qtd, descricao:it.descricao, obs:''}}); }
   dados.vistos[k] = 'c'; gravar(); return;
  }
  if (!['confirmado', 'preparo'].includes(p.status) || dados.vistos[k]) return;
  const enviados = [];
  for (const i of p.itens || []) {
   const prod = produtoOnline(i), opc = (i.opcoes || []).map(o => typeof o === 'string' ? o : `${o.qtd || o.quantity || 1}x ${o.nome || o.name || ''}`).filter(Boolean);
   const obs = [opc.join(', '), i.obs].filter(Boolean).join(' · ');
   let setores = prod ? (prod.setores || []).map(setorPorId).filter(Boolean) : [];
   if (!prod) { const sp = setorPadraoOnline(); setores = sp ? [sp] : []; }
   for (const setor of setores) {
    const item = {qtd:i.qtd, descricao:prod ? prod.descricao : i.nome, obs:prod ? obs : [obs, '(produto não vinculado no cadastro)'].filter(Boolean).join(' · ')};
    enfileirar({origemId, origem, cliente:p.cliente?.nome, atendente:ROTULO[p.canal] || '', setor, item});
    enviados.push({...item, setorId:setor.id, setorNome:setor.nome});
   }
  }
  dados.online[p.id] = enviados; dados.vistos[k] = 1; gravar();
  log.info('producao', `${origem}: ${enviados.length} item(ns) para a produção`);
 }
 const ticketsDaOrigem = origemId => dados.tickets.filter(t => t.origemId === origemId && !t.cancelamento);

 // ----- KDS -----
 const ACOES = {preparar:'preparo', pronto:'pronto', entregar:'entregue', voltar:null};
 function tickets({setor = '', todos = false} = {}) {
  const corte = Date.now() - 12 * 3600e3;
  return dados.tickets.filter(t => Date.parse(t.em) > corte && (!setor || t.setorId === setor) && (todos || (t.status !== 'entregue' && !(t.status === 'cancelado' && t.vistoEm))))
   .map(t => ({...t, minutos:Math.max(0, Math.round((Date.now() - Date.parse(t.em)) / 60000))}));
 }
 function acao(id, a) {
  const t = dados.tickets.find(x => x.id === id); if (!t) throw new Error('Ticket não encontrado.');
  if (a === 'reimprimir') { imprimir(t, true); return t; }
  if (a === 'ciente') { t.vistoEm = new Date().toISOString(); gravar(); avisar(); return t; }
  if (!(a in ACOES)) throw new Error('Ação desconhecida: ' + a);
  if (t.status === 'cancelado') throw new Error('Ticket cancelado: toque em "Ciente".');
  const ordem = ['novo', 'preparo', 'pronto', 'entregue'];
  t.status = a === 'voltar' ? ordem[Math.max(0, ordem.indexOf(t.status) - 1)] : ACOES[a];
  t[t.status + 'Em'] = new Date().toISOString();
  if (t.status === 'pronto') publicar('producao.pronto', {ticket:t.numero, origemId:t.origemId, origem:t.origem, setor:t.setorNome, itens:t.itens.map(i => `${qtdTxt(i.qtd)}x ${i.descricao}`)});
  const irmaos = ticketsDaOrigem(t.origemId), ordem2 = ['novo', 'preparo', 'pronto', 'entregue'];
  try {
   if (t.status === 'preparo') ganchos.aoPreparo?.(t);
   if (t.status === 'pronto' && irmaos.every(x => ordem2.indexOf(x.status) >= 2)) ganchos.aoPronto?.(t); // só quando todos os setores do pedido terminaram
   if (t.status === 'entregue' && irmaos.every(x => ordem2.indexOf(x.status) >= 3 || x.status === 'cancelado')) ganchos.aoServido?.(t);
  } catch (e) { log.erro('producao', 'gancho: ' + e.message); }
  gravar(); avisar(); return t;
 }
 function setores() { return lista('setores').filter(s => s.ativo !== false).map(s => ({id:s.id, nome:s.nome, impressora:s.impressora || ''})).sort((a, b) => String(a.nome).localeCompare(String(b.nome), 'pt')); }
 function resumo() { const t = tickets(); return {novos:t.filter(x => x.status === 'novo').length, preparo:t.filter(x => x.status === 'preparo').length, prontos:t.filter(x => x.status === 'pronto').length, falhas:t.filter(x => x.impressao?.status === 'falha').length}; }
 async function testarImpressora(nomeSetorOuImpressora) {
  const setor = lista('setores').find(s => s.id === nomeSetorOuImpressora || String(s.nome).toLowerCase() === String(nomeSetorOuImpressora).toLowerCase()) || {nome:'Teste', impressora:nomeSetorOuImpressora};
  const imp = impressoraDoSetor(setor); if (!imp) throw new Error(`O setor ${setor.nome} não tem impressora (fica só no KDS).`);
  await enviarBytes(imp, montarComanda({numero:0, setorNome:setor.nome, origem:'TESTE DE IMPRESSAO', em:new Date().toISOString(), atendente:'2K Service', itens:[{qtd:1, descricao:'Se voce le isto, a impressora do setor esta OK', obs:'acentuacao removida de proposito'}]}, Number(imp.colunas) || 48));
  return `Teste enviado para ${imp.nome} (${imp.tipo || 'tipo não informado'}${imp.destino ? ' · ' + imp.destino : ''}).`;
 }
 function fechar_() { clearTimeout(tmrGravar); try { fs.writeFileSync(arq, JSON.stringify(dados)); } catch {} }
 return {observar, observarPedidoOnline, tickets, acao, setores, resumo, testarImpressora, gravarAgora:fechar_};
}
module.exports = {criar, montarComanda, MODELOS_COMANDA};
