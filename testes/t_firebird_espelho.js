'use strict';
// Espelho no Firebird com um driver FALSO (imita a API do node-firebird): ordem, completar pelo diário, fila quando o banco cai.
// Não testa o Firebird de verdade; isso é feito no servidor do cliente depois do instalador. Uso: node testes/t_firebird_espelho.js
const fs = require('fs'), os = require('os'), path = require('path');
const pasta = fs.mkdtempSync(path.join(os.tmpdir(), 'fbesp-'));
const log = {info:() => {}, erro:() => {}};
const central = require('../servico-2k/lib/central').criar(path.join(pasta, 'central'), log); central.carregar(); central.abrirDiario();
const ch = (t, id, reg) => ({uid:Math.random().toString(36), tabela:t, id, op:'salvar', reg:{...reg, atualizadoEm:new Date().toISOString()}, em:new Date().toISOString()});
central.enviar('CX1', [ch('produtos', 'p1', {descricao:'Antes do Firebird', estoque:5}), ch('clientes', 'c1', {nome:'Ana'})]); // já estava no diário
const banco = {DIARIO:new Map(), REGISTROS:new Map()}; let fora = false, conexoes = 0;
const falso = {attach(o, cb) { if (fora) return cb(new Error('connection refused')); conexoes++; cb(null, {
 query(sql, p, cb2) { if (fora) return cb2(new Error('connection lost'));
  if (/^SELECT COALESCE\(MAX\(SEQ\)/.test(sql)) return cb2(null, [{m:Math.max(0, ...banco.DIARIO.keys())}]);
  if (/INTO DIARIO/.test(sql)) { banco.DIARIO.set(p[0], {tabela:p[1], id:p[2], op:p[3], reg:p[4]}); return cb2(null, []); }
  if (/INTO REGISTROS/.test(sql)) { const k = p[0] + '|' + p[1]; banco.REGISTROS.set(k, /EXCLUIDO, SEQ.*NULL, 1/.test(sql) ? {excluido:1} : {reg:p[2]}); return cb2(null, []); }
  cb2(new Error('sql inesperado ' + sql)); }, detach() {}}); }};
fs.writeFileSync(path.join(pasta, 'firebird.json'), JSON.stringify({host:'127.0.0.1', porta:3050, banco:'2kstore', usuario:'K2STORE', senha:'x'}));
const fb = require('../servico-2k/lib/firebird').criar(pasta, central, log, () => falso);
const dorme = ms => new Promise(r => setTimeout(r, ms));
const espelhar = lote => { const r = central.enviar('CX1', lote); fb.observar(r.saidas); };
let falhas = 0; const confere = (n, c, x = '') => { console.log((c ? 'OK   ' : 'FALHA') + ' ' + n, x); if (!c) falhas++; };
(async () => {
 await dorme(200);
 confere('completou com o que já estava no diário', banco.DIARIO.size === 2 && banco.REGISTROS.has('clientes|c1'), banco.DIARIO.size);
 espelhar([ch('produtos', 'p2', {descricao:'Novo'})]); await dorme(100);
 confere('mudança nova vai para DIARIO e REGISTROS', banco.DIARIO.size === 3 && JSON.parse(banco.REGISTROS.get('produtos|p2').reg).descricao === 'Novo');
 fora = true; espelhar([ch('clientes', 'c2', {nome:'Beto'})]); espelhar([{uid:'r1', tabela:'clientes', id:'c1', op:'remover', em:new Date().toISOString()}]); await dorme(100);
 confere('banco fora: guarda na fila', fb.estado.fila === 2 && !fb.estado.conectado, JSON.stringify({fila:fb.estado.fila, erro:fb.estado.erro}));
 fora = false; await dorme(16000);
 confere('banco voltou: fila esvaziou em ordem', fb.estado.fila === 0 && banco.DIARIO.size === 5 && banco.REGISTROS.get('clientes|c1').excluido === 1, JSON.stringify({fila:fb.estado.fila, ult:fb.estado.ultimoSeq}));
 const seqs = [...banco.DIARIO.keys()]; confere('seq sem buracos', seqs.sort((a, b) => a - b).every((s, i) => s === i + 1), seqs.join(','));
 fb.parar(); process.exit(falhas ? 1 : 0);
})();
