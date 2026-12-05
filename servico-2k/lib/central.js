'use strict';
// Base central da rede de caixas. Cada caixa grava primeiro no próprio aparelho (nunca para de vender) e envia as mudanças para cá.
// Aqui as mudanças entram em um DIÁRIO (diario.jsonl, gravado com fsync antes de responder "ok"), de onde o estado é refeito ao ligar.
// Regras: (1) cada mudança tem um uid; reenviar o mesmo uid não duplica; (2) para o mesmo registro vale o mais recente (atualizadoEm);
// (3) o saldo de estoque NÃO é sobrescrito: é somado a partir dos movimentos, para dois caixas vendendo o mesmo item não se perderem;
// (4) números (venda, nota) saem em blocos reservados por caixa, então dois caixas nunca repetem o mesmo número, mesmo sem rede.
// Quando o driver do Firebird estiver instalado, só esta camada de persistência troca; o protocolo com os caixas continua igual.
const fs = require('fs'), path = require('path');
const MAX_RECENTES = 60000;
function criar(pasta, log) {
 const arqDiario = path.join(pasta, 'diario.jsonl'), arqSeq = path.join(pasta, 'sequencias.json');
 const estado = new Map(), uids = new Set(), recentes = [], estacoes = new Map(), snaps = new Map();
 let seq = 0, fd = null, linhasDiario = 0, falha = false;
 const tab = n => { let t = estado.get(n); if (!t) estado.set(n, t = new Map()); return t; };
 const arred = n => Math.round(n * 1000) / 1000;
 const semEstoque = r => { const {estoque, ...o} = r; return o; };

 // aplica uma mudança no estado em memória; devolve {res, saida} (saida é o que vai para o diário e para os outros caixas)
 function aplicar(ch, repor) {
  if (uids.has(ch.uid)) return {res:'duplicado'};
  const t = tab(ch.tabela), atual = t.get(ch.id), em = ch.em || ch.reg?.atualizadoEm || '';
  if (!repor && atual && (atual.em || '') > em) return {res:'antigo'};
  let saida;
  if (ch.op === 'remover') { t.set(ch.id, {reg:null, del:true, em, seq:0}); saida = {op:'remover', id:ch.id}; }
  else {
   let reg = {...(atual?.reg || {}), ...ch.reg, id:ch.id};
   const inicial = ch.inicial && !atual; // o saldo informado só vale na criação do produto (ou na carga inicial)
   if (ch.tabela === 'produtos' && !inicial) reg.estoque = atual?.reg?.estoque ?? 0; // depois disso, o saldo só muda por movimento
   t.set(ch.id, {reg, del:false, em, seq:0});
   saida = {op:'salvar', reg:ch.tabela === 'produtos' && !inicial ? semEstoque(reg) : reg, id:ch.id};
   if (ch.tabela === 'movEstoque' && !atual && !ch.semDelta && Number.isFinite(Number(reg.qtd))) {
    const pe = tab('produtos').get(reg.produtoId);
    if (pe && !pe.del) pe.reg = {...pe.reg, estoque:arred((Number(pe.reg.estoque) || 0) + Number(reg.qtd))};
   }
  }
  uids.add(ch.uid);
  return {res:'aceito', saida};
 }
 function carregar() {
  fs.mkdirSync(pasta, {recursive:true});
  if (!fs.existsSync(arqDiario)) return;
  let ruins = 0;
  for (const linha of fs.readFileSync(arqDiario, 'utf8').split('\n')) {
   if (!linha) continue;
   let c; try { c = JSON.parse(linha); } catch { ruins++; continue; } // última linha pode ter sido cortada por queda de energia: é descartada
   const r = aplicar({uid:c.uid, tabela:c.tabela, id:c.id, op:c.op, reg:c.reg, em:c.em, inicial:c.inicial, semDelta:c.semDelta}, true);
   if (r.res === 'aceito') { seq = Math.max(seq, c.seq); const e = tab(c.tabela).get(c.id); if (e) e.seq = c.seq; recentes.push({seq:c.seq, tabela:c.tabela, estacao:c.estacao, ...r.saida}); linhasDiario++; }
  }
  while (recentes.length > MAX_RECENTES) recentes.shift();
  log.info('central', `diário carregado: ${linhasDiario} mudanças, seq ${seq}${ruins ? ', ' + ruins + ' linha(s) incompleta(s) descartada(s)' : ''}`);
 }
 function abrirDiario() { fd = fs.openSync(arqDiario, 'a'); }
 function gravarLinhas(linhas) { fs.writeSync(fd, linhas.join('\n') + '\n'); fs.fsyncSync(fd); linhasDiario += linhas.length; }
 // Recebe um lote de um caixa. Resposta só sai depois do fsync.
 function enviar(estacao, lote) {
  if (falha) throw new Error('A base central está com falha de gravação; reinicie o serviço.');
  const linhas = [], saidas = []; let aceitos = 0, duplicados = 0, antigos = 0;
  for (const ch of lote) {
   if (!ch || !ch.uid || !/^\w+$/.test(String(ch.tabela)) || !ch.id || !['salvar', 'remover'].includes(ch.op)) continue;
   const r = aplicar(ch);
   if (r.res === 'duplicado') { duplicados++; continue; }
   if (r.res === 'antigo') { antigos++; uids.add(ch.uid); continue; }
   const n = ++seq, e = tab(ch.tabela).get(ch.id); if (e) e.seq = n;
   const reg = {seq:n, uid:ch.uid, tabela:ch.tabela, id:ch.id, op:ch.op, reg:r.saida.reg, em:ch.em || ch.reg?.atualizadoEm || '', estacao, inicial:ch.inicial || undefined, semDelta:ch.semDelta || undefined};
   linhas.push(JSON.stringify(reg)); saidas.push({seq:n, tabela:ch.tabela, estacao, ...r.saida}); aceitos++;
  }
  if (linhas.length) {
   try { gravarLinhas(linhas); } catch (e) { falha = true; log.erro('central', 'falha ao gravar o diário: ' + e.message); throw new Error('Não consegui gravar na base central: ' + e.message); }
   recentes.push(...saidas); while (recentes.length > MAX_RECENTES) recentes.shift();
  }
  return {aceitos, duplicados, antigos, seq, saidas};
 }
 // Mudanças depois de "apos". Se o caixa ficou fora por tempo demais (passou do que guardamos), ele precisa baixar tudo de novo.
 function baixar(apos, estacao, limite = 500) {
  const ini = recentes.length ? recentes[0].seq : seq + 1;
  if (apos < ini - 1 && apos < seq) return {reiniciar:true, seq};
  const l = []; let mais = false;
  for (const c of recentes) { if (c.seq <= apos) continue; if (l.length >= limite) { mais = true; break; } if (c.estacao !== estacao) l.push(c); else l.push({seq:c.seq, tabela:c.tabela, op:'eco', id:c.id}); }
  const ultimo = l.length ? l[l.length - 1].seq : apos;
  return {mudancas:l.filter(c => c.op !== 'eco'), seq:mais ? ultimo : Math.max(seq, ultimo), mais};
 }
 // Cópia congelada do estado, para um caixa novo baixar tudo em páginas sem o estado mudar no meio.
 function snapshotIniciar() {
  const id = Math.random().toString(36).slice(2), tabelas = {};
  for (const [n, t] of estado) { const l = []; for (const e of t.values()) if (!e.del) l.push(e.reg); if (l.length) tabelas[n] = l; }
  snaps.set(id, {seq, tabelas, ate:Date.now() + 600000});
  for (const [k, s] of snaps) if (s.ate < Date.now()) snaps.delete(k);
  return {id, seq, tabelas:Object.fromEntries(Object.entries(tabelas).map(([n, l]) => [n, l.length]))};
 }
 const snapshotPagina = (id, tabela, de, limite = 500) => { const s = snaps.get(id); if (!s) return null; const l = s.tabelas[tabela] || []; return {registros:l.slice(de, de + limite), proximo:de + limite < l.length ? de + limite : -1}; };
 // Blocos de números
 let seqs = {}; try { seqs = JSON.parse(fs.readFileSync(arqSeq, 'utf8')); } catch {}
 function bloco(nome, tamanho, estacao) {
  if (!/^\w+$/.test(nome)) throw new Error('Nome de sequência inválido.');
  tamanho = Math.min(Math.max(Number(tamanho) || 100, 1), 5000);
  const s = seqs[nome] ??= {proximo:1}, de = s.proximo; s.proximo = de + tamanho;
  fs.mkdirSync(pasta, {recursive:true}); const tmp = arqSeq + '.tmp', f = fs.openSync(tmp, 'w'); fs.writeSync(f, JSON.stringify(seqs)); fs.fsyncSync(f); fs.closeSync(f); fs.renameSync(tmp, arqSeq);
  log.info('sequencia', nome, de + '-' + (de + tamanho - 1), 'para', estacao || '?');
  return {de, ate:de + tamanho - 1};
 }
 function iniciarSequencia(nome, minimo) { const s = seqs[nome] ??= {proximo:1}; if (minimo >= s.proximo) { s.proximo = minimo + 1; fs.writeFileSync(arqSeq, JSON.stringify(seqs)); } return s.proximo; }
 // Caixas conectados
 function ping(est) {
  if (!est?.estacao) return;
  const e = estacoes.get(est.estacao) || {}, antes = e.online;
  estacoes.set(est.estacao, {...e, estacao:est.estacao, rotulo:est.rotulo || e.rotulo || est.estacao, versao:est.versao || '', caixa:est.caixa || '', pendentes:Number(est.pendentes) || 0, ultimo:Date.now(), online:true});
  return antes === false;
 }
 function listaEstacoes() { const agora = Date.now(); return [...estacoes.values()].map(e => ({...e, online:agora - e.ultimo < 30000, haSegundos:Math.round((agora - e.ultimo) / 1000)})).sort((a, b) => String(a.rotulo).localeCompare(String(b.rotulo), 'pt', {numeric:true})); }
 const lista = n => { const t = estado.get(n); return t ? [...t.values()].filter(e => !e.del).map(e => e.reg) : []; };
 // Tudo o que o diário tem depois de "apos" (para completar o espelho no Firebird).
 function desde(apos) {
  if (!fs.existsSync(arqDiario)) return [];
  const l = [];
  for (const linha of fs.readFileSync(arqDiario, 'utf8').split('\n')) { if (!linha) continue; let c; try { c = JSON.parse(linha); } catch { continue; } if (c.seq > apos) l.push({seq:c.seq, tabela:c.tabela, id:c.id, op:c.op, reg:c.reg ?? null, estacao:c.estacao}); }
  return l.sort((a, b) => a.seq - b.seq);
 }
 return {desde, lista, carregar, abrirDiario, enviar, baixar, snapshotIniciar, snapshotPagina, bloco, iniciarSequencia, ping, listaEstacoes, estatistica:() => ({seq, tabelas:Object.fromEntries([...estado].map(([n, t]) => [n, [...t.values()].filter(e => !e.del).length])), linhasDiario, estacoes:listaEstacoes().length}), estado, fechar:() => { try { fs.closeSync(fd); } catch {} }};
}
module.exports = {criar};
