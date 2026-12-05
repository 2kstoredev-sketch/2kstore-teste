'use strict';
// Espelho da base central no Firebird. O diário em arquivo continua sendo a fonte da verdade (grava com fsync antes de
// responder ao caixa); cada mudança aceita é copiada para o Firebird em segundo plano, em ordem, sem travar as vendas.
// Se o Firebird cair, as mudanças ficam numa fila e seguem quando ele voltar. Na primeira ligação o banco é completado
// com tudo o que já está no diário (a partir do último SEQ gravado).
// Precisa de dados/firebird.json (o instalador cria) e do driver "node-firebird" (o instalador instala com npm).
const fs = require('fs'), path = require('path');

function criar(pasta, central, log, carregarDriver = () => require('node-firebird')) {
 const arq = path.join(pasta, 'firebird.json');
 const estado = {ligado:false, conectado:false, erro:'', fila:0, ultimoSeq:0, gravados:0, desde:null};
 if (!fs.existsSync(arq)) { estado.erro = 'Sem dados/firebird.json (rode o instalador no servidor).'; return {estado, observar() {}, parar() {}}; }
 let cfg; try { cfg = JSON.parse(fs.readFileSync(arq, 'utf8')); } catch (e) { estado.erro = 'firebird.json ilegível: ' + e.message; return {estado, observar() {}, parar() {}}; }
 if (cfg.ativo === false) { estado.erro = 'Espelho no Firebird desligado em firebird.json.'; return {estado, observar() {}, parar() {}}; }
 let Fb; try { Fb = carregarDriver(); } catch { estado.erro = 'Driver node-firebird não instalado (na pasta servico-2k: npm install node-firebird).'; log.erro('firebird', estado.erro); return {estado, observar() {}, parar() {}}; }
 estado.ligado = true;
 const opcoes = {host:cfg.host || '127.0.0.1', port:Number(cfg.porta) || 3050, database:cfg.banco || '2kstore', user:cfg.usuario, password:cfg.senha, lowercase_keys:true, pageSize:16384};
 const fila = []; let db = null, ocupado = false, parado = false, tmr = null;
 const consulta = (sql, params = []) => new Promise((ok, falha) => db.query(sql, params, (e, r) => e ? falha(e) : ok(r)));
 function conectar() {
  return new Promise((ok, falha) => Fb.attach(opcoes, (e, x) => { if (e) return falha(e); db = x; estado.conectado = true; estado.erro = ''; estado.desde = new Date().toISOString(); ok(); }));
 }
 function desconectar(motivo) { estado.conectado = false; estado.erro = motivo; try { db?.detach(); } catch {} db = null; }
 // Uma mudança: entra no DIARIO e atualiza o retrato atual em REGISTROS.
 async function gravarUma(c) {
  const reg = c.reg == null ? null : JSON.stringify(c.reg);
  await consulta('UPDATE OR INSERT INTO DIARIO (SEQ, TABELA, ID, OP, REG, ESTACAO, GRAVADO_EM) VALUES (?, ?, ?, ?, ?, ?, CURRENT_TIMESTAMP) MATCHING (SEQ)', [c.seq, c.tabela, String(c.id), c.op, reg, c.estacao || '']);
  if (c.op === 'remover') await consulta('UPDATE OR INSERT INTO REGISTROS (TABELA, ID, REG, EXCLUIDO, SEQ, ATUALIZADO_EM) VALUES (?, ?, NULL, 1, ?, CURRENT_TIMESTAMP) MATCHING (TABELA, ID)', [c.tabela, String(c.id), c.seq]);
  else await consulta('UPDATE OR INSERT INTO REGISTROS (TABELA, ID, REG, EXCLUIDO, SEQ, ATUALIZADO_EM) VALUES (?, ?, ?, 0, ?, CURRENT_TIMESTAMP) MATCHING (TABELA, ID)', [c.tabela, String(c.id), reg, c.seq]);
  estado.ultimoSeq = c.seq; estado.gravados++;
 }
 async function bombear() {
  if (ocupado || parado) return; ocupado = true;
  try {
   if (!db) await conectar();
   while (fila.length && !parado) { await gravarUma(fila[0]); fila.shift(); estado.fila = fila.length; }
  } catch (e) { desconectar(String(e.message || e)); log.erro('firebird', 'espelho parado, tento de novo em 15 s: ' + estado.erro); }
  finally { ocupado = false; estado.fila = fila.length; if (fila.length && !parado) { clearTimeout(tmr); tmr = setTimeout(bombear, db ? 50 : 15000); } }
 }
 // Completa o banco com o que o diário tem e o Firebird ainda não (primeira ligação, ou depois de muito tempo fora).
 async function completar() {
  try {
   await conectar();
   const r = await consulta('SELECT COALESCE(MAX(SEQ), 0) AS M FROM DIARIO'), jaTem = Number(r?.[0]?.m || 0);
   const faltam = central.desde ? central.desde(jaTem) : [];
   if (faltam.length) log.info('firebird', `completando ${faltam.length} mudança(s) a partir do seq ${jaTem}`);
   fila.unshift(...faltam); estado.fila = fila.length; estado.ultimoSeq = Math.max(estado.ultimoSeq, jaTem);
  } catch (e) { desconectar(String(e.message || e)); log.erro('firebird', 'não conectou: ' + estado.erro); setTimeout(completar, 15000); return; }
  bombear();
 }
 completar();
 return {
  estado,
  observar(saidas) { for (const s of saidas || []) fila.push({seq:s.seq, tabela:s.tabela, id:s.id, op:s.op, reg:s.reg ?? null, estacao:s.estacao}); estado.fila = fila.length; bombear(); },
  parar() { parado = true; clearTimeout(tmr); try { db?.detach(); } catch {} }
 };
}
module.exports = {criar};
